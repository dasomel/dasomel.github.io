---
title: "AI Infrastructure Weekly · 2026-12-18 — Agent 세션 스케줄링과 Kubernetes Workload-Aware Scheduling"
description: "SMetric, SpecSched, Kubernetes 1.38 WAS Beta, Kueue-Karpenter CapacityBuffer의 아키텍처와 운영 영향을 분석합니다."
pubDate: 2026-12-18
tags: ["AI Infrastructure", "Kubernetes", "Cloud Native", "MLOps", "GPU", "Scheduling", "Research"]
featured: false
draft: false
---

> AI 보조 리서치입니다. 조사 기준일 2026-12-18. 직전 실질 브리핑(2026-12-11) 이후 12월 12~18일의 연구 업데이트와 공식 릴리스를 검토했습니다. 논문은 preprint, 수치는 저자 측 측정, Alpha/Beta/GA 상태는 공식 프로젝트 문서 기준으로 구분합니다.

## 이번 주 판단

이번 주의 핵심은 **AI workload scheduling이 Pod 단위 자원 배치에서 workload/session 의미를 반영하는 계층형 제어로 확장된다는 점**입니다. Agent inference에서는 KV locality와 부하 균형을 함께 다루는 SMetric이 업데이트됐고, 단일 GPU Agent DAG에서는 workflow critical path를 기준으로 speculative decoding budget을 배분하는 SpecSched가 제안됐습니다. Kubernetes 1.38은 Workload-Aware Scheduling 핵심을 Beta로 정렬했고, Kueue는 Karpenter CapacityBuffer로 quota와 실제 node capacity의 간극을 줄이는 경로를 공개했습니다.

## 1. SMetric v4 — Agent session locality와 KV-aware load balancing

- 최초 공개: 2026-07-09
- 업데이트: 2026-12-15, arXiv v4
- 출처: [논문 및 버전 이력](https://arxiv.org/abs/2607.08565)

논문이 분석한 두 production trace에서 prefill token 재사용률은 약 81~82%였습니다. Cache-aware router는 KV가 있는 인스턴스에 요청을 몰아 load imbalance를 만들고, 단순 load balancing은 local KV hit를 잃어 재계산을 늘립니다.

SMetric은 별도 session ID나 router의 per-session state 없이 요청 자체에서 두 신호를 추론합니다.

- Session turn: 대화 이력의 message 수로 첫 요청과 후속 turn을 구분
- Local KV hit: 직전 turn을 처리했을 가능성이 높은 replica 추정

첫 turn은 load-aware하게 분산하고, 후속 turn은 KV가 남아 있는 인스턴스에 sticky routing합니다. 다만 해당 인스턴스가 TTFT SLO를 만족하지 못하면 부하가 낮은 인스턴스로 session을 이동합니다.

**제어면:** Kubernetes scheduler는 GPU·node·topology를 배치하고, inference gateway/router는 request-to-replica 경로와 KV locality를 결정합니다. CPU memory 같은 global KV tier는 local miss를 보완하지만 bandwidth와 transfer latency가 한정되어 있습니다.

**측정 결과:** 저자들은 real-world trace에서 PD-colocated peak TPS 9~15% 향상, PD-disaggregated peak prefill TPS 9% 향상을 보고합니다. 32-instance Qwen3-30B-A3B와 8-instance Qwen3-235B-A22B-FP8 구성이 포함되며, global tier가 충분히 provisioned된 조건이 중요합니다.

이는 arXiv preprint의 저자 측 측정이지 독립 재현이나 범용 production 보장이 아닙니다. Session turn 추정은 history compaction에 취약할 수 있으므로 신뢰도가 낮거나 local hit가 없으면 load balancing으로 fallback해야 합니다.

**관측:** per-replica prefill queue, local/global KV hit ratio, KV transfer bytes/latency, session migration reason, TTFT/TPOT SLO miss, instance load imbalance(max/mean).

**읽을 이유:** KV cache를 단순 hit-rate가 아니라 routing과 capacity planning의 공동 제어 신호로 다루는 구체적 설계입니다.

## 2. SpecSched — 단일 GPU Agent DAG를 위한 speculative decoding control plane

- 공개: 2026-12-12, arXiv v1
- 출처: [논문](https://arxiv.org/abs/2612.19820) · [llama.cpp](https://github.com/ggml-org/llama.cpp)

기존 speculative decoding은 request 또는 batch 단위 token throughput을 기준으로 verification budget을 정합니다. 그러나 Agent workflow는 DAG로 연결되어 join node가 가장 늦게 끝나는 branch를 기다립니다. 비-critical branch에 budget을 과도하게 쓰면 전체 Job Completion Time(JCT)이 늘어날 수 있습니다.

SpecSched는 Agent framework와 inference engine 사이에 control plane을 둡니다. Workflow table이 call DAG·role·depth·serving objective를 보관하고, critical-path predictor가 call별 critical-path 확률을 추정합니다. Marginal-benefit annotator는 검증 token 추가의 workflow 이익과 batch 내 다른 workflow에 주는 지연을 계산하며, budget scheduler는 현재 step에서 이득이 양수인 후보를 선택해 engine의 per-call tree mask에 반영합니다.

저자들은 llama.cpp에 약 4.5K LoC로 구현하고 RTX 5090과 NVIDIA DGX Spark에서 LATS, GoT, MoA workflow를 평가했다고 보고합니다. EAGLE-3 대비 평균 JCT 1.22~1.24배 단축, hindsight-optimal schedule과 4.8% 이내 차이, high-priority slowdown 최대 54% 감소, worst-case slowdown 최대 48% 감소, step당 control overhead 0.6ms 미만을 보고합니다.

이는 arXiv v1의 저자 측 실험입니다. 대규모 multi-node serving이나 MLX backend에 일반화할 수 없습니다. SMetric이 replica 간 routing을 다룬다면 SpecSched는 한 GPU를 공유하는 workflow의 verification budget을 조정하므로 서로 다른 계층입니다.

**운영 trade-off:** JCT·priority·fairness 중 objective를 명시해야 합니다. Critical-path 추정 오류는 branch starvation과 tail latency 악화를 만들 수 있으므로 objective별 SLA와 starvation bound를 함께 측정해야 합니다.

## 3. Kubernetes 1.38 — Workload-Aware Scheduling 핵심이 Beta

- GA: 2026-12-16
- 기능 상세 발표: 2026-12-17
- 출처: [v1.38 release](https://kubernetes.io/blog/2026/12/16/kubernetes-v1-38-release/) · [WAS core Beta](https://kubernetes.io/blog/2026/12/17/kubernetes-v1-38-workload-aware-scheduling/) · [Release notes](https://kubernetes.io/releases/1.38/)

v1.38에서 Workload-Aware Scheduling(WAS)의 핵심 요소가 Beta로 정렬됐습니다. Gang scheduling 및 Workload/PodGroup API와 workload-aware preemption은 Beta 유지, topology-aware scheduling과 CompositePodGroup은 Beta 승격, controller integration building blocks와 Job integration은 Beta, Deployment integration은 Alpha입니다.

WAS는 분산 학습·batch workload의 Pod들을 하나의 workload로 취급해 전체 또는 최소 개수를 함께 배치하고 topology domain을 고려하며 workload 단위 preemption을 수행합니다. CompositePodGroup은 여러 child group을 하나의 gang 정책으로 묶습니다. PlacementFeasible extension point는 out-of-tree scheduler plugin이 workload feasibility 판단을 추가하게 합니다.

**제어면 함의:** Kubeflow Trainer, JobSet, LeaderWorkerSet, Kueue 같은 controller/queueing system이 gang 및 topology 로직을 공통 Kubernetes API building block에 맞출 기반입니다. 다만 관련 feature gate와 scheduling.k8s.io/v1beta1 API group은 기본 비활성화입니다. Deployment integration은 Alpha이며 WAS 핵심 GA 목표는 v1.39로 이동했습니다.

분산 학습 검증 항목은 gang minCount 미충족 시 Pending reason, topology 부족 시 preemption/retry, victim cost와 priority, Job suspend/resume 시 PodGroup lifecycle, Kueue quota와의 중복 여부입니다.

Device Binding Conditions도 Stable로 승격됐습니다. fabric-attached GPU나 재프로그래밍이 필요한 FPGA처럼 준비 시간이 있는 장치는 외부 preparation condition을 확인한 뒤 Pod binding을 진행할 수 있습니다. 준비 실패 시 allocation을 해제하고 재스케줄합니다. 실제 동작은 driver의 정확한 상태 보고에 달려 있습니다.

**근거 수준:** Kubernetes 공식 GA release 및 feature-stage 설명입니다. 성능 benchmark가 아니라 API maturity와 scheduler behavior 변경입니다.

## 4. Kueue 0.21.2 + Karpenter CapacityBuffer

- Kueue-Karpenter 설명: 2026-12-08
- Kueue v0.21.2: 2026-12-17
- 출처: [CapacityBuffers 설계](https://kubernetes.io/blog/2026/12/08/kueue-karpenter-capacitybuffers/) · [v0.21.2 release](https://github.com/kubernetes-sigs/kueue/releases/tag/v0.21.2)

Kueue quota는 resource budget이지 현재 존재하는 node capacity가 아닙니다. GPU 16개 quota가 있어도 GPU node가 아직 없다면 workload admission 뒤 Pod가 Pending에 머물며 quota를 점유할 수 있습니다. Gang workload에서는 먼저 시작한 worker가 GPU를 점유한 채 나머지를 기다릴 수 있습니다.

Kueue 0.21의 CapacityBuffer AdmissionCheck는 Karpenter CapacityBuffer API를 사용합니다. Kueue가 quota를 예약하고 Pod shape에 맞는 CapacityBuffer를 만들면 Karpenter가 capacity를 provision합니다. buffer가 충분한 room을 보고하면 Kueue가 admit하고, timeout까지 확보되지 않으면 quota를 풀고 workload를 queue로 되돌립니다.

Kueue는 quota/admission lifecycle, Karpenter는 node provisioning, CapacityBuffer는 Pod shape와 필요한 capacity 연결, kube-scheduler는 준비된 node에 Pod를 배치합니다.

이 기능은 Alpha입니다. 문서상 Kueue v0.21+와 alpha API 및 CapacityBufferACC gate, Karpenter v1.14+와 해당 alpha gate가 필요합니다. Kueue는 Pod 생성 뒤 CapacityBuffer를 삭제하므로 실행 기간 내내 유지되지 않습니다. Karpenter status가 room을 보고해도 새 node가 아직 Ready가 아닐 수 있고, 불가능한 capacity와 단순 지연을 구분하는 공통 상태도 부족합니다.

v0.21.2는 job integration webhook에 integrationWebhooks.objectSelector를 추가해 Kueue가 관리하지 않는 객체가 webhook server availability에 의존하지 않게 합니다. MultiKueue multi-workload Job의 SyncJob 호출을 최적화하고 TAS residual Pod accounting을 이벤트 기반으로 바꾸는 수정도 포함합니다. 공식 릴리스 변경이며 별도 benchmark는 주장하지 않습니다.

**운영 trade-off:** timeout, quota release, node readiness race를 staging에서 먼저 검증해야 합니다.

## 프로젝트 상태

- Kubernetes v1.38.0: 2026-12-16 GA. v1.37.4와 v1.36.8은 12월 8일 patch release.
- MLflow: 이번 기간 신규 stable release 확인 없음. 3.18.1 반복 제외.
- SGLang 1.0.0: 12월 4일 릴리스로 조사 기간 이전.
- MLX: 0.32.5 이후 이번 기간 신규 stable tag 확인 없음. 저장소 활동을 stable release로 간주하지 않음.
- 한국 생태계: 이번 주 기술 판단을 바꿀 검증 가능한 국내 1차 출처 발표는 선정하지 않았습니다.

## 우선순위

### Read now

1. [Kubernetes v1.38 WAS](https://kubernetes.io/blog/2026/12/17/kubernetes-v1-38-workload-aware-scheduling/) — gang, topology, preemption API Beta
2. [SMetric v4](https://arxiv.org/abs/2607.08565) — session-aware routing과 KV locality
3. [SpecSched](https://arxiv.org/abs/2612.19820) — workflow critical-path speculative budget
4. [Kueue-Karpenter CapacityBuffers](https://kubernetes.io/blog/2026/12/08/kueue-karpenter-capacitybuffers/) — quota와 실제 GPU node capacity의 차이

### Test / prototype

| 실험 | 성공 지표 | 실패 기준 |
|---|---|---|
| SMetric-style trace replay | 기존 router 대비 TPS within SLO 개선, local KV hit 유지, p95 TTFT 악화 없음 | global-tier traffic 급증, replica imbalance, SLO miss 증가 |
| SpecSched-style local workflow replay | 평균 JCT 감소, priority/fairness 개선, step control overhead 1ms 미만 목표 | low-priority starvation 또는 worst-case slowdown 증가 |
| Kubernetes 1.38 WAS lab | gang minCount·topology·preemption E2E 일관성, rollback 가능 | partial gang, quota 중복, orphan PodGroup |
| Kueue/Karpenter CapacityBuffer | admission 전에 node readiness 확인, timeout 시 quota 회수 | buffer Ready인데 node 미준비, quota 누수, 반복 provision loop |

### Watch

- SMetric 후속 revision 및 공개 router integration
- SpecSched 독립 재현과 llama.cpp 외 backend 적용
- Kubernetes 1.39 WAS GA 및 JobSet/LeaderWorkerSet 통합
- Kueue CapacityBuffer Beta 승격과 ready-node status 표준화
- Kueue 0.21.2 후속 patch와 Karpenter 호환성
- MLX stable release와 Apple Silicon speculative decoding 실측

## 공개 OSS 적용 검토

### Narwhal — 제안

- Kubernetes 1.38 WAS compatibility/E2E profile 검토
- Gang, topology, workload-aware preemption을 feature gate별 검증
- Device Binding Conditions를 쓰는 DRA driver 도입 시 device 준비/실패 상태 검증
- GPU node autoscaling 환경이 있을 때 Kueue 0.21.2 CapacityBuffer 연동 실험

WAS/Kueue/CapacityBuffer가 현재 Narwhal에 구현됐다는 뜻이 아니라 호환성 검증 후보입니다.

### KubeMetal — 제안

- SpecSched를 로컬 단일 GPU Agent workflow benchmark 설계에 참고
- llama.cpp 재현을 먼저 수행하고 MLX backend 결과와 혼동하지 않기
- JCT, workflow slowdown, GPU utilization, control overhead 동시 기록
- MLX stable release 확인 전까지 현재 고정 버전 regression 유지

### Beluga — 조건부 제안

- 이번 주 직접 적용할 신규 기능은 없음
- 분산 Flink/Trino 작업이 gang/topology 제약을 요구할 때 Kubernetes WAS와 Kueue 연계 검토
- 실제 workload가 요구하기 전까지 scheduling stack 추가를 피함

---

**결론:** GPU scheduling을 GPU 개수와 Pod placement만으로 설명할 수 없는 단계에 들어섰습니다. Agent session의 KV locality, workflow critical path, gang topology, autoscaler가 실제 준비한 node capacity를 각기 올바른 제어 계층에서 관리해야 합니다. 계층을 분리하면서 하나의 workload lifecycle로 관측하는 것이 다음 플랫폼 엔지니어링 과제입니다.

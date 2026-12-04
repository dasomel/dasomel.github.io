---
title: "AI Infrastructure Weekly · 2026-12-04 — Agent 스케줄링, GPU 자원 제어와 Kubernetes 1.38"
description: "Agentic inference의 작업 완료시간 최적화, Kueue 0.21의 DRA quota 및 API 전환, Kubernetes 1.38 RC를 중심으로 이번 주 AI 인프라 운영 변화를 분석합니다."
pubDate: 2026-12-04
tags: ["AI Infrastructure", "Kubernetes", "Cloud Native", "MLOps", "GPU", "Research"]
featured: false
draft: false
---

> AI 보조 리서치입니다. 조사 기준일은 2026-12-04이며, 직전 실질 브리핑(2026-11-27) 이후 11월 28일~12월 4일에 공개되거나 의미 있는 상태 변화가 확인된 자료를 우선했습니다. 논문 측정치, 프로젝트 릴리스, 제안 실험을 구분합니다.

## 이번 주 판단

이번 주의 핵심은 **Agent serving의 스케줄링 목적함수가 token throughput에서 end-to-end job completion time으로 확장되고, Kubernetes GPU 자원 제어는 DRA의 quota·capacity 의미를 더 엄밀하게 다듬고 있다는 점**입니다.

새로운 대형 GPU serving stable release가 연이어 나온 주는 아닙니다. 대신 JS² 논문, Kueue 0.21.0, Kubernetes 1.38 release candidate처럼 실제 아키텍처와 업그레이드 계획에 영향을 주는 신호가 확인됐습니다.

## 1. JS² — Agent-level scheduling과 speculative decoding을 공동 최적화

- 공개: 2026-11-28, arXiv v1
- 1차 출처: [논문](https://arxiv.org/abs/2611.38629) · [구현 저장소](https://github.com/Wenz0101/JS2)

### 기여와 아키텍처

JS²는 agent 작업을 독립적인 LLM 요청으로 취급하지 않고, 여러 LLM 호출과 tool 실행이 연결된 하나의 job으로 모델링합니다. 낮은 동시성에서는 decode가 병목이지만, 높은 동시성에서는 queueing delay가 주요 병목으로 바뀐다는 관찰에서 출발합니다.

시스템은 두 제어를 함께 수행합니다.

1. 남은 LLM 호출 수가 적은 agent task를 우선 처리해 job completion time을 줄입니다.
2. 현재 batch 및 가까운 미래의 부하를 추정해 speculative decoding(SD)을 사용할지 native decoding으로 전환할지 iteration 단위로 결정합니다.

SD on/off 경로는 별도 CUDA Graph로 구성해 speculation을 끈 상태에서 불필요한 경로 비용이 남는 문제를 줄입니다. 남은 task 단계는 명시적 plan, prompt에서 추출한 실행 상태, 과거 trajectory matching을 조합해 추정합니다. 저자들은 vLLM과 SGLang에 구현했다고 보고합니다.

### 운영·제어면 함의

Kubernetes의 Pod scheduler나 Kueue만으로 이 정책을 구현할 수는 없습니다. 이들은 GPU/Pod admission과 cluster quota를 관리하고, JS²가 다루는 것은 이미 실행 중인 serving replica 내부의 request iteration과 agent job 우선순위입니다.

따라서 제어면을 분리해야 합니다.

- Cluster scheduler: GPU·node·topology 배치
- Serving scheduler: request batch, agent job 우선순위, SD 경로 선택
- Agent runtime: 남은 tool/LLM 단계와 deadline·취소 상태 제공

실제 도입 시 agent가 보고한 remaining-step estimate가 부정확하면 긴 작업이 부당하게 밀릴 수 있습니다. 추정 confidence, starvation 방지, cancellation 및 retry 의미를 별도로 정의해야 합니다.

### 근거와 성숙도

저자들은 3개 모델, 4개 workload, 3개 workflow, 2개 GPU 플랫폼 및 실제 serving trace 2종을 평가했고, 최선 baseline 대비 평균 JCT 최대 2.10배 개선을 보고합니다. 이는 논문 저자 측 실측이지 독립 재현이나 production SLA 보증은 아닙니다. arXiv v1이므로 workload mix와 GPU별 결과를 확인한 뒤 판단해야 합니다.

**읽을 이유:** Agent workload를 단순 request throughput으로 최적화하는 접근의 한계를 명확히 보여줍니다. agent serving gateway를 설계한다면 queueing, job completion, speculative acceptance를 함께 측정할 근거가 됩니다.

## 2. Kueue 0.21.0 — DRA capacity와 quota 모델의 중요한 안정화

- 공개: 2026-11-30
- 1차 출처: [Kueue v0.21.0 릴리스](https://github.com/kubernetes-sigs/kueue/releases/tag/v0.21.0) · [전체 변경 이력](https://github.com/kubernetes-sigs/kueue/releases)

### 핵심 변경

이번 minor release는 DRA(Device Resource Allocation)와 MultiKueue의 운영 모델에 영향을 주며, 단순 patch upgrade로 취급하면 안 됩니다.

- Kueue CRD와 Go API에서 `v1beta1` 제거. 기존 CRD의 `status.storedVersions`를 확인하고 제공된 `hack/migrate-to-v1beta2.sh` 절차를 적용해야 합니다.
- DRA prioritized list가 Beta로 승격되고 기본 활성화됩니다.
- DRA consumable-capacity quota도 Beta로 승격되어 DeviceClass capacity dimension을 별도 quota resource로 표현할 수 있습니다.
- Dynamic Quota Orchestration과 MultiKueue 연계에 새 capacity provider 구성이 추가되고 기존 `MultiKueueConfig.spec.quotaManagement`는 deprecated 및 ignored 처리됩니다.
- ConcurrentAdmission Go API의 migration mode가 pointer로 변경됩니다.
- 여러 controller의 log key와 verbosity가 정리되어 기존 로그 기반 대시보드에 영향을 줄 수 있습니다.

### 운영·제어면 함의

DRA consumable capacity는 GPU를 단순히 'GPU 1개'로 세는 모델보다 세밀한 자원 정책을 표현할 기반입니다. 단, 실제 device driver가 노출하는 capacity dimension과 ClusterQueue quota resource 간 의미를 운영자가 일치시켜야 합니다.

업그레이드 전에 다음을 확인하십시오.

1. 모든 Kueue CRD의 storedVersions와 Go client/controller의 API import
2. `resources.deviceClassMappings`의 중복 counter/capacity source
3. `KueueDRAIntegration`을 끄는 환경의 종속 feature gate
4. 외부 AdmissionCheck가 PodSet별 `podSetUpdates`를 중복 생성하는지
5. MultiKueue quota 자동화에서 새 CapacityProvider 구성으로의 전환 여부
6. 로그 key와 verbosity 변경에 따른 Loki·Prometheus alert 영향

같은 기간 공개된 0.20.9 patch도 ConcurrentAdmission의 LocalQueue 이동, DRA resource matching, MultiKueue worker 복구 및 quota 회수 문제를 수정했습니다. 0.21.0만 읽고 직전 0.20 patch를 건너뛰지 마십시오.

### 근거와 성숙도

Kueue 공식 릴리스 노트와 서명된 release tag에 기록된 구현 변경입니다. 논문 제안이 아니라 실제 배포 가능한 프로젝트 릴리스지만, Beta 기능은 API와 feature gate의 후속 변화 가능성을 전제로 해야 합니다.

**읽을 이유:** GPU quota를 device count 중심에서 capacity dimension 중심으로 확장할 때 필요한 migration과 controller 계약을 구체적으로 보여줍니다.

## 3. Kubernetes 1.38 — Code freeze 이후 RC 단계 진입

- 상태 확인: 2026-12-03, v1.38.0-rc.0 및 release-1.38 branch 생성
- 1차 출처: [Kubernetes v1.38 Release Information](https://www.kubernetes.dev/resources/release/) · [v1.38.0-rc.0](https://github.com/kubernetes/kubernetes/releases/tag/v1.38.0-rc.0)

### 이번 주 신호

Kubernetes 1.38은 12월 3일 release branch가 만들어지고 RC0가 공개됐습니다. 최종 정식 릴리스 예정일은 12월 16일입니다. 따라서 지금은 새 기능을 production에 적용할 시점이 아니라, 플랫폼 호환성 검증을 고정할 시점입니다.

### 운영 함의

- CNI, CSI, device plugin/DRA driver, admission webhook, operator 및 인증 플러그인의 지원 버전을 확인합니다.
- API 제거·변경, deprecated field, CRD conversion 및 webhook 호환성을 사전 점검합니다.
- Narwhal처럼 여러 operator와 GitOps controller가 함께 동작하는 플랫폼은 단일 Kubernetes conformance만으로 충분하지 않습니다. 설치·upgrade·rollback·restore 시나리오를 묶어 검증해야 합니다.

### 근거와 성숙도

공식 release calendar와 RC 상태는 확인된 프로젝트 일정입니다. 이번 조사에서 1.38의 개별 기능이 특정 AI workload 성능을 개선한다는 근거는 확인하지 못했습니다. 그러므로 이 항목은 성능 주장보다 업그레이드 준비 신호로 해석해야 합니다.

## 4. MLflow·SGLang·MLX — 이번 주에는 신규 stable보다 변경 감시가 적절

- [MLflow releases](https://github.com/mlflow/mlflow/releases)
- [SGLang releases](https://github.com/sgl-project/sglang/releases)
- [MLX releases](https://github.com/ml-explore/mlx/releases)

이번 주 조사에서 MLflow 3.19, SGLang 0.5.24, MLX 0.32.6의 신규 stable release는 확인하지 못했습니다. 이전 브리핑에서 다룬 MLflow 3.18.0, SGLang 0.5.23, MLX 0.32.5를 새 소식처럼 반복하지 않습니다.

다만 MLflow 저장소에는 12월 3일 AI Gateway route의 cross-origin request blocking을 추가하는 PR이 열려 있습니다. 아직 병합·릴리스된 기능으로 간주할 수 없으므로 보안 설계의 watch item으로만 둡니다.

MLX 0.32.5의 공식 release는 11월 25일이며, 이번 기간에 후속 stable tag는 확인되지 않았습니다. KubeMetal에서는 버전 업그레이드보다 현재 고정 버전의 메모리, sampling determinism, inference latency 회귀 시험을 유지하는 편이 낫습니다.

## 우선순위

### Read now

1. JS²: agent job completion time과 speculative decoding의 공동 스케줄링
2. Kueue 0.21.0: v1beta1 제거, DRA capacity quota 및 MultiKueue migration
3. Kubernetes 1.38 RC: 12월 중순 업그레이드 대비

### Test / prototype

| 대상 | 성공 지표 | 실패 기준 |
|---|---|---|
| JS² 아이디어를 반영한 serving trace replay | 동일 부하에서 평균 JCT 개선, p95/p99 SLO 유지 | 평균만 개선되고 tail latency 또는 starvation 악화 |
| Kueue 0.21 upgrade rehearsal | CRD migration 완료, quota 회계 일치, Workload 중복 실행 0 | storedVersions 오류, quota 누수, 이중 실행 |
| Kubernetes 1.38 RC compatibility | CNI/CSI/DRA/Operator E2E 통과, rollback 가능 | 핵심 operator/webhook 실패 또는 데이터 경로 중단 |
| MLX 고정 버전 regression | 동일 prompt·seed에서 결과와 메모리 지표 재현 | 비결정성, memory growth, p95 latency 악화 |

### Watch

- JS² 공개 코드의 재현성, 실제 vLLM/SGLang upstream 적용 여부
- Kueue 0.21.x 후속 patch와 DRA capacity dimension 운영 사례
- Kubernetes 1.38 RC1 및 12월 16일 GA
- MLflow AI Gateway cross-origin PR의 병합·릴리스 여부
- SGLang·MLX의 다음 stable release

## 공개 OSS에 적용할 수 있는 방향

아래는 조사 결과에 근거한 **제안**이며, 현재 프로젝트에 이미 구현된 기능을 의미하지 않습니다.

- **Narwhal:** Kueue 0.21 호환성 검증을 별도 integration profile로 검토할 수 있습니다. 우선 CRD migration, DRA quota accounting, MultiKueue worker recovery를 테스트하고, 실제 지원 범위가 확인되기 전까지 통합 완료로 표현하지 않습니다.
- **KubeMetal:** JS²의 전체 런타임을 그대로 이식하기보다 agent trace replay에서 request queueing, tool wait, decode time, job completion time을 분리 계측하는 실험이 적절합니다. MLX는 새 stable이 확인되지 않았으므로 현재 버전을 고정합니다.
- **Beluga:** 이번 주에 직접 적용할 신규 데이터 플랫폼 기능은 확인하지 못했습니다. Kueue를 추가한다면 Flink/Trino 등 기존 데이터 workload와 GPU job 간 quota·priority 경계를 먼저 정의해야 합니다.

## 조사 범위와 제외 사항

11월 28일~12월 4일의 공개 논문·공식 release·저장소 변경을 중심으로 검토했습니다. 이번 기간에 확인되지 않은 국내 신규 release, NPU scheduler 성능 수치, MLflow stable upgrade, 새로운 Apple Silicon MLX benchmark는 포함하지 않았습니다. 벤더 홍보 수치나 이전 기간의 발표를 이번 주 신규 성과처럼 재사용하지 않았습니다.

---
title: "AI Infrastructure Weekly · 2026 W50 — Agent Pod right-sizing과 inference runtime의 운영 경계"
description: "KAIROS의 사전 자원 추정, Kueue DRA quota, SGLang·vLLM의 런타임 변화와 MLflow tracing 보안·신뢰성 업데이트를 분석합니다."
pubDate: 2026-12-11
tags: ["AI Infrastructure", "Kubernetes", "MLOps", "GPU", "Research"]
featured: false
draft: false
---

> AI 보조 리서치입니다. 2026-12-05~12-11 사이 공개된 1차 자료를 확인해 선정했습니다. 논문 실험값, 프로젝트 릴리스 노트의 자체 성능 주장, 운영 제안을 구분했습니다. 개인·고객 정보는 포함하지 않습니다.

## 이번 주 판단

이번 주의 핵심 변화는 Agentic AI의 자원 관리 대상이 GPU inference Pod에 한정되지 않는다는 점입니다. Agent harness는 CPU·DRAM·스토리지 자원을 사용하고, tool 실행과 inference 사이에서 수요가 크게 바뀝니다. 동시에 inference runtime은 API 호환성, 관리자 인증, KV 계층화, GPU backend를 더 명시적으로 다루고 있습니다.

## 1. KAIROS — Agent harness를 scheduling 전에 right-size

**발표:** 2026-12-05 · **근거:** arXiv preprint v1

- [논문: An AI-Native Multi-Agent Resource Provisioning Framework for Right-Sizing Agentic AI Workloads on Kubernetes](https://arxiv.org/abs/2612.08643)
- [llm-d](https://llm-d.ai/) · [Kubernetes VPA](https://github.com/kubernetes/autoscaler/tree/master/vertical-pod-autoscaler)

KAIROS는 GPU inference replica가 아니라 CPU/DRAM 측 Agent harness Pod의 과대 요청을 문제로 삼습니다. 일반적인 monitoring 기반 VPA는 Pod가 스케줄된 뒤에야 관측값을 얻으므로, 처음부터 큰 request를 선언해 Pending에 머무는 workload를 구제하지 못할 수 있습니다.

### 구조와 제어면

네 개의 협력 agent가 다음 역할을 나눕니다.

1. Interface Agent: Pod 생성 시 manifest를 빠르게 screening
2. Planner Agent: 과대 요청이 의심될 때 entry command, import library, tool, 환경변수, prompt 및 workload 코드를 분석해 자원 요구량 예측
3. Monitoring Agent: 실행 중인 Pod의 사용량을 관측해 추정치 보정
4. Control Agent: event graph 탐색으로 specialist 호출, workload consolidation 및 node power-state 정책 조정

논문 구현은 admission 경로의 screening을 짧게 유지하고, 상세 분석은 필요한 경우에만 수행합니다. KAIROS는 llm-d와 함께 동작하며 workload source 분석에 kubectl-ai, KWOK, kubectl 등을 사용합니다.

### 측정 결과와 해석

저자들은 3노드 bare-metal GPU 클러스터(Kubernetes 1.34, llm-d 0.7, A100)에서 low/medium/high 부하를 평가했습니다. 논문은 best baseline 대비 에너지 절감 24.3%/18.9%/9.5%, job completion 증가 16%/37%/2.19배를 보고합니다. 고부하에서 node power-state 제어를 끄면 completion은 2.58배지만 에너지는 baseline보다 24.5% 증가했습니다. 실험 run에서 OOM kill이나 예상 밖 Pod/Job restart가 없었다고 보고합니다.

이 수치는 논문 저자 실험이며 독립 재현이나 대규모 fleet 결과가 아닙니다. 테스트베드는 3노드이고 root 권한의 power-state 제어가 가능했습니다. 논문은 향후 공개를 예고하지만 이번 조사에서 재현 가능한 공개 구현은 확인하지 못했습니다.

### 운영 트레이드오프

- 사전 예측은 Pending 시간을 줄일 수 있지만 잘못된 축소는 OOM과 tail latency를 만든다.
- source-code 분석은 민감한 코드와 prompt를 admission controller에 전달할 수 있다. 임의 코드 실행·외부 검색·LLM tool 권한을 admission 경로에 허용하면 안 된다.
- 권장 구조는 deterministic screening → 격리된 read-only 분석 → request recommendation → 정책 상한/하한 검증 → scheduler admission이다. LLM이 직접 Pod를 생성하거나 권한을 확대하지 않게 한다.
- VPA/HPA/Kueue와 책임이 겹치지 않도록 KAIROS형 구성요소는 request recommendation과 workload profile을 제공하고 최종 admission은 기존 정책 계층에 남기는 편이 안전하다.

**판단:** 이번 주 가장 읽을 가치가 높은 preprint. 다만 바로 배포할 구현이 아니라 Agent harness의 CPU·memory request를 사전 측정하는 실험 설계의 근거로 활용한다.

## 2. Inference runtime의 안정화: SGLang 1.0과 vLLM 0.35.0

### SGLang 1.0.0

**발표:** 2026-12-04 · [공식 릴리스](https://github.com/sgl-project/sglang/releases/tag/v1.0.0)

SGLang 1.0은 0.5 계열 기능을 새로 발명하기보다 1.x 호환성 경계를 명확히 하는 안정화 릴리스입니다.

- 0.5에서 경고 후 무시·수정하던 일부 미지원 설정을 startup error 또는 4xx로 거부
- deprecated flag·환경변수 제거
- admin route에 별도 `--admin-api-key` 요구
- `sgl-router 0.1.0`가 기존 model gateway를 대체하고 Rust frontend가 HTTP API 대부분을 지원
- Paged Experts로 GPU 메모리보다 큰 MoE 모델을 consumer GPU에서 실행하는 opt-in 경로 추가

릴리스 노트는 GB300 DeepSeek-V4.1-Flash PD에서 GPU당 throughput 최대 59% 향상, 긴 공유 prefix에서 first-token 최대 49% 단축 등을 보고합니다. 이는 특정 hardware/model/config의 프로젝트 자체 측정치이며 일반 workload의 보장치가 아닙니다.

**운영 영향:** 0.5 → 1.0은 단순 image 교체가 아닙니다. 기존 launch flags, 환경변수, gateway endpoint, admin credential을 inventory하고 reject-on-unknown 동작을 staging에서 확인해야 합니다. 관리자 API 키를 inference API key와 분리하고 Secret/NetworkPolicy로 보호합니다.

### vLLM 0.35.0

**발표:** 2026-12-08 · [공식 릴리스](https://github.com/vllm-project/vllm/releases/tag/v0.35.0)

주요 platform 변화:

- 기본 release image가 Python 3.14로 이동
- CUDA 기본 빌드 13.2.1, ROCm image/wheel 10.1로 이동
- XPU·CPU artifact와 arm64 CPU wheel 제공
- GDS KV offloading, async CPU tier initialization, Mooncake 기반 KV/EP 경로 확장
- `/health_generate` readiness endpoint와 Rust frontend API 확장
- 24개 security PR을 포함한 input/media/archive/path validation 강화

릴리스 노트에는 GB300/Hopper/MI355X 등의 모델별 성능 수치가 다수 포함됩니다. 이 수치는 해당 release의 vendor/project benchmark로 분류해야 하며 다른 GPU 세대에 일반화하지 않습니다.

**운영 영향:** Python·CUDA·ROCm·FlashInfer·AITER가 함께 바뀌므로 wheel만 교체하지 말고 image digest 단위로 검증합니다. GPU Operator driver compatibility, custom kernel, NIXL/Mooncake, tokenizer/model revision을 함께 고정합니다. `/health_generate`는 단순 HTTP liveness가 아니라 실제 generation readiness gate로 평가할 가치가 있습니다.

**판단:** 두 프로젝트 모두 정식 릴리스. SGLang은 API/config migration, vLLM은 toolchain·accelerator matrix가 주요 위험입니다. 한 번에 둘 다 교체하지 말고 별도 canary로 비교합니다.

## 3. Kueue 0.21.1 — DRA quota와 workload lifecycle의 correctness

**발표:** 2026-12-10 · [공식 v0.21.1 릴리스](https://github.com/kubernetes-sigs/kueue/releases/tag/v0.21.1)

0.21.1은 0.21.0 이후의 scheduler, DRA, MultiKueue, topology-aware scheduling, observability 수정과 Helm upgrade 주의사항을 포함합니다.

중요 항목:

- DRA ResourceClaimTemplate을 삭제 후 같은 이름으로 다시 만들 때 pending Workload의 quota charge를 재계산하지 못하던 문제 수정
- MultiKueue에서 worker preemption/re-admission, worker disconnect, remote Job 삭제 시 manager/worker quota가 남거나 조기 정리되는 문제 수정
- Spark 3.0+ driver/executor template init container를 quota reservation에 포함
- KueueViz non-WebSocket API의 WebSocket Upgrade header를 이용한 authz 우회 수정
- Cohort subtree quota/reservation metric stale 값 수정
- preemption candidate selection 성능 및 WorkloadPriorityClass reconciliation 개선

**업그레이드 주의:** Helm `--reuse-values`는 이전 image tag를 유지할 수 있습니다. 첫 upgrade에는 `--reset-then-reuse-values` 또는 image tag 명시가 필요할 수 있습니다. Spark template init container의 request가 quota에 새로 포함되므로 기존 ClusterQueue의 여유 quota를 확인합니다. 음수 `timeSharing.negativeBoost`는 의미가 뒤집혀 있었으며 양수 값으로 수정해야 합니다.

**제어면 함의:** DRA device allocation과 Kueue quota accounting은 동일한 상태가 아닙니다. ResourceClaimTemplate 재생성, Workload 재-admission, MultiKueue worker 장애를 포함한 lifecycle 테스트가 필요합니다. KueueViz를 외부 노출한다면 인증 우회 수정이 포함된 버전으로 올리고 별도 인증 회귀시험을 수행합니다.

**성숙도:** 공식 stable patch이며 구체적인 버그 수정 목록이 제시됐습니다. 성능 개선 수치보다 correctness/security 수정 자체가 적용 근거입니다.

## 4. MLflow 3.18.1 — tracing 신뢰성과 gateway 보안

**발표:** 2026-12-09 · [공식 릴리스](https://github.com/mlflow/mlflow/releases/tag/v3.18.1)

이번 patch는 기능 추가보다 production tracing과 gateway hardening에 중요합니다.

- `log_spans()`를 request_id 순서로 삽입해 SQL trace primary-key deadlock 회피
- OTLP export에서 tagged root span이 누락되는 문제 수정
- OTLP trace request의 decompressed body size 제한
- AI Gateway route에 cross-origin request blocking 적용
- Assistant session directory를 server user 전용으로 제한
- evaluation/scorer endpoint에서 DENY trace 및 serialized scorer validation 보강
- 모델의 batch inference 가능 여부를 기록하는 experimental `inference.batchable` 인자 추가

**운영 의미:** MLflow tracing을 agent quality gate에 연결한다면 trace 유실·중복·순서 역전이 평가 결과를 오염시킬 수 있습니다. 3.18.1로 올린 뒤 OTLP exporter, root span 보존, request_id 순서, 대형 compressed payload 거부, Gateway CORS 및 권한 테스트를 수행합니다.

**성숙도:** 공식 patch release. 다만 `inference.batchable`은 experimental metadata이므로 실제 serving batch compatibility를 증명하는 근거로 사용하지 않습니다.

## 5. Kubernetes 1.38 RC1 및 지원 브랜치 patch

- [v1.38.0-rc.1](https://github.com/kubernetes/kubernetes/releases/tag/v1.38.0-rc.1) · 2026-12-10
- [Release calendar](https://www.kubernetes.dev/resources/release/)
- [v1.38 deprecation 안내](https://kubernetes.io/blog/2026/11/23/kubernetes-v1-38-sneak-peek/)
- [v1.37.4 / v1.36.8 / v1.35.12 patch history](https://kubernetes.io/releases/)

1.38 GA는 12월 16일 예정이며 RC1은 pre-release입니다. 12월 8일에는 1.37.4, 1.36.8, 1.35.12 patch가 공개됐습니다.

1.38에서는 오래된 kubectl WebSocket opt-out 환경변수 제거 등 deprecation을 확인해야 합니다. RC1을 운영 cluster에 바로 넣기보다 CNI/CSI, device plugin/DRA, admission webhook, CRD conversion, GitOps controller를 포함한 upgrade/rollback matrix를 staging에서 검증합니다.

**성숙도:** 공식 release candidate 및 공식 patch release. RC는 GA와 동일하지 않습니다.

## Read now

1. [KAIROS](https://arxiv.org/abs/2612.08643) — Agent harness의 CPU/DRAM right-sizing을 admission 전에 다루는 이유
2. [Kueue 0.21.1](https://github.com/kubernetes-sigs/kueue/releases/tag/v0.21.1) — DRA·MultiKueue quota correctness와 보안 수정
3. [SGLang 1.0.0](https://github.com/sgl-project/sglang/releases/tag/v1.0.0) — config rejection 및 admin API 분리
4. [vLLM 0.35.0](https://github.com/vllm-project/vllm/releases/tag/v0.35.0) — Python/CUDA/ROCm toolchain 변경
5. [MLflow 3.18.1](https://github.com/mlflow/mlflow/releases/tag/v3.18.1) — trace integrity와 gateway hardening

## Test / prototype

| 실험 | 성공 지표 | 실패 기준 |
|---|---|---|
| Agent harness request profiling | CPU/memory request-to-usage ratio 개선, Pending P95 감소 | OOM, restart, job completion 회귀 |
| Kueue 0.21.1 migration | DRA quota와 실제 Pod allocation 일치, worker 중복 실행 0 | quota leak, under-reservation, duplicate job |
| SGLang 1.0 canary | deprecated/invalid config가 명확히 fail-fast, admin route 인증 분리 | 무단 admin 접근, 기존 workload의 silent behavior change |
| vLLM 0.35 canary | generation readiness 정상, TTFT/TPOT SLO 유지 | CUDA/driver mismatch, OOM, p99 회귀 |
| MLflow 3.18.1 | root span 보존, OTLP export 누락 0, CORS/size policy 통과 | trace loss, 권한 우회, gateway 5xx 증가 |

## Watch

- KAIROS의 공개 구현과 더 큰 cluster·다양한 Agent harness에서의 재현
- SGLang 1.x 후속 patch와 router/frontend 호환성
- vLLM 0.35의 CUDA 13.2·Python 3.14 운영 호환성 및 실제 accelerator별 성능
- Kueue 0.21.x 후속 DRA/MultiKueue lifecycle 수정
- Kubernetes 1.38 GA 및 deprecation 최종 목록
- MLflow 3.19 이후 tracing/evaluation lifecycle

## OSS 적용 가능성

- **Narwhal — 제안:** Kueue 0.21.1의 DRA quota, MultiKueue failover, KueueViz auth regression을 독립 compatibility test profile로 검토합니다. 현재 Narwhal에 Kueue 통합이 구현됐다고 간주하지 않습니다.
- **KubeMetal — 제안:** MLflow 3.18.1로 tracing stack을 검증하고, vLLM 0.35 CPU/macOS arm64 artifact는 GPU 가속 경로가 아니라 CPU baseline 용도로만 별도 확인합니다. MLX가 vLLM과 동일한 Metal runtime을 제공하는 것은 아닙니다.
- **Beluga — 제한적:** 이번 주 변화 중 직접 적용할 신규 기능은 확인되지 않았습니다. 향후 GPU-backed data/agent job을 도입할 때 Kueue quota와 harness right-sizing을 함께 설계할 수 있습니다.

위 내용은 검토 제안이며 해당 기능이 프로젝트에 구현되었다는 뜻은 아닙니다.

## 조사 범위와 제외

2026-12-05~12-11 공개된 논문·공식 릴리스·Kubernetes release 자료를 우선 확인했습니다. 이번 기간에 MLX core의 새 정식 릴리스는 확인되지 않아 0.32.5를 반복 소개하지 않았습니다. 국내 생태계에서 이번 cutoff 내에 아키텍처 판단을 바꿀 수준의 검증 가능한 1차 출처 업데이트는 선정하지 않았습니다. 확인되지 않은 소식과 벤치마크는 제외했습니다.

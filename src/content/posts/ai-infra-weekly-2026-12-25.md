---
title: "AI Infrastructure Weekly · 2026-12-25 — Agent 운영 루프, MLflow Tracing, MLX JIT와 Kubernetes 보안"
description: "MLflow 3.19, SGLang 1.0.1, MLX 0.33, Kubernetes 1.38의 Agent 운영·로컬 컴퓨트·런타임 보안 변화를 분석합니다."
pubDate: 2026-12-25
tags: ["AI Infrastructure", "Kubernetes", "Cloud Native", "MLOps", "MLflow", "MLX", "Inference", "Security"]
featured: false
draft: false
---

> AI 보조 리서치입니다. 조사 기준일 2026-12-25. 직전 실질 브리핑(2026-12-18) 이후 공개되거나 직전 브리핑 직후 확인된 공식 릴리스와 프로젝트 문서를 검토했습니다. 성능 수치는 프로젝트 측 보고인지 구분하고, Alpha 기능을 production-ready로 표현하지 않습니다.

## 이번 주 판단

이번 주의 실질적 변화는 **Agent 운영을 추적·회귀검증하는 MLflow 경로, inference runtime의 실행/배포 계약, 그리고 로컬 Apple Silicon JIT·메모리 제어가 함께 진전된 것**입니다. Kubernetes 1.38은 보안 프로파일을 OCI artifact로 배포하는 Alpha 경로를 제시했습니다. 이 네 항목은 서로 다른 계층이지만, model/runtime artifact와 실행 정책을 재현 가능하게 고정한다는 공통점이 있습니다.

새로 공개된 연구 논문 가운데 이번 주(12월 19~25일) 날짜와 1차 출처를 확인해 기술 판단을 바꿀 만큼 검증 가능한 시스템 논문은 선정하지 않았습니다. 따라서 이전 주의 SMetric/SpecSched 논문을 반복하지 않습니다.

## 1. MLflow 3.19.0 — Production trace를 Agent regression test로 전환

- 공식 릴리스: 2026-12-21
- 1차 출처: [MLflow 3.19.0 Release](https://github.com/mlflow/mlflow/releases/tag/v3.19.0)

MLflow 3.19.0은 Agent 운영 중 발견한 실패를 조사하고, 실제 trace를 회귀 테스트 데이터로 재사용하는 흐름을 강화합니다.

핵심 기능은 세 가지입니다.

1. Python API에서 Issue Detection 실행을 시작하고 notebook/job에서 진행 상태와 trace evidence를 확인합니다.
2. Trace 이름, numeric assessment 조건으로 검색하고 session hierarchy를 탐색합니다. AI-generated filter preview에는 설정된 AI Gateway endpoint가 필요합니다.
3. Experiment의 trace와 Prompt Playground 예제를 single-turn evaluation dataset으로 옮겨 회귀 테스트에 사용합니다.

**아키텍처/제어면 함의**

운영 루프를 다음과 같이 구성할 수 있습니다.

- Serving runtime: trace 및 span 생성
- MLflow Tracking: trace, assessment, session 관계 저장
- Issue Detection: 반복 실패 후보 탐색
- Evaluation Dataset: 실제 실패 사례를 재현 가능한 평가 입력으로 고정
- CI/Release gate: 변경 전후의 scorer와 평가 결과 비교

즉, 단순 trace viewer를 넘어 production example → issue triage → regression dataset → release evaluation으로 이어지는 품질 피드백 루프입니다.

**운영 trade-off 및 주의사항**

- Issue Detection은 experimental입니다.
- Self-hosted server에는 SQL backend, background jobs, 설정된 model이 필요합니다.
- Python 설치 최소 버전은 3.11입니다.
- Workspace resource read grants, version-tier DENY, user permission API 등 권한 모델 변경을 확인해야 합니다.
- DB migration 전 SQL backend를 백업하고 writer를 중지한 뒤 `mlflow db upgrade`를 수행해야 합니다.

**성숙도/근거:** 공식 stable release지만 Issue Detection은 experimental로 표시됩니다. 성능 개선 benchmark를 주장하는 릴리스가 아니라 workflow 및 권한 동작 변경입니다.

**왜 읽을 가치가 있는가:** Agent 평가를 합성 benchmark에만 의존하지 않고, 실제 운영 trace를 regression corpus로 바꾸는 방법을 구체화합니다.

## 2. SGLang 1.0.1 — Serving runtime의 model·hardware·image 계약 변화

- 공식 릴리스: 2026-12-22
- 1차 출처: [SGLang v1.0.1 Release](https://github.com/sgl-project/sglang/releases/tag/v1.0.1)

SGLang 1.0.1은 1.0 이후 모델 지원과 backend 최적화를 확장하면서 설치 및 이미지 배포 경계도 바꿨습니다.

운영자가 확인할 변경:

- CUDA 13.4 경로는 PyTorch 2.15를 요구합니다.
- 플랫폼별 Docker Hub repository가 분리됐습니다. NVIDIA, AMD ROCm, Intel XPU, CPU image의 repository/tag를 다시 고정해야 합니다.
- speculative decoding 관련 deadlock 및 replay correctness 수정이 포함됐습니다.
- `--training-free-loop` 등 신규 실행 경로가 추가됐습니다.
- NVFP4 online quantization이 dense model에도 확장됐습니다.

릴리스 노트는 특정 구성에서의 성능도 보고합니다. 예를 들어 Muse Spark Open의 multi-turn Agent workload에서 8x H200 기준 1.8~2.2배 throughput, 8x B200 기준 사용자별 output 26% 빠른 결과를 기재합니다. 이는 SGLang 프로젝트가 특정 모델·하드웨어·설정에서 보고한 수치이며, 독립 재현이나 일반적 기대치가 아닙니다.

**아키텍처/제어면 함의**

Kubernetes deployment에서는 단순히 SGLang tag만 바꾸지 말고 다음을 하나의 immutable runtime profile로 관리해야 합니다.

- image repository + digest
- Python/PyTorch/CUDA 조합
- GPU architecture 및 driver
- model revision과 quantization mode
- speculative decoding 설정
- readiness 및 admin API 인증 설정

특히 1.0.1의 CUDA 13.4/PyTorch 2.15 요구사항은 기존 1.0.0 image와 동일한 runtime dependency로 취급하면 안 됩니다.

**운영 trade-off**

새로운 모델 지원과 backend 경로가 늘수록 image matrix와 regression 비용이 증가합니다. GPU별 성능 숫자만 보고 승격하지 말고 startup, model load, warmup, TTFT/TPOT, long-context, cancellation, restart, rolling update를 검증해야 합니다.

**성숙도/근거:** 공식 stable release. 성능 수치는 프로젝트 측 hardware-specific 측정입니다.

**왜 읽을 가치가 있는가:** inference runtime upgrade를 애플리케이션 배포가 아니라 GPU/driver/PyTorch/model을 묶는 플랫폼 호환성 변경으로 다뤄야 함을 보여줍니다.

## 3. MLX 0.33.0 — JIT training fusion과 자동 checkpointing

- 공식 릴리스: 2026-12-18 07:28 UTC
- 1차 출처: [MLX v0.33.0 Release](https://github.com/ml-explore/mlx/releases/tag/v0.33.0)

직전 주간 브리핑 작성 시각 이후 공개된 MLX 0.33.0은 Apple Silicon 로컬 학습 및 실험 환경에 직접 관련됩니다.

주요 변경:

- JIT compiler의 training op fusion 개선
- `MLX_COMPILE_RECOMPUTE=1`로 JIT automatic checkpointing 활성화
- `MLX_ENABLE_INT8_QMM=1`로 quantized matmul의 Int8 NAX 경로 사용
- head dimension이 256보다 큰 Metal SDPA vector kernel tile 크기 조정
- gradient clipping을 FP32에서 수행

**아키텍처 의미**

Automatic checkpointing은 forward 중간 activation을 모두 보관하는 대신 필요한 값을 재계산하는 메모리/연산 trade-off를 제어합니다. 긴 sequence나 큰 model의 local fine-tuning에서 메모리 한계에 접근할 때 검토할 수 있습니다.

Int8 NAX 경로는 quantized matrix multiplication의 별도 실행 경로입니다. 실제 이득은 모델 shape, quantization, Metal kernel 선택, batch/sequence 길이에 따라 달라지므로 일반적인 속도 향상으로 해석하면 안 됩니다.

**운영 trade-off**

- checkpointing은 메모리를 절약하는 대신 recompute 비용을 추가할 수 있습니다.
- fusion 변경은 수치 오차, compile time, warmup, peak memory를 다시 측정해야 합니다.
- Ubuntu 22.04, macOS 14, Python 3.10용 prebuilt binary가 제거됐습니다. 해당 환경은 source build 경로가 필요합니다.

**성숙도/근거:** 공식 stable release와 변경 로그. 이 릴리스 페이지는 일반적인 성능 향상 수치를 제공하지 않으므로 별도 benchmark를 인용하지 않습니다.

**왜 읽을 가치가 있는가:** 로컬 MLX를 단순 추론 실행기가 아니라 제한된 unified memory에서 학습·실험하는 컴퓨트 환경으로 활용할 때 checkpointing과 compiler 최적화가 중요합니다.

## 4. Kubernetes 1.38 — OCI registry 기반 seccomp profile과 Dynamic Pods

- Kubernetes 1.38 GA: 2026-12-16
- OCI seccomp 상세 발표: 2026-12-22
- 1차 출처: [OCI seccomp profiles (Alpha)](https://kubernetes.io/blog/2026/12/22/kubernetes-v1-38-seccomp-profiles-from-oci-registries-alpha/) · [v1.38 release](https://kubernetes.io/blog/2026/12/16/kubernetes-v1-38-release/)

Kubernetes 1.38은 두 가지 서로 다른 실험적 경로를 제공합니다.

### OCI registry에서 seccomp profile 가져오기

기존 `Localhost` seccomp profile은 실행될 수 있는 각 node에 파일이 있어야 했습니다. OCI 방식은 profile을 image와 마찬가지로 registry에서 가져옵니다.

- Pod의 seccompProfile type을 OCI로 지정
- `oci.ref`는 registry와 digest를 포함해야 하며 tag-only reference는 허용하지 않음
- kubelet은 CRI의 `PullSecurityProfile` 호출을 통해 profile을 가져옴
- image pull credentials와 동일한 credential 경로 사용
- runtime은 node의 base profile과 결합하며, registry profile은 정책을 더 엄격하게 만들 수 있지만 느슨하게 만들 수는 없음
- `SecurityProfilePulled` event와 `kubelet_security_profile_pull_duration_seconds` histogram 제공

현재 CRI-O 1.38에서 지원하며 containerd 지원은 진행 중입니다.

**운영 의미:** seccomp profile을 OCI artifact로 versioning/signing/mirroring할 수 있어 workload와 실행 정책을 같은 공급망으로 관리할 수 있습니다. 반면 registry availability, credential scope, digest pinning, runtime support matrix가 새 운영 의존성이 됩니다.

이 기능은 Alpha이며 production 기본값으로 사용하면 안 됩니다.

### Dynamic Pods

v1.38은 `pods/dynamic` subresource를 통해 실행 중인 적격 Linux Pod에 일반 container를 추가·제거하는 Alpha 기능을 도입했습니다. `DynamicNodeLocalEphemeralVolumes`는 emptyDir, configMap, secret 같은 node-local ephemeral volume의 동적 추가/제거를 확장합니다.

Agent가 짧은 tool 작업마다 새 Pod를 만들고 초기화하는 비용을 줄일 수 있는 잠재력이 있지만, Pod 내부 실행 구성이 동적으로 바뀌는 만큼 권한 경계가 중요합니다.

**운영 trade-off:** 이 기능을 도입할 경우 `pods/dynamic` RBAC, admission policy, audit event, container lifecycle, volume cleanup을 함께 검증해야 합니다. 일반 Pod 생성 권한과 동적 container 변경 권한을 동일하게 취급하지 않는 것이 좋습니다.

**성숙도/근거:** Kubernetes 공식 문서의 Alpha 기능입니다. OCI seccomp의 container runtime 지원은 CRI-O와 containerd 간 차이가 있으므로 runtime별 검증이 필요합니다.

**왜 읽을 가치가 있는가:** Agent sandbox의 실행환경과 보안 정책을 Pod lifecycle 및 OCI artifact supply chain에 연결할 수 있는 초기 Kubernetes API 방향을 보여줍니다.

## 프로젝트 및 생태계 상태

- **Kubernetes:** 1.38.0은 2026-12-16 GA. 이번 주 추가로 주목할 내용은 OCI seccomp와 Dynamic Pods의 Alpha 경로입니다.
- **Kueue:** 0.21.2는 12월 17일 릴리스로 직전 주간 브리핑에 포함됐으므로 반복하지 않습니다.
- **vLLM:** 이번 조사 기간에 새 stable release를 확인하지 못했습니다.
- **MLflow:** 3.19.0 stable, Issue Detection은 experimental.
- **SGLang:** 1.0.1 stable.
- **MLX:** 0.33.0 stable.
- **국내 생태계:** 이번 기간 기술 판단을 바꿀 정도로 검증 가능한 국내 1차 출처 발표는 선정하지 않았습니다.

## 우선순위

### Read now

1. [MLflow 3.19.0](https://github.com/mlflow/mlflow/releases/tag/v3.19.0) — production trace를 regression test로 전환
2. [Kubernetes OCI seccomp](https://kubernetes.io/blog/2026/12/22/kubernetes-v1-38-seccomp-profiles-from-oci-registries-alpha/) — profile 공급망과 runtime 경계
3. [SGLang 1.0.1](https://github.com/sgl-project/sglang/releases/tag/v1.0.1) — CUDA/PyTorch/image compatibility
4. [MLX 0.33.0](https://github.com/ml-explore/mlx/releases/tag/v0.33.0) — JIT checkpointing과 Int8 경로

### Test / prototype

| 실험 | 성공 지표 | 실패 기준 |
|---|---|---|
| MLflow trace-to-regression | 동일 trace replay 가능, issue triage 재현성, release 전 회귀 탐지 | trace/span 누락, 비결정적 scorer, 권한 과다 부여 |
| SGLang 1.0.1 canary | 고정 image digest, 모델 로드 성공, TTFT/TPOT SLO 유지 | CUDA/PyTorch mismatch, startup 실패, p99 악화 |
| MLX 0.33 checkpointing | peak memory 감소, 동일 평가 품질, 학습 완료시간 수용 가능 | recompute로 시간 초과, loss divergence, compile instability |
| OCI seccomp lab | digest 고정, profile pull/검증 성공, syscall 차단 확인 | runtime 미지원, profile pull 실패, 정책 우회 |
| Dynamic Pods lab | tool container lifecycle 및 volume cleanup 정상 | RBAC 우회, 잔존 container/volume, audit 누락 |

### Watch

- MLflow Issue Detection의 experimental 범위와 평가 자동화 성숙도
- SGLang 1.0.x의 CUDA 13.4/PyTorch 2.15 및 image 분리 후 patch
- MLX 0.33 compiler/checkpointing regression 및 후속 stable
- containerd의 OCI seccomp profile 지원
- Kubernetes Dynamic Pods의 API 및 RBAC/admission 정책 성숙도
- Agent trace 기반 production regression dataset 운영 사례

## 공개 OSS 적용 검토

### Narwhal — 제안

- Kubernetes 1.38 OCI seccomp를 CRI-O 기반 실험 profile로 검증
- registry digest pinning, pull credential, profile pull failure 및 audit event 회귀 테스트
- Dynamic Pods는 RBAC/admission/audit 경계가 정리될 때까지 Alpha lab으로만 분리

이는 Narwhal에 해당 기능이 이미 구현됐다는 의미가 아니라 향후 호환성 검증 후보입니다.

### KubeMetal — 제안

- MLX 0.33.0을 별도 실험 branch 또는 pinned environment에서 평가
- `MLX_COMPILE_RECOMPUTE=1` on/off로 peak memory, step time, loss, compile/warmup time 비교
- Int8 NAX 경로는 실제 모델 shape에서 baseline과 비교
- MLflow 3.19 trace를 Agent regression dataset으로 변환하는 흐름 검토

현재 KubeMetal에 MLX 0.33.0 또는 MLflow 3.19.0이 적용됐다는 뜻은 아닙니다.

### Beluga — 조건부 제안

- 이번 주 신규 기능 중 Beluga 데이터 플랫폼에 직접 적용할 변경은 확인되지 않았습니다.
- 향후 Agent 기반 데이터 운영 작업이 추가되면 MLflow trace-to-regression을 검토할 수 있습니다.
- 현재 Flink/Trino/Kafka lifecycle에 Dynamic Pods를 도입할 근거는 부족합니다.

---

**결론:** 이번 주에는 새로운 GPU scheduler 논문보다 운영 품질의 닫힌 루프가 더 실질적입니다. MLflow는 production trace를 테스트 자산으로 만들고, SGLang은 serving runtime의 하드웨어·이미지 계약을 명확히 하며, MLX는 unified memory 환경에서 재계산을 이용한 학습 최적화를 확장합니다. Kubernetes는 OCI artifact와 Pod 동적 구성으로 보안 및 Agent 실행환경의 새로운 제어 지점을 열었지만, Alpha 기능은 격리된 실험으로 다루는 것이 타당합니다.

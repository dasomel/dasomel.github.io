---
title: "AI Infrastructure Weekly · 2027-01-01 — vLLM 0.36, MLflow SSRF, 이기종 가속기 운영"
description: "vLLM 0.36의 KV·분산 serving 변화, MLflow Judge SSRF 보안 권고, 국내 GPU·NPU 통합 운영 실증을 분석합니다."
pubDate: 2027-01-01
tags: ["AI Infrastructure", "Kubernetes", "Cloud Native", "MLOps", "Inference", "GPU", "NPU", "Security"]
featured: false
draft: false
---

> AI 보조 리서치입니다. 조사 기준일 2027-01-01. 직전 실질 브리핑(2026-12-25) 이후 확인된 릴리스·보안 권고·생태계 신호를 검토했습니다. 벤더 및 언론 보도 수치는 독립 검증값으로 취급하지 않으며, 확인되지 않은 구현·성능 주장은 제외했습니다.

## 이번 주 판단

이번 주의 신규 신호는 세 가지입니다. vLLM 0.36.0은 KV cache, speculative decoding, weight loading, sleep/wake 등 serving runtime의 메모리·시작·분산 추론 경로를 넓혔습니다. 12월 29일 공개된 MLflow SSRF 보안 권고는 GenAI evaluation/Judge를 운영하는 MLOps 환경에서 scorer 입력 검증과 egress 통제를 다시 점검해야 함을 보여줍니다. 국내 GPU·NPU 혼합 실증 보도는 accelerator-neutral orchestration의 현실적 요구를 드러내지만, 공개된 정량 benchmark는 부족합니다.

조사 기간(2026-12-26~2027-01-01)에 Kubernetes, Kueue, MLX의 새로운 stable release는 확인하지 못했습니다. 직전 주에 다룬 Kubernetes 1.38, MLflow 3.19, SGLang 1.0.1, MLX 0.33.0은 반복하지 않습니다.

## 1. vLLM 0.36.0 — KV cache, speculative decoding, 대규모 serving 경로의 확장

- 공식 릴리스: 2026-12-25 10:21 UTC (19:21 KST)
- 1차 출처: [vLLM v0.36.0 release](https://github.com/vllm-project/vllm/releases/tag/v0.36.0)

이 릴리스는 직전 12월 25일 브리핑 발행 시각 이후 공개됐습니다. 1,055 commits, 427 contributors를 포함하며, attention/KV cache, speculative decoding, runtime startup, large-scale serving 영역의 변화가 중요합니다.

**핵심 기여**
- Hopper SM90에서 FlashAttention 4를 통한 native FP8-KV attention
- Full-attention layer용 NVFP4 KV cache와 sliding-window layer용 FP8 조합
- Intel XPU의 XPU_ATTN backend 및 Extensible KV Cache
- ZAYA1.5 self-speculative decoding, Cohere DSpark draft 및 여러 speculative decoding 경로
- MoE·Mamba/SSM 상태와 cache block 관리 개선
- Fast Start의 engine-to-engine model sharing, GPU로 직접 weight streaming, direct weight reload
- KV offloading/tiering 및 P/D disaggregation에서 connector/checksum/transfer 개선

**아키텍처 및 제어면 함의**

vLLM 운영 프로파일은 모델·GPU 종류뿐 아니라 KV cache 표현, draft/verification 경로, offload tier, prefill/decode 연결 방식, weight-loading mode까지 포함해야 합니다. Kubernetes에서는 이 설정을 Pod별 임의 flag로 흩뜨리기보다 image digest, driver/CUDA/PyTorch, model revision, quantization, KV policy를 묶은 immutable serving profile로 관리하는 편이 안전합니다.

KV offload와 prefill/decode disaggregation은 GPU memory pressure를 완화하거나 자원을 phase별로 분리할 수 있지만, host memory·NIC·storage bandwidth와 transfer tail latency가 새로운 병목이 됩니다. Sleep/wake 및 weight reload는 GPU capacity sharing에 유용할 수 있으나, preemption 시 KV state 정확성과 connector lifecycle을 검증해야 합니다.

**성능 근거의 해석**

릴리스 노트는 특정 NVIDIA 구성에서 GLM-5.3-Flash의 E2E throughput 11.8~12.0% 향상, Humming WNA16 linear의 1.1~3.4배 E2E throughput 등을 보고합니다. 이는 프로젝트가 특정 모델·GPU·kernel 조합에서 제시한 측정값이며 일반적인 workload 보장이나 독립 재현 결과가 아닙니다.

**성숙도:** 공식 stable release. Backend·model·quantization별 지원 범위가 다르므로 릴리스 tag만으로 production compatibility를 가정하지 말아야 합니다.

**운영 검증:** model load/warmup, KV hit/offload bytes, TTFT/TPOT, p95/p99, GPU·host memory, NCCL/NIXL transfer, preemption 이후 응답 정확성, sleep/wake 반복, rolling restart를 함께 측정합니다.

**읽을 이유:** 추론 플랫폼의 병목이 GPU kernel만이 아니라 KV lifecycle, weight loading, interconnect, control-plane lifecycle로 확장되고 있음을 보여주는 실질적인 serving 릴리스입니다.

## 2. MLflow CVE-2026-161336 — GenAI Judge 경로의 SSRF 위험

- 공개일: 2026-12-29
- 1차 출처: [GitHub Security Advisory GHSA-hwcm-xw6r-m9gr](https://github.com/advisories/GHSA-hwcm-xw6r-m9gr) · [MLflow 3.18.1 release](https://github.com/mlflow/mlflow/releases/tag/v3.18.1) · [NVD CVE-2026-161336](https://nvd.nist.gov/vuln/detail/CVE-2026-161336)

GitHub Advisory Database는 MLflow 3.18.1 이전 버전의 GenAI Judge/scorer inference parameters에서 api_base 또는 base_url 검증이 충분하지 않아 SSRF가 발생할 수 있다고 설명합니다. 공격자가 scorer를 등록·호출하거나 GenAI evaluation을 실행할 수 있는 조건에서 MLflow 서버가 내부 주소로 요청을 보내고, 오류 응답에 포함된 내용을 노출할 수 있다는 내용입니다.

Advisory는 Moderate, CVSS 4.0 6.9로 표시되지만 GitHub advisory 자체는 Unreviewed이며 affected/patched package metadata도 명확하지 않습니다. 따라서 확정적인 전체 버전 영향표로 해석하면 안 됩니다. Advisory가 명시한 경계는 “before 3.18.1”이며 3.18.1 릴리스가 관련 수정 참조로 연결돼 있습니다.

**아키텍처 및 제어면 함의**

MLflow Tracking/Evaluation server는 단순 metadata store가 아닙니다. Judge와 scorer 실행 경로가 외부 endpoint에 접근할 수 있다면 evaluation workload는 내부 네트워크와 cloud metadata endpoint에 닿을 수 있는 egress client가 될 수 있습니다.

권장 방어:
- MLflow를 3.18.1 이상으로 유지하고 실제 배포 이미지·패키지 버전 확인
- scorer 입력에서 endpoint override 허용 여부를 명시적으로 제한
- evaluation worker outbound traffic을 allowlist 기반으로 제한
- loopback, RFC1918, link-local, metadata IP 및 redirect 이후 목적지 검증
- scorer 등록·수정·실행 권한 분리 및 audit log 보존
- evaluation을 별도 namespace/worker pool로 격리

**운영 trade-off:** 강한 egress 제한은 외부 Judge provider 호출을 차단할 수 있으므로 필요한 provider endpoint만 명시적으로 허용해야 합니다. NetworkPolicy만으로 DNS rebinding 또는 redirect 목적지까지 완전히 통제한다고 가정하지 말고 egress proxy/DNS policy와 함께 검토해야 합니다.

**성숙도/근거:** 공개 보안 권고와 CVE가 등록됐습니다. 다만 advisory가 Unreviewed이고 package version metadata가 불완전하므로 실제 영향은 배포된 MLflow 버전, scorer 구성, network reachability를 기준으로 확인해야 합니다.

**읽을 이유:** MLOps evaluation을 신뢰할 수 있는 내부 작업으로 간주하지 말고, 외부 endpoint를 호출하는 실행 workload로 위협 모델링해야 합니다.

## 3. 국내 GPU·NPU 통합 운영 및 분산 추론 실증 — xPU orchestration의 운영 과제

- 보도일: 2026-12-30
- 관련 발표: 2026-12-15 데이터센터 사업 성과공유회 및 2026-12-17 분산 추론 시험으로 보도
- 공개 자료: [전자신문 보도](https://www.etnews.com/20261230000420) · [매일경제 보도](https://www.mk.co.kr/news/it/12245855)

보도에 따르면 아이에이클라우드는 포항테크노파크 AI 데이터센터 테스트베드에서 GPU와 리벨리온·퓨리오사AI NPU를 자체 xPU orchestration software로 함께 운영했습니다. 서비스 특성에 따라 연산을 배분하고, 요청 batching으로 처리량을 높이며, NPU 장애 시 GPU로 요청을 전환하는 구조를 시연했다고 밝혔습니다.

또한 A.X K2 모델과 REBEL-100 NPU를 사용해 질문 분석과 답변 생성을 서로 다른 NPU 서버에 나누는 분산 추론 시험을 진행했다고 보도됐습니다.

**아키텍처 및 제어면 함의**

GPU와 NPU를 같은 숫자 자원처럼 취급하는 Kubernetes device plugin만으로는 충분하지 않습니다. 실제 플랫폼에는 다음 계약이 필요합니다.
- Accelerator capability 및 runtime/driver compatibility registry
- Model·operator별 backend eligibility와 출력 적합성 검증
- Request-level routing과 batch formation
- Power/latency 목표를 반영하는 placement 및 routing policy
- Accelerator health, failure isolation, fallback routing
- 전력·온도·memory·tokens/Joule observability

**근거의 한계:** 확인한 자료는 언론 보도와 회사 설명에 기반합니다. 비교 대상, workload 구성, 장비 수, 전력 측정 경계, tokens/Joule 수치, p95/p99 latency, NPU 장애 전환 시간 등 독립적으로 검증할 benchmark 자료는 공개 출처에서 확인하지 못했습니다. 기술 방향의 국내 생태계 신호로는 의미가 있지만 성능 우위의 증거로 사용해서는 안 됩니다.

**읽을 이유:** GPU-only platform engineering에서 accelerator-neutral platform engineering으로 확장할 때 필요한 capability discovery, runtime compatibility, fallback, power-aware scheduling의 실제 요구를 보여줍니다.

## 이번 주 상태 점검

- **vLLM:** v0.36.0 stable, 2026-12-25. 이번 기간의 핵심 serving release.
- **SGLang:** v1.0.1 이후 이번 기간 새 stable tag는 확인하지 못했습니다. 12월 말 main branch 활동은 정식 release와 구분합니다.
- **MLflow:** 3.19.0은 직전 브리핑에서 다뤘습니다. 이번 주 신규 신호는 CVE-2026-161336이며 새 3.19.0 release가 아닙니다.
- **Kubernetes/Kueue:** 12월 26일~1월 1일 사이 새로운 stable release를 확인하지 못했습니다.
- **MLX:** 0.33.0 이후 새 stable tag를 확인하지 못했습니다.
- **국내 생태계:** GPU·NPU 통합 운영 및 NPU 간 분산 추론 보도가 있었지만 공개 benchmark의 재현성은 아직 판단하기 어렵습니다.

## 우선순위

### Read now
1. [vLLM 0.36.0](https://github.com/vllm-project/vllm/releases/tag/v0.36.0) — KV cache, speculative decoding, weight lifecycle
2. [MLflow CVE-2026-161336](https://github.com/advisories/GHSA-hwcm-xw6r-m9gr) — Judge/scorer egress threat model
3. [국내 xPU 실증 보도](https://www.etnews.com/20261230000420) — heterogeneous accelerator operations; 성능 주장은 vendor-reported로 취급

### Test / prototype

| 실험 | 성공 지표 | 실패 기준 |
|---|---|---|
| vLLM 0.36 canary | 동일 workload에서 TTFT/TPOT SLO 유지, KV/offload 정확성, 안정적인 restart | 응답 mismatch, OOM, p99 악화, sleep/wake 후 state 손상 |
| KV tiering/P-D test | GPU memory 절감과 end-to-end throughput 개선, transfer p99 예산 준수 | NIC/host memory 병목, tail latency 급증, cache corruption |
| MLflow egress hardening | 내부·link-local·metadata endpoint 접근 차단, 허용 provider 호출 정상 | redirect/DNS 우회, evaluation worker의 과도한 egress |
| xPU capability prototype | model/backend eligibility 정확, fallback 성공, joules/token 측정 가능 | output incompatibility, fallback 중단, latency SLO 위반 |

### Watch
- vLLM 0.36.x patch와 KV connector/preemption correctness 이슈
- MLflow CVE의 NVD/공식 프로젝트 후속 설명 및 영향 버전 명확화
- SGLang 및 MLX 후속 stable release
- Kubernetes DRA와 이기종 accelerator capability 표준화
- 국내 NPU 분산 추론의 공개 benchmark 및 SDK/runtime 호환성 자료

## 공개 OSS 적용 검토

### Narwhal — 제안
- vLLM 0.36.0의 CUDA/ROCm/XPU image 및 driver compatibility matrix를 별도 검증 프로파일로 정리
- serving runtime의 KV offload, preemption, sleep/wake lifecycle에 대한 observability test 항목 검토
- MLflow evaluation workload가 있다면 egress isolation과 scorer permission 검증을 security profile 후보로 추가

이는 Narwhal에 이미 구현된 기능이 아니라 호환성·보안 검증 제안입니다.

### KubeMetal — 제안
- vLLM 0.36.0의 CPU/macOS 또는 Apple Silicon 지원을 추정하지 말고 MLX 0.33.0과 별도 backend로 구분
- 로컬 MLX 경로는 기존 고정 버전 유지, 신규 stable release가 확인될 때 별도 benchmark
- MLflow 사용 시 evaluation worker egress와 trace/scorer 권한 분리

### Beluga — 조건부 제안
- GPU/NPU heterogeneous scheduling은 실제 accelerator fleet과 runtime 지원이 확인될 때만 검토
- 현재 Flink/Trino/Kafka 데이터 처리 경로에 NPU orchestration을 추가할 직접 근거는 부족

---

**결론:** 이번 주의 실질적인 변화는 serving runtime의 KV·weight lifecycle 확장과 MLOps evaluation 경로의 보안 경계 재확인입니다. 국내 GPU·NPU 실증은 accelerator-neutral orchestration의 필요성을 보여주지만, capability contract, model compatibility, power/latency telemetry, failure fallback을 먼저 표준화해야 합니다.

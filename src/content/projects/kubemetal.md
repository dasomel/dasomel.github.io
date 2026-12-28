---
title: "KubeMetal"
description: "Apple Silicon에서 Kubernetes Control Plane과 macOS MLX Compute를 결합하는 하이브리드 MLOps 데스크톱 앱"
github: "https://github.com/dasomel/kubemetal"
tags: ["Apple Silicon", "macOS", "Tauri", "Rust", "React", "Kubernetes", "K3s", "Colima", "MLX", "MLOps", "Prefect"]
order: 13
type: "own"
featured: true
problem: "Apple Silicon의 Metal GPU 연산을 Linux VM 내부 Kubernetes Pod로 직접 전달하기 어렵기 때문에 일반적인 '모든 것을 Kubernetes 안에서 실행'하는 MLOps 구조가 로컬 Mac에서는 하드웨어를 제대로 활용하지 못함"
solution: "K3s/Colima는 MLOps control plane으로 사용하고 실제 GPU-bound MLX fine-tuning/serving은 macOS host process에서 실행하는 control/compute separation 모델을 데스크톱 UX로 제공"
---

## 프로젝트 소개

> 기준 버전: KubeMetal v0.3.9 (2026-12-28 릴리스) · 2026-12-28 확인

**KubeMetal**은 Apple Silicon Mac을 하나의 로컬 MLOps workstation으로 사용하는 하이브리드 데스크톱 애플리케이션입니다.

핵심 아이디어는 Kubernetes를 모든 작업의 실행 위치로 보지 않는 것입니다. MLflow, SeaweedFS, Prefect 같은 **control-plane / platform services는 Colima 기반 K3s에서 실행**하고, Apple Silicon GPU/Metal을 사용하는 실제 ML computation은 **macOS host process에서 실행**합니다.

이 구조는 Apple Silicon에서 GPU를 Linux VM에 단순 passthrough하는 방식의 한계를 피하면서도, Kubernetes가 제공하는 선언적 배포·서비스 관리·관측성 패턴을 유지합니다.

## Control / Compute Separation

<Mermaid chart={`flowchart TB
  UI["KubeMetal Desktop<br/>Tauri v2 + React UI<br/>Dashboard · Pipeline · Model Hub · MLX Studio"]
  UI -->|"kubectl / helm / colima"| K8S["Kubernetes Control Plane<br/>K3s on Colima (profile kubemetal)<br/>MLflow · SeaweedFS · Prefect"]
  UI -->|"Tauri IPC"| HOST["macOS Host Compute<br/>MLX / Metal<br/>LoRA fine-tuning · mlx_lm.server · oMLX"]
  HOST -.->|"experiment logs / artifacts"| K8S
  K8S -.->|"mac-gpu-service bridge → loopback runtime"| HOST`} />

Kubernetes가 실험 추적과 artifact storage, 오케스트레이션을 담당하고, 모델 계산량이 큰 작업은 host에서 수행합니다. 기본·검증된 연산 백엔드는 `host-mlx`이고, CuMetal(`host-cumetal`)과 Colima krunkit GPU 컨테이너(`krunkit-container`)는 실험적, 원격 가속기 클러스터(`remote-kubernetes`)는 확장 경로로 정리되어 있습니다.

## 8개 사용자 작업 공간

| Tab | 역할 |
|---|---|
| Dashboard | RAM/CPU, Colima cluster lifecycle, MLOps stack provisioning, port-forward, health panel·support bundle |
| kagent Ops | cluster diagnostics와 AI agent(security / promql / observability / rca) 관리 |
| Pipeline | cluster → provisioning → model → fine-tuning → registration → serving 흐름, Prefect orchestration·lm-eval 평가 |
| Model Hub | Hugging Face 검색 → staged download(resume) → SeaweedFS upload → MLflow registration |
| MLX Studio | 환경·진단 / 추론 런타임(oMLX) / 학습(LoRA, adapter staging) / 서빙·채팅 |
| Data | ingestion DAG, chunking, LanceDB RAG(dense·BM25·hybrid·exact·auto), SeaweedFS backup, DVC |
| Access Console | MLflow / SeaweedFS 등 provisioned service 접근 |
| Air-Gap Management | image/chart/binary offline bundle 다운로드·설치·version verification |

## 외부 Kubernetes 통합

KubeMetal은 기존 Kubernetes cluster를 모두 로컬 stack으로 가져오려 하지 않습니다. 기본 경로는 **agent-only integration(L1)** 입니다.

<Mermaid chart={`flowchart TB
  EXT["Existing Kubernetes Cluster"] -->|"L1: kagent agent"| OPS["KubeMetal kagent Ops"]
  EXT -->|"L0: read-only ServiceAccount"| LOCALK["local kagent tool server"]
  LOCALK --> OPS
  OPS --> DIAG["diagnostics · security · PromQL · observability · RCA"]
  LOCAL["KubeMetal local k3s"] --> MLOPS["MLflow · SeaweedFS · Prefect"]
  EXT -.->|"observe / diagnose, do not re-provision"| LOCAL`} />

실제 테스트에서는 6-node K3s HA cluster에서 diagnostics/preflight 경로를 확인했고, 앱의 기본 통합 모델을 “기존 cluster를 다시 배포하는 것”이 아니라 “관찰·진단 대상으로 연결하는 것”으로 정리했습니다. 그 cluster에 kagent조차 올릴 수 없는 경우를 위해 읽기 전용 ServiceAccount 하나만 두고 로컬 kagent가 진단하는 **L0 remote read**도 있습니다.

Full-stack external deployment(L2)는 opt-in 경로로 별도 제공합니다. 이 경우 target kubeconfig context, StorageClass, Kyverno policy, Argo CD ownership, host bridge reachability 등을 사전에 검사하고, 검증된 bridge 주소가 없으면 render를 거부합니다.

## 왜 서명된 macOS App이 중요한가

KubeMetal은 Kubernetes API와 local network에 접근하는 desktop application이므로 macOS의 network/code-signing 경계가 실제 기능의 일부입니다.

ad-hoc signing은 빌드마다 identity가 달라져 local network permission이 고정되지 않습니다. GitHub release의 `.dmg`는 ad-hoc 서명(공증 없음)이라 첫 실행은 우클릭 → 열기로 하고, LAN cluster에 접근하려면 안정된 code-signing identity로 직접 빌드해야 합니다.

## Air-Gap과 공급망

KubeMetal은 air-gapped 환경도 데스크톱 UI에서 관리 대상으로 포함합니다.

- container images (registry digest로 잠금)
- Helm charts
- binaries
- 번들 이미지마다 필수 SBOM(SPDX), manifest 없는 번들은 설치 거부
- 설치는 렌더된 KubeMetal 스택만 적용, 이전 형식 번들은 거부 (번들을 만드는 장비에는 `kubectl` 필요)
- asset version verification

릴리스도 `.dmg`와 함께 라이선스 고지, SBOM(CycloneDX·SPDX), 모든 자산의 sha256을 담은 `release-manifest.json`을 내며, 라이선스 정책과 HIGH/CRITICAL 취약점이 릴리스 게이트입니다. 즉 단순한 “로컬 ML launcher”가 아니라 **edge / disconnected MLOps workstation**까지 확장 가능한 제어면을 지향합니다.

## 성능 측정의 의미

실제 측정값은 프로젝트의 하드웨어 특성을 설명하는 reference로 사용됩니다.

2026-07-27~28 Apple M4 Pro / 64GB 환경에서 packaged app을 기준으로 다음과 같은 측정이 문서화되어 있습니다.

- VLM serving: 약 **196–198 tok/s**
- VLM TTFT: **442–767 ms**
- LoRA fine-tuning: **674.5M trainable params**, peak memory **8.7GB**
- 64GB host profile: K8s VM에 12GB/6CPU 수준 할당

이는 특정 모델의 절대 성능을 보장하는 benchmark가 아니라, **host-native compute와 VM control plane을 분리했을 때 얻을 수 있는 로컬 MLOps baseline**입니다. 이후 앱에는 스트리밍 TTFT까지 재는 로컬 추론 benchmark와 GPU matmul benchmark가 들어가 같은 측정을 직접 반복할 수 있습니다.

## 개발 환경

```bash
git clone https://github.com/dasomel/kubemetal.git
cd kubemetal
pnpm install
pnpm tauri dev
```

기본적으로 macOS 14+ Apple Silicon, Homebrew, Colima, kubectl, Node 22+, pnpm, Rust toolchain이 필요하고, MLX 환경에는 Python 3.11 이상이 필요합니다.

## 단계별 개발 상태

최신 릴리스는 **v0.3.9**(2026-12-28, `KubeMetal-v0.3.9-aarch64.dmg`, Apple Silicon)입니다. v0.1.0(2026-07-30) → v0.2.0(2026-08-09) → v0.3.0(2026-11-27) 이후 v0.3.x 패치가 이어지고 있습니다.

README 기준 Phase 1~3는 완료 상태입니다.

- Tauri v2 + Colima lifecycle, sysinfo 기반 모니터링
- MLflow / SeaweedFS provisioning과 자동 연동
- Model Hub, Host MLX LoRA fine-tuning, model serving, pipeline visualization, unified access console
- packaged `.app` / `.dmg`, memory pressure / battery / sleep / thermal guardrails

v0.3.x에서 더해진 주요 범위:

- 전용 Colima profile(`kubemetal`)과 K3s API 포트 고정
- oMLX 우선 로컬 추론 런타임, K3s → host 프라이빗 브리지, KV cache 점검
- 학습 산출물 staging → manifest 검증 → promotion, checkpoint resume, serving rollback
- 학습·서빙·모델 로드 전 자원 admission gate
- health panel, support bundle, 남은 MLX 프로세스 정리
- 클러스터 파드 non-root·read-only rootfs·default-deny NetworkPolicy

연산 백엔드 연구(CuMetal, krunkit GPU 컨테이너의 K3s 스케줄링, policy-aware routing)는 진행 중이며, Kubernetes DRA/Kueue 연동은 실제로 스케줄 가능한 가속기 리소스가 입증된 뒤로 미뤄 두었습니다.

v0.3.9에서는 다음이 릴리스됐습니다.

- mlx-lm 어댑터 서빙에서 기본 모델이 대신 응답하던 문제 수정, 앱에서의 평가는 서빙 중인 모델·어댑터 그대로 수행하거나 실패
- 최근 20회 서빙 이력과 되돌리기, 알림만 하는 서빙 응답 감시, 원인을 붙인 여섯 상태 health
- 식별자에 조사가 붙은 질의, 분해된 한글·전각 문자 등 한국어 RAG 검색(lexical·hybrid) 보강
- air-gap 설치는 렌더된 스택만 적용하고 이전 형식의 번들은 거부

이전 버전에서 업데이트한다면 air-gap 번들 재생성, 어댑터 재확인, 평가 재실행, Prefect 러너 재시작이 필요합니다. 절차는 [운영 가이드](/oss/kubemetal/operations)를 참고하세요.

**v0.3.9의 알려진 문제** (수정은 main에 있고 미릴리스)

- 폴더의 DVC 백업이 실제로는 올라가지 않아도 성공으로 표시됩니다([#386](https://github.com/dasomel/kubemetal/issues/386)). 원본을 지우기 전에 데이터 폴더를 직접 복사해 두세요([MLOps 문서](/oss/kubemetal/mlops)).
- 포트포워딩을 켜 둔 채 배포 대상을 바꾸면 kagent UI, 모델·데이터 업로드, MLflow 기록이 이전 클러스터로 갈 수 있습니다([#387](https://github.com/dasomel/kubemetal/issues/387), [#392](https://github.com/dasomel/kubemetal/issues/392)). 대상을 바꾸기 전에 포워딩을 정지하세요([연동 문서](/oss/kubemetal/integration)).

## 상세 기술 문서

| 주제 | 문서 | 내용 |
|---|---|---|
| Overview | [KubeMetal 개요](/oss/kubemetal/overview) | 제품 목적과 control/compute separation |
| Architecture | [아키텍처](/oss/kubemetal/architecture) | Tauri ↔ K3s ↔ host MLX 경계, 포트, 브리지 |
| MLOps | [MLOps 가이드](/oss/kubemetal/mlops) | model lifecycle, fine-tuning, serving, RAG |
| Getting Started | [앱 설치 및 설정](/oss/kubemetal/getting-started) | 설치와 첫 실행 |
| Operations | [운영 가이드](/oss/kubemetal/operations) | guardrails, 진단, 품질 게이트 |
| Usage | [사용 가이드](/oss/kubemetal/usage) | 데스크톱 작업 흐름 |
| Integration | [외부 클러스터 연계](/oss/kubemetal/integration) | L0/L1/L2 통합 모델 |

## 프로젝트 관계

<Mermaid chart={`flowchart TB
  READY["Kube-Ready-Box / Kubernetes experience"] --> NARWHAL["Narwhal · cloud-native IDP"]
  MAC["Apple Silicon Mac"] --> KUBE["KubeMetal"]
  KUBE --> CTRL["Kubernetes control plane"]
  KUBE --> MLX["native MLX compute"]
  CTRL --> EDGE["local / edge MLOps"]
  MLX --> EDGE
  KUBE -.->|"L1·L2 실측 검증 · GitOps export"| NARWHAL`} />

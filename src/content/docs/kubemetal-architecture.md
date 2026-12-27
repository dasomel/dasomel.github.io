---
title: 시스템 아키텍처
description: Tauri v2 Rust 백엔드가 Colima K3s 제어면과 macOS 호스트 MLX 연산을 어떻게 나눠 다루는지 — 실행 영역, 포트, 브리지, 상태 디렉터리, 보안 경계.
project: KubeMetal
path: kubemetal/architecture
order: 1801
lastModified: 2026-12-28
---

# 시스템 아키텍처

> 기준 버전: KubeMetal v0.3.9 (2026-12-28 릴리스) · 2026-12-28 확인

KubeMetal의 아키텍처는 데스크톱 UI, macOS 호스트 연산, Colima 위의 K3s 제어면을 하나의 앱으로 묶습니다. 핵심은 **Kubernetes는 플랫폼 서비스와 수명주기를, macOS 호스트는 Apple Silicon 연산을 맡는다**는 역할 분리입니다.

<Mermaid chart={`flowchart TB
  UI["KubeMetal Desktop UI<br/>React 19 · Tailwind CSS 4 · Vite"]
  UI -->|"Tauri v2 IPC"| RS["Rust 백엔드<br/>colima · kubectl · helm CLI 구동<br/>sysinfo · 가드레일 · 포트 관리"]
  RS -->|"colima --profile kubemetal"| VM["Colima VM (vz + virtiofs)<br/>K3s · 컨텍스트 colima-kubemetal"]
  VM --> STACK["MLflow · SeaweedFS · Prefect<br/>mac-gpu-service (ExternalName)"]
  RS -->|"호스트 프로세스 스폰"| HOST["macOS 호스트 연산<br/>~/.kubemetal/venv<br/>mlx-lm · mlx-vlm · oMLX"]
  HOST -.->|"실험 로그 · 아티팩트"| STACK
  STACK -.->|"브리지 → 127.0.0.1 런타임"| HOST`} />

## 실행 영역

| 영역 | 무엇이 도는가 | 비고 |
|---|---|---|
| 데스크톱 UI | React 19 + TypeScript, Tailwind CSS 4 | 8개 탭, 한국어/영어 UI |
| Rust 백엔드 | Tauri v2 명령(IPC) | `colima`, `kubectl`, `helm`을 외부 명령으로 실행하고 결과를 실측으로 확인 |
| K3s 제어면 | MLflow, SeaweedFS(S3 + Filer), Prefect 서버, `mac-gpu-service` | 매니페스트 목록의 단일 출처는 `scripts/k8s/kustomization.yaml` |
| macOS 호스트 | MLX 학습(`mlx_lm`, `mlx_vlm.train`), 서빙(`mlx_lm.server`, oMLX), Prefect 플로우 러너, RAG 인덱싱 | 모든 GPU 작업은 VM 밖에서 실행 |

v0.3.9에서 호스트 실행 경로에 다음 규칙이 더해졌습니다.

- mlx-lm으로 어댑터를 서빙할 때는 `scripts/mlx/serve_mlx_lm.py`를 거치며, 어댑터 적용을 확인할 수 없으면 서빙을 거부합니다.
- 평가는 앱이 시작한 mlx-lm 서버의 모델·어댑터·PID를 넘기고, 러너가 평가 전후로 같은 서버인지 확인합니다. 확인할 수 없으면 실패하고 MLflow에 기록하지 않습니다. oMLX, mlx-vlm, 앱 밖에서 띄운 서버는 이 방식으로 평가할 수 없습니다.
- 파인튜닝 실행은 프로세스 그룹이 모두 사라져야 종료로 판정합니다.

클러스터 VM 크기는 감지된 호스트 RAM으로 정합니다. 앱 권장값은 64GB 이상 → 12GB/6CPU, 32GB 이상 → 8GB/4CPU, 그 미만 → 4GB/2CPU이고, 백엔드는 호스트 RAM 구간별 상한(4/8/12GB)과 호스트 코어 수로 다시 제한합니다.

## 전용 Colima 프로필

관리 대상 VM은 `kubemetal` 프로필에서 돌고, VM·Kubernetes 컨텍스트는 `colima-kubemetal`입니다. 프로필 정의의 단일 출처는 `scripts/colima-profile.txt`이고 Rust, Makefile, 스크립트가 모두 이 파일을 읽습니다. `KUBEMETAL_COLIMA_PROFILE`로 바꿀 수 있지만 `default`, `colima`, `colima-`로 시작하는 이름은 명시적으로 거부합니다.

- 새 VM은 K3s API 포트를 **36443**으로 고정합니다(`scripts/colima-k3s-port.txt`). 저장된 포트가 바뀌어 크래시 루프에 빠진 클러스터는 `make cluster-repair`로 복구합니다.
- 기존 `default` VM은 마이그레이션하지도, 관리하지도 않습니다. 두 VM이 함께 돌면 RAM 할당이 합산된다는 점에 유의합니다.
- 컨텍스트가 `colima`로 저장된 예전 배포 대상은 이제 **다른 외부 클러스터**로 취급되어 L1 에이전트 온리 규칙을 따릅니다.

## 포트 맵

호스트 포트는 `services/ports.rs`가 단일 출처로 관리하며, 선호 포트가 점유돼 있으면 범위 안의 빈 포트로 자동으로 옮깁니다.

| 대상 | 선호 포트 | 범위 | 종류 |
|---|---|---|---|
| MLflow | 5001 | 5001–5010 | port-forward (`svc/mlflow` 5000) |
| SeaweedFS S3 API | 8333 | 8333–8343 | port-forward |
| SeaweedFS Filer UI | 8888 | 8888–8898 | port-forward |
| Prefect | 4200 | 4200–4210 | port-forward |
| kagent UI | 8090 | 8090–8099 | port-forward (`kagent` ns) |
| 모델 서빙 (`mlx_lm.server`) | 8080 | 8080–8099 | 호스트 프로세스 |
| oMLX 런타임 | 8000 (기본) | — | 호스트 프로세스, 항상 `127.0.0.1` |

## 파드 → 호스트 경로 (브리지)

K3s 안의 워크로드가 호스트 모델을 부를 때는 `mac-gpu-service`(ExternalName → `host.lima.internal`)를 거칩니다. v0.3.0부터는 앱이 띄우는 TCP 릴레이가 루프백(colima) 또는 배포 대상에서 검증된 브리지 주소의 브리지 포트를 `127.0.0.1:<런타임 포트>`로 이어 줍니다. 그래서 추론 런타임은 루프백에만 바인딩된 채로 남습니다.

<Mermaid chart={`flowchart LR
  POD["K3s 워크로드"] --> SVC["mac-gpu-service<br/>ExternalName"]
  SVC --> RELAY["KubeMetal TCP 릴레이<br/>루프백·검증된 주소:브리지 포트"]
  RELAY --> RT["127.0.0.1:런타임 포트<br/>oMLX / mlx_lm.server"]`} />

- 릴레이는 바이트 단위로 투명해서 HTTP/SSE 스트리밍을 그대로 통과시킵니다.
- `0.0.0.0`이나 공인 주소로의 바인딩은 거부합니다. 외부 클러스터에서는 사전점검으로 도달이 검증된 주소만 씁니다.

## 상태 디렉터리

호스트 쪽 상태는 `~/.kubemetal/` 아래에 모입니다.

| 경로 | 용도 |
|---|---|
| `~/.kubemetal/venv` | MLX Python 가상환경 (Python 3.11 이상으로 생성) |
| `~/.kubemetal/models` | 승격이 끝난 로컬 모델 (oMLX 모델 디렉터리 기본값이기도 함) |
| `~/.kubemetal/model-downloads/` | 시도별 다운로드 스테이징 |
| `~/.kubemetal/adapter-staging/<attempt_id>/out/` | 파인튜닝 출력 스테이징 |
| `~/.kubemetal/adapters/<name>` | 검증 후 승격된 어댑터 |
| `~/.kubemetal/datasets` | 학습 데이터셋 (샘플은 `datasets/smoke`) |
| `~/.kubemetal/serving-config-history.json` | 서빙 시작 이력 (최대 20건, 되돌리기에 사용) |

## 보안 경계

- **클러스터 파드**: MLflow, SeaweedFS, Prefect는 non-root, 읽기 전용 루트 파일시스템, 모든 capability 제거로 실행되고, 기본 거부 NetworkPolicy가 적용됩니다(ADR-0003, OpenForge `standard` 프로필을 K3s 노드 범위로 적용). 예외는 Prefect의 `volume-permissions` init 컨테이너 하나로, 기존 PVC 소유권을 옮기기 위해 root(`CHOWN`·`FOWNER`·`DAC_OVERRIDE`)로 실행됩니다.
- **호스트 프로세스**: MLX 학습·추론은 파드가 아니므로 Kubernetes RBAC/PSA 대상이 아닙니다. Rust 백엔드의 외부 명령 경로 해석과 실행 제한이 이 경계를 담당합니다.
- **추론 런타임**: oMLX는 항상 `127.0.0.1`로 띄우고, 앱이 이번 세션에 직접 시작해 PID를 소유한 프로세스만 정지합니다. API 키는 UI 메모리에만 두고 프로세스 인자나 로그에 남기지 않습니다.
- **클러스터 변경 확인**: 프로비저닝, 클러스터 정지, kagent 설치 전에는 대상 컨텍스트·네임스페이스·위험도를 보여 주고 명시적 확인을 받으며, 진행 중인 클러스터 변경이 있으면 두 번째 요청은 거부합니다.

## 설계 기록

설계 결정은 저장소의 결정 레지스트리(D1…)와 ADR로 관리됩니다. ADR은 Tauri 데스크톱 아키텍처(0001), OpenForge 감사 예외(0002), K8s 보안 기준선(0003), Rust 의존성 공급망 정책(0004)이 있습니다.

관련 문서: [개요](/oss/kubemetal/overview) · [MLOps 파이프라인](/oss/kubemetal/mlops) · [외부 클러스터 연동](/oss/kubemetal/integration)

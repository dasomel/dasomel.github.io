---
title: "외부 클러스터 연동"
description: "기존 Kubernetes 클러스터에 KubeMetal을 붙이는 세 단계 — 원격 읽기(L0), 기본 에이전트 온리(L1), 옵트인 풀스택 배포(L2)와 GitOps 경로, 코드 서명, 폐쇄망 지원"
project: "KubeMetal"
path: kubemetal/integration
order: 1806
lastModified: 2026-12-11
---

# 외부 클러스터 연동

> 기준 버전: KubeMetal v0.3.8 (2026-12-07 릴리스) · 2026-12-11 확인

## 통합 수준 — 기본은 에이전트 온리

스택의 집은 앱 자신의 K3s(전용 Colima 프로필 `kubemetal`, 컨텍스트 `colima-kubemetal`)입니다. 이미 운영 중인 외부 클러스터는 기본적으로 **관찰·진단·운영 대상**으로만 연결하며, 클러스터 안의 어떤 것도 Mac의 로컬 스택에 의존해서는 안 됩니다.

| 수준 | 범위 | 외부 클러스터에 남는 것 |
|------|------|----------------------|
| **L0 — 원격 읽기** | 진단만 (로컬 kagent가 수행) | 읽기 전용 ServiceAccount 하나. 워크로드 0개 |
| **L1 — 에이전트 온리 (기본)** | 관찰·진단·운영 | kagent CRD + 에이전트. 브리지 없음 |
| **L2 — 풀스택 (옵트인)** | MLOps 스택까지 외부 클러스터에 배치 | 전용 `kubemetal` 네임스페이스 + 호스트 브리지 |

L1이 기본인 이유는 실측입니다. L2의 편입 비용(터미널 경로 확인, 미러 레지스트리, ArgoCD 경계 조정)이 클러스터 수에 비례해 반복된다는 것이 확인됐습니다. L0는 L1조차 들어가지 않는 클러스터(노드가 kagent 이미지를 받지 못하거나 여유 CPU가 부족한 경우)를 위해 나중에 추가된 하위 단계입니다.

새로 고른 외부 대상은 네임스페이스 `kubemetal`을 씁니다. 컨텍스트가 `colima`로 저장된 예전 대상은 이제 관리 VM이 아닌 별개의 외부 클러스터로 취급되어 L1 규칙을 따르며, 저장된 네임스페이스는 그대로 유지됩니다.

## L0 — 원격 읽기

외부 클러스터에는 `view` 권한(Secret 제외)과 클러스터 범위 읽기 권한을 가진 ServiceAccount 하나만 만들고, 도구 서버와 kagent `RemoteMCPServer`·`Agent`는 로컬 K3s에 둡니다.

```bash
make remote-reader-up REMOTE_CONTEXT=<외부-컨텍스트>
make remote-reader-down REMOTE_CONTEXT=<외부-컨텍스트>   # 양쪽 클러스터에서 제거
```

- 만든 kubeconfig는 디스크에 남기지 않습니다.
- SSH 터널처럼 kubeconfig의 API 주소가 루프백인 클러스터는 파드용 주소를 브리지 이름으로 바꾸고, 인증서 SAN에 있는 이름을 `tls-server-name`으로 지정해 TLS 검증을 유지합니다. 쓸 이름을 찾지 못하면 검증을 포기하지 않고 멈춥니다.
- 원격 대상은 한 번에 하나입니다. 다른 컨텍스트로 다시 실행하면 이전 연결을 대체합니다.

## L1 — 에이전트 온리 (기본 경로)

앱의 **kagent 운영** 탭에서 설치하거나 CLI로 설치합니다. 차트 버전의 단일 출처는 `scripts/helm/kagent-version.txt`(현재 0.9.12)이며, CRD 차트를 먼저 설치합니다.

```bash
make kagent-up CONTEXT=<kubeconfig-컨텍스트>   # kagent-crds → kagent (kagent ns)
```

설치·정지 같은 클러스터 변경 전에는 대상 컨텍스트·네임스페이스·위험도를 보여 주고 확인을 받습니다. 설치와 모델 연결 결과는 Helm 출력 전체가 아니라 릴리스 상태와 리비전 한 줄로 표시됩니다.

kagent 운영 탭은 네 개의 서브탭으로 나뉩니다.

| 서브탭 | 내용 |
|---|---|
| 진단 (kubectl 실측) | 컨텍스트별 진단 조회. 외부 클러스터는 그 클러스터의 네임스페이스에서 파드를 찾습니다 |
| 특화 모델 아키텍처 | kagent 모델 연결 상태와, kagent를 쓰는 4개 역할의 설계 참조(가동 상태가 아니라 근거 문서) |
| 에이전트 관리 | security / promql / observability / rca 에이전트 켜고 끄기 |
| MLOps E2E 루프 | 합성 데이터 → 파인튜닝 → 평가 → 진단 → 패치 절차 설명 (`make test-e2e`와 대응) |

`rca-agent`는 인용한 클러스터 증거로만 근본 원인 가설을 내고, 근거가 없으면 "insufficient evidence"로 답하도록 만들어져 있습니다. kagent UI는 `make forward`로 8090에 열립니다.

이 경로는 실제 운영 중인 6노드 K3s HA 클러스터(Narwhal)에서 검증됐습니다 — 서명된 패키징 앱에서 사전점검부터 kagent 진단 조회까지 in-app 실측(2026-07-30).

## L2 — 기존 클러스터에 풀스택 배포 (옵트인)

Colima를 새로 띄우지 않고 이미 있는 Kubernetes 클러스터에 MLOps 스택을 올리는 고급 경로입니다. **클러스터는 상수가 아니라 설정입니다** — 렌더 스크립트가 네임스페이스·브리지·StorageClass·이미지 레지스트리의 모든 대상별 치환을 소유하며, `scripts/k8s/kustomization.yaml`이 유일한 매니페스트 목록입니다(MLflow, SeaweedFS, S3 자격증명 Secret, 브리지, Prefect, NetworkPolicy).

<Mermaid chart={`flowchart TB
  PF["1. make preflight<br/>도달성 / StorageClass / ArgoCD / Kyverno / 브리지 후보"]
  RD["2. make render<br/>적용 없이 결과만 확인"]
  GATE{"BRIDGE_HOST<br/>검증됐나?"}
  REJ["렌더 거부<br/>(colima 전용 주소 유출 방지)"]
  ARGO{"대상 ns를<br/>ArgoCD가 소유?"}
  PV["3a. make provision<br/>직접 apply"]
  GO["3b. make export-gitops<br/>파일만 내려놓음"]

  PF --> RD --> GATE
  GATE -->|"아니오"| REJ
  GATE -->|"예"| ARGO
  ARGO -->|"아니오"| PV
  ARGO -->|"예"| GO

  style PF fill:#eff6ff,stroke:#2563eb,color:#111
  style RD fill:#eff6ff,stroke:#2563eb,color:#111
  style GATE fill:#fffbeb,stroke:#d97706,color:#111
  style REJ fill:#fef2f2,stroke:#dc2626,color:#111
  style ARGO fill:#fffbeb,stroke:#d97706,color:#111
  style PV fill:#f0fdf4,stroke:#059669,stroke-width:2px,color:#111
  style GO fill:#f0fdf4,stroke:#059669,stroke-width:2px,color:#111
`} />

### 1. 사전점검

도달성, 기본 StorageClass, 대상 네임스페이스를 소유한 ArgoCD Application, Kyverno Enforce 정책, 호스트 브리지 후보를 실측으로 확인합니다.

```bash
make preflight CONTEXT=<컨텍스트> NAMESPACE=kubemetal
```

### 2. 렌더링 확인

적용하지 않고 결과만 봅니다.

```bash
make render CONTEXT=<컨텍스트> BRIDGE_HOST=<호스트IP> STORAGE_CLASS=<SC>
```

`BRIDGE_HOST`는 **1단계에서 확인한 후보 중 실제로 도달이 검증된 주소**여야 합니다. 생략하면 렌더가 거부됩니다 — 지정하지 않으면 colima 전용 주소가 그대로 실려 나가 파드가 조용히 죽기 때문입니다. 검증되지 않은 브리지 주소는 추측을 배포하는 대신 렌더를 거부하는 쪽을 택합니다.

### 3. 적용

```bash
make provision CONTEXT=<컨텍스트> BRIDGE_HOST=<호스트IP> STORAGE_CLASS=<SC>
```

이 풀스택 경로는 같은 6노드 클러스터에서 Kyverno Enforce 정책, 사설 미러 레지스트리(Docker Hub pull 제한 우회), ArgoCD GitOps(selfHeal 경계) 환경을 통과해 실측 검증됐습니다(2026-07-26, 터미널 경로). 앱에서는 배포 대상을 L2로 명시적으로 전환해야 풀스택 컨트롤이 나타나며, L1로 저장된 대상에서는 프로비저닝 버튼이 잠깁니다.

## 사내 레지스트리 / 미러

폐쇄망이거나 Docker Hub 익명 pull 제한에 걸리는 클러스터라면 `IMAGE_REGISTRY`를 붙여 Docker Hub 이미지를 재지정합니다.

```bash
make provision CONTEXT=<컨텍스트> BRIDGE_HOST=<호스트IP> IMAGE_REGISTRY=<호스트[/프로젝트]>
```

## ArgoCD가 대상 네임스페이스를 소유한 경우

직접 apply는 selfHeal이 되돌립니다. 이때는 GitOps 경로를 씁니다 — KubeMetal은 **파일만 내려놓고 Git push는 하지 않습니다.**

```bash
make export-gitops NARWHAL_DIR=/path/to/narwhal CONTEXT=<컨텍스트> BRIDGE_HOST=<호스트IP>
```

검증된 `BRIDGE_HOST` 없이는 내보내지 않습니다. 푸시와 동기화는 GitOps 저장소의 소유자가 판단할 일로 남깁니다.

## 코드 서명이 필요한 이유

패키징 앱에서 LAN 클러스터에 접근하려면 **안정된 코드 서명이 필요합니다.** ad-hoc 서명은 빌드마다 식별자가 바뀌기 때문에 macOS 로컬 네트워크 권한이 고정되지 않고, LAN kubectl이 `no route to host`로 막힙니다. GitHub 릴리스의 `.dmg`도 ad-hoc 서명(공증 없음)이므로 LAN 클러스터를 다룬다면 직접 서명해 빌드합니다.

- 키체인에 유효한 codesigning 아이덴티티가 있으면 `make app`이 자동으로 그것으로 서명합니다. 이 Mac 한정으로는 자가서명 인증서로 충분합니다(실측 2026-07-29).
- 타인 배포용은 Developer ID를 씁니다.

```bash
make app SIGNING_IDENTITY="Developer ID Application: …"
```

## 폐쇄망(Air-Gap) 지원

**Air-Gap 관리** 탭에서 오프라인 번들(이미지·차트·바이너리)을 미리 내려받아 폐쇄망에 반입하고, 오프라인 설치와 자산 버전 확인을 수행합니다.

- 번들 이미지는 레지스트리 digest로 잠그고, 번들에 든 모든 이미지에 SBOM(SPDX)이 있어야 합니다. 그래서 번들 생성에는 syft가 필요합니다.
- 매니페스트가 없는 번들은 설치를 거부합니다.

```bash
make airgap-sbom          # 받아 둔 번들 이미지의 SPDX·digest·라이선스 증거 생성 (pull 없음)
make verify-airgap-sbom   # SBOM sha256·digest 잠금 검증 (오프라인)
make verify-airgap        # 오프라인 기동 프로브
```

## 트러블슈팅

```bash
kubectl --context <컨텍스트> get pods -n kubemetal
kubectl --context <컨텍스트> get application -A | grep kubemetal   # ArgoCD 소유 여부
```

관련 문서: [아키텍처](/oss/kubemetal/architecture) · [사용법](/oss/kubemetal/usage)

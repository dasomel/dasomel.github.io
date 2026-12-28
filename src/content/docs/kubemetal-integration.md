---
title: "외부 클러스터 연동"
description: "기존 Kubernetes 클러스터에 KubeMetal을 붙이는 세 단계 — 원격 읽기(L0), 기본 에이전트 온리(L1), 옵트인 풀스택 배포(L2)와 GitOps 경로, 코드 서명, 폐쇄망 지원"
project: "KubeMetal"
path: kubemetal/integration
order: 1806
lastModified: 2026-12-28
---

# 외부 클러스터 연동

> 기준 버전: KubeMetal v0.3.9 (2026-12-28 릴리스) · 2026-12-28 확인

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

저장된 외부 배포 대상은 대시보드 헬스 요약에도 반영됩니다. L1 대상에서는 kagent가 설치·준비돼 있어야 정상이고 MLOps 스택 파드는 보지 않습니다.

`rca-agent`는 인용한 클러스터 증거로만 근본 원인 가설을 내고, 근거가 없으면 "insufficient evidence"로 답하도록 만들어져 있습니다. kagent UI는 `make forward`로 8090에 열립니다.

> **v0.3.9의 알려진 문제: 배포 대상을 바꾼 뒤에도 작업이 이전 클러스터로 갈 수 있습니다**([#387](https://github.com/dasomel/kubemetal/issues/387), [#392](https://github.com/dasomel/kubemetal/issues/392)). 포트포워딩을 켜 둔 채 배포 대상을 다른 클러스터로 바꿔 저장하면, 포워딩을 다시 시작하기 전까지 kagent UI가 이전 클러스터로 열리고, 모델 등록과 S3 업로드, 학습·평가의 MLflow 기록, 데이터 수집과 DVC 백업도 이전 클러스터로 갈 수 있습니다. 이때 새 대상의 S3 자격 증명이 이전 대상의 주소와 섞일 수 있습니다. **대상을 바꾸기 전에 포트포워딩을 정지하고, 바꾼 뒤 다시 시작하십시오.** 이미 바꿔 쓴 적이 있다면 이전 클러스터의 MLflow와 S3에 남은 기록이 없는지 확인합니다. 수정은 main에 있고 아직 릴리스되지 않았습니다.

### 경량 설치 values

`kagent-up`과 앱 설치는 `scripts/helm/kagent-values.yaml`을 함께 적용합니다. 이 스택에 대상 시스템이 없는 차트 내장 에이전트(kgateway, istio, promql, observability, argo-rollouts, cilium 계열 3종)와 grafana-mcp, querydoc을 끄고, 코어(controller·UI·tools·kmcp·postgres)와 k8s·helm 에이전트는 남깁니다. 위 표의 security / promql / observability / rca 에이전트는 차트 내장본이 아니라 앱이 `Agent` CRD를 직접 적용·삭제하는 방식으로 켜고 끕니다.

values는 `kagent-openai` Secret이 만들어지도록 더미 API 키를 넣습니다. 이 값이 없으면 차트가 Secret을 만들지 않아 에이전트 파드가 Secret을 찾지 못하고 죽습니다. 기본 백엔드인 로컬 MLX 서빙은 키를 검증하지 않습니다.

### kagent 모델 연결

특화 모델 아키텍처 서브탭의 모델 연결 카드는 kagent 기본 ModelConfig를 지금 서빙 중인 MLX 모델로 바꿉니다.

- 같은 Helm 경로(`helm upgrade kagent`)로 OpenAI 호환 공급자를 덮어씁니다. `baseUrl`은 `http://mac-gpu-service.<네임스페이스>.svc.cluster.local:<서빙 포트>/v1`, `model`은 서빙 중인 모델의 전체 경로입니다.
- 서빙·채팅 서브탭의 MLX 서빙이 돌고 있어야 하고, 외부 클러스터 대상은 L2로 저장돼 있어야 합니다(L1 대상에서는 거부).
- 결과는 Helm이 보고한 릴리스 상태·리비전 한 줄만 보여 주며, 도달성은 확인하지 않았다고 명시합니다. 실제 반영 여부는 상태 카드를 다시 조회해 확인합니다. 상태 카드는 ModelConfig의 `baseUrl`·`model`이 현재 서빙과 어긋나면 어느 쪽이 어긋났는지 구분해 알려 줍니다.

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

- 번들은 `~/.kubemetal/airgap`에 모입니다(스크립트는 `AIRGAP_DIR`로 바꿀 수 있음). 내용은 K3s 바이너리(arm64), Kubescape CLI, kagent CRD·본 차트, `scripts/k8s` 매니페스트가 선언한 이미지, 그리고 매니페스트에 없는 이미지 목록(`scripts/airgap/images-helm.txt` — kagent controller·app·UI·tools, kmcp controller, postgres, trivy)입니다.
- v0.3.9부터 매니페스트는 원본 yaml 복사가 아니라 `render.sh`로 렌더한 `manifests/kubemetal-stack.yaml` 한 파일이며, 설치는 이 파일만 적용합니다. 번들을 만드는(인터넷 연결) 장비에 `kubectl`이 필요합니다.
- 이 파일이 없는 이전 형식의 번들은 이미지 로드·Helm 설치 전에 거부되어 아무것도 바뀌지 않습니다. 파일이 `manifest.sha256`에 없거나 심볼릭 링크여도 거부합니다. 이전 번들은 다시 만드세요. 이전 번들로 이미 설치한 클러스터는 [성능 최적화 & 운영](/oss/kubemetal/operations)의 업데이트 안내에 따라 점검합니다.
- 받는 파일은 임시 이름으로 받아 성공했을 때만 최종 이름으로 옮기고, 너무 작은 파일(실패 응답 본문 등)은 보유한 것으로 치지 않습니다. 하나라도 실패하면 목록을 출력하고 실패로 끝납니다.
- 번들 이미지는 레지스트리 digest로 잠그고, 번들에 든 모든 이미지에 SBOM(SPDX)이 있어야 합니다. 그래서 번들 생성에는 syft가 필요합니다.
- 오프라인 설치는 어떤 이미지도 로드하기 전에 `manifest.sha256`으로 번들 전체를 대조하고, `digests.lock`과 SBOM 검증을 통과해야 진행합니다. 해시가 다르면 손상·변조로 보고 중단합니다.
- 매니페스트가 없는 번들은 설치를 거부합니다. 구버전 번들임이 확실할 때만 `AIRGAP_ALLOW_UNVERIFIED=1`로 해시 대조를 건너뛸 수 있고, `digests.lock`·SBOM 검증은 이때도 필수입니다.
- 자산 버전 확인은 kagent, K3s, Kubescape의 GitHub 최신 릴리스와 번들 버전을 비교합니다. 조회에 실패하면 최신이라고 단정하지 않고 실패로 표시합니다.

```bash
make airgap-sbom          # 받아 둔 번들 이미지의 SPDX·digest·라이선스 증거 생성 (pull 없음)
make verify-airgap-sbom   # SBOM sha256·digest 잠금 검증 (오프라인)
make verify-airgap        # 오프라인 기동 프로브
```

## 트러블슈팅

**앱에서 외부 클러스터에 처음 설치할 때 "연결할 수 없음"이 나오면** 네트워크보다 먼저 대상 네임스페이스를 확인합니다([#413](https://github.com/dasomel/kubemetal/issues/413)). v0.3.9 이하의 앱은 확인용 파드를 만들지 못한 경우도 연결 실패로 표시합니다. 네임스페이스가 없거나 Kyverno 같은 정책이 파드 생성을 거부한 경우입니다. 네임스페이스가 없다면 먼저 만들고 다시 탐지합니다. 수정은 main에 있고 아직 릴리스되지 않았습니다.

```bash
kubectl --context <컨텍스트> get namespace kubemetal
kubectl --context <컨텍스트> create namespace kubemetal   # 없을 때만
```

kagent 진단에서 로그인 오류가 나면 안내 문구와 함께 `kubectl`의 원본 오류 문장이 표시됩니다(다른 stderr 출력은 비밀값이 섞일 수 있어 생략). v0.3.8 이하에서는 연결 거부가 만료된 로그인으로 잘못 표시될 수 있었습니다.

```bash
kubectl --context <컨텍스트> get pods -n kubemetal
kubectl --context <컨텍스트> get application -A | grep kubemetal   # ArgoCD 소유 여부
```

관련 문서: [아키텍처](/oss/kubemetal/architecture) · [사용법](/oss/kubemetal/usage) · [Make 타깃·스크립트 레퍼런스](/oss/kubemetal/cli-reference)

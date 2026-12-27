---
title: 호환성 행렬 & 업그레이드
description: Kubernetes·주요 컴포넌트 pin과 선언된 호환 범위, 행렬을 지키는 검사 스크립트, 지원·EOL 정책, 업그레이드 웨이브와 cert-manager 파일럿, 폐쇄망 업그레이드 번들.
project: Narwhal
path: narwhal/upgrade-compatibility
order: 1112
lastModified: 2026-12-28
---

# 호환성 행렬 & 업그레이드

> 기준 버전: narwhal v1.6.0 (2026-12-21 릴리스) · 2026-12-28 확인

기준 문서는 저장소의 [`compatibility-matrix.md`](https://github.com/dasomel/narwhal/blob/v1.6.0/docs/common/compatibility-matrix.md)·[`.json`](https://github.com/dasomel/narwhal/blob/v1.6.0/docs/common/compatibility-matrix.json)과 [`upgrade-orchestration.md`](https://github.com/dasomel/narwhal/blob/v1.6.0/docs/common/upgrade-orchestration.md)·[`upgrade-waves.json`](https://github.com/dasomel/narwhal/blob/v1.6.0/docs/common/upgrade-waves.json)입니다. v1.6.0에는 플랫폼 전체를 자동으로 올려 주는 업그레이드 오케스트레이터가 없습니다. 있는 것은 Kubernetes만 올리는 게이트 스크립트(`upgrade-k8s.sh`), 의존 순서 모델, 그 모델과 버전 pin이 어긋나지 않게 막는 정적 검사, cert-manager에 대한 정적 파일럿, 컴포넌트별 런북입니다.

## 1. pin은 지원 보증이 아니다

호환성 문서는 "설치 스크립트가 이 버전을 고정한다"(`pinned`)와 "이 조합이 검증됐다"를 구분합니다. 그 사이에 `VERSIONS.md`가 범위만 선언한 `declared-compatible`, 저장소 정적 검사만 통과한 `tested-static`, 특정 릴리스·아키텍처·클러스터에서 실제로 실행하고 기록한 `tested-runtime`이 있습니다. v1.6.0의 호환성 문서 기준으로 `tested-runtime` 기록은 없고 릴리스별 결과를 쌓는 자동화된 행렬도 없으므로, 아래 버전은 모두 `pinned`로 읽습니다.

## 2. 현재 pin (v1.6.0)

주요 계층만 추렸습니다. 전체 목록과 예외 사유는 [`VERSIONS.md`](https://github.com/dasomel/narwhal/blob/v1.6.0/VERSIONS.md)가 우선이고, 영역별 요약은 [플랫폼 개요](/oss/narwhal/overview)에 있습니다. 버전과 그것이 들어가야 하는 위치는 `versions/*.yaml`(64개)에 선언하며, `make versions`가 `VERSIONS.md` 표를 생성합니다.

| 계층 | v1.5.0 | v1.6.0 |
|---|---|---|
| Kubernetes (kubeadm·kubelet·kubectl 동일) | `v1.35.7` | `v1.38.0` |
| etcd / CoreDNS (control plane) | `3.6.6-0` / `v1.13.1` | `3.7.3-0` / `v1.15.0` |
| OS / 런타임 | Ubuntu 26.04 LTS box `v0.3.1` / containerd 배포판 기본 | 동일. 지원 노드 OS는 24.04·26.04 |
| CNI | Cilium `v1.19.4` | Cilium `v1.20.5` (CLI `v0.20.3`, Hubble `v1.20.5`) |
| 메시 | Istio `v1.30.1` (ambient) | Istio·`istio-cni`·`ztunnel` `v1.32.1` |
| 인그레스 | APISIX `3.15.0`(chart `2.13.0`), IC `1.8.0` | APISIX `3.21.0`(chart `3.1.0`), IC `1.8.4`(2.x 동결), etcd `3.5.37` |
| 스토리지 | NFS CSI `4.13.2`, SeaweedFS `4.34.0` | NFS CSI `4.13.6`, SeaweedFS `4.58.0` |
| 인증서 | cert-manager `v1.20.2` | cert-manager `v1.21.3` |
| GitOps / 아이덴티티 | Argo CD `v3.4.4`, Gitea `1.26.2` / Keycloak `26.5.7`, OpenBao `2.5.4` | Argo CD `v3.6.7`, Gitea `28.4.0` / Keycloak `26.8.3`, OpenBao `2.7.3` |
| 데이터·레지스트리 | CNPG `1.29.1`, Harbor `2.15.1`, Velero `1.18.1` | CNPG `1.31.0`, Harbor `2.16.0`, Velero `1.19.0` |
| 정책·관측 | Kyverno `1.18.1`, Tempo `2.9.0`, kube-prometheus-stack `86.2.3` | Kyverno `1.20.0`, Tempo `3.1.2`, kube-prometheus-stack `96.4.0` |

## 3. 선언된 Kubernetes 호환 범위

`VERSIONS.md`와 `compatibility-matrix.json`이 같은 표를 선언합니다.

| Kubernetes minor | Cilium | csi-driver-nfs | Istio |
|---|---|---|---|
| `v1.38` | `v1.20+` | `v4.13+` | `v1.32–v1.32` |
| `v1.37` | `v1.20+` | `v4.13+` | `v1.32–v1.32` |
| `v1.36` | `v1.20+` | `v4.13+` | `v1.30–v1.32` |
| `v1.35` | `v1.19+` | `v4.13+` | `v1.29–v1.32` |
| `v1.34` | `v1.17+` | `v4.11+` | `v1.28–v1.30` |
| `v1.33` | `v1.16+` | `v4.10+` | `v1.27–v1.29` |

JSON의 `pinned` 블록은 현재 조합(`kubernetes 1.38.0`, `cilium 1.20.5`, `csi-driver-nfs 4.13.6`, `istio 1.32.1`)을 기록합니다. 이 표는 범위 선언이지 통합 시험 결과가 아닙니다. Cilium 1.20은 upstream에서 Kubernetes 1.33~1.36만 시험했으므로 1.37·1.38 행은 정적 선언일 뿐입니다. kubeadm·kubelet·kubectl이 같은 patch로 설치되므로 설치 pin 사이의 skew는 0입니다.

## 4. 행렬을 지키는 검사 스크립트

문서와 실제 pin이 따로 놀지 않도록 회귀 스위트(`scripts/test/regression-check-kakao.sh`)가 아래 검사를 돌립니다. `--mutation-verify`는 일부러 값을 틀리게 바꾼 사본을 만들어 검사가 거부하는지까지 확인합니다.

| 검사 | ID | 잡아내는 것 |
|---|---|---|
| `scripts/ci/check-version-consistency.sh` (회귀 스위트가 아니라 PR의 `version-check.yml` CI에서 실행) | - | `VERSIONS.md`와 Kubernetes(kubeadm·kubelet·kubectl 포함)·Cilium·Argo CD·Keycloak·APISIX chart pin의 불일치. 값을 못 찾아도 실패 |
| `scripts/test/lib/check-compatibility-pins.py` | R229 | 인벤토리 표의 버전이 그 행이 인용한 소스 파일에 실제로 있는지 |
| `scripts/test/lib/check-compatibility-matrix.py` | R238 | JSON·Markdown 표 일치, JSON `pinned`와 실제 pin 일치, 현재 pin이 해당 행 범위 안인지 |
| `scripts/test/lib/check-upgrade-waves.py` | R241 | 웨이브 그래프의 순환·역전, 모르는 의존성, 빠진 health gate, 없는 rollback 참조, 모델링 안 된 새 Argo CD Application |
| `scripts/versions/manifest.py`, `scripts/ci/check-versions-md-coverage.py` | R488·R489·R497 | `versions/*.yaml`의 스키마와 sink 일치, `VERSIONS.md` 생성 표의 최신성, 저장소의 모든 pin이 `VERSIONS.md`에 적혔는지 |
| `scripts/test/lib/check-target-revision-pins.py` | R499 | 떠다니는 Argo CD `targetRevision`과 버전 없는 `helm`·`kubectl apply -f` 설치 출처 |
| `scripts/test/lib/check-upgrade-ha-preflight.py` | R463 | cert-manager와 istiod의 레플리카·PDB·분산·RollingUpdate 선언 |
| `scripts/verify/upgrade-bundle-check.py` | R240 | 업그레이드 번들의 digest·의존성과, Cilium·csi-driver-nfs·Istio가 대상 Kubernetes 행 범위 안인지 |

이 검사들은 저장소 입력의 정합성을 증명할 뿐 클러스터 동작의 증거는 아닙니다. 스위트 전체는 [회귀 검증 & 카오스](/oss/narwhal/testing)에서 다룹니다.

## 5. 지원·EOL 정책

- **기본 버전은 1.38.0입니다.** v1.5.0까지의 "한 마이너 뒤" 운영과 달리, 소유자 결정(2026-12-17)으로 GA 다음 날 기본값을 1.38.0으로 올렸습니다. 7일 쿨링 창은 `compatibility-matrix.json`의 `coolingExceptions`에 이 버전 하나만 예외로 기록돼 있습니다.
- **지원 상태는 `supportPolicy`에 선언합니다.** Kubernetes, Cilium, csi-driver-nfs, Istio의 minor별 `supported`·`unsupported`·`unknown`과 EOL(공개된 날짜만)을 JSON에 기록하고 R238이 Markdown 표와의 일치를 검사합니다. 이 등급은 upstream 수명주기 선언이며 Narwhal 조합이 실행 검증됐다는 뜻이 아닙니다.

| Kubernetes minor | 상태 | EOL |
|---|---|---|
| 1.33 / 1.34 | unsupported | 2026-06-28 / 2026-10-27 |
| 1.35 / 1.36 | supported | 2027-02-28 / 2027-06-28 |
| 1.37 / 1.38 | supported | 2027-10-28 / 2028-02-28 |

- **나머지 EOL/EOS는 `unknown`입니다.** Ubuntu, containerd, 포털, 애드온의 수명주기 인벤토리가 없으며 날짜를 추정하지 않습니다.
- **동결.** APISIX Ingress Controller는 `1.8.4`에 머뭅니다. 2.x는 `GatewayProxy`·Gateway API experimental CRD·ADC 전환이 필요합니다(`docs/runbooks/apisix-ingress-2x-migration.md`). v1.5.0에서 묶여 있던 Tempo vParquet2 pin은 해제됐고 velero-ui는 `v0.12.0`으로 올랐습니다.

## 6. 업그레이드 웨이브

`upgrade-orchestration.md`의 순서 모델은 "왼쪽이 정상이어야 오른쪽을 시작한다"입니다. 한 웨이브가 실패하거나 증거가 불완전하면 다음 웨이브로 넘어가지 않습니다.

| 웨이브 | 컴포넌트 | 먼저 정상이어야 하는 것 |
|---|---|---|
| 0 | Kubernetes control plane | 승인된 etcd 백업, 노드 용량 |
| 1 | Cilium | control plane |
| 2 | CSI/스토리지, SeaweedFS | Cilium |
| 3 | cert-manager | Cilium |
| 4 | APISIX, Istio | Cilium, cert-manager |
| 5 | Argo CD | Cilium, cert-manager, 스토리지 |
| 6 | Keycloak, OpenBao | Argo CD, cert-manager, 스토리지 |
| 7 | Harbor | Argo CD, cert-manager, 스토리지, Keycloak |
| 8 | Prometheus·Grafana·Loki·Tempo | Argo CD, 스토리지, Istio |
| 9 | Velero | 스토리지, SeaweedFS, cert-manager |
| 10 | 포털과 애드온 | APISIX, Istio, Argo CD, Keycloak, 관측성 |

`upgrade-waves.json`은 이를 실제 Argo CD Application과 부트스트랩 컴포넌트 기준 21개 컴포넌트, 웨이브 0~11로 세분합니다. 웨이브 0(Kubernetes)은 `upgrade-k8s.sh`가 실행하고 나머지 웨이브는 스크립트 범위 밖입니다. 전략은 Cilium과 OpenBao만 `ha-failover`이고 나머지는 `rolling`입니다. 독립된 업그레이드 계약이 없는 45개 Application(Falco, Kyverno, 각종 정책 번들 등)은 사유와 함께 `NOT_YET_MODELLED`에 있으며, 어느 쪽에도 없는 새 Application이 생기면 R241이 실패합니다.

주의할 점이 있습니다. `VERSIONS.md`는 Istio 순서를 istiod → istio-cni → ztunnel로 적지만 `upgrade-waves.json`은 `istio-cni`를 `istiod`보다 앞 웨이브에 둡니다. 실제 작업 전에 Istio upstream 업그레이드 안내로 확인합니다. 설치 순서인 sync wave([GitOps 워크플로](/oss/narwhal/gitops))와는 별개입니다.

## 7. cert-manager 파일럿

웨이브 모델 중 파일럿 절차까지 있는 것은 cert-manager뿐이며(HA 선언을 강제하는 R463은 istiod까지 확장됐습니다), 설계 문서 작성 당시 Kakao 클러스터가 파기된 상태여서 GitOps에 선언된 상태만 검증했습니다. `cert-manager.yaml`은 `platform-system`에 chart `v1.21.3`을 배포하고, controller·webhook·cainjector마다 레플리카 2개, `RollingUpdate`(`maxSurge: 1`, `maxUnavailable: 1`), `minAvailable: 1` PDB, hostname 기준 `DoNotSchedule` 분산을 선언합니다.

1. **정적 preflight**: `scripts/cluster/preflight-cert-manager-upgrade.sh`가 이 선언 중 하나라도 빠지면 거부합니다(R79, PDB를 지운 사본으로 R80). 쿠버네티스에는 접속하지 않습니다.
2. **체크포인트**: `capture-cert-manager-upgrade-checkpoint.sh --output <dir>`가 commit, chart pin, 매니페스트, values, SHA-256을 저장합니다. 라이브 상태는 담지 않습니다.
3. **라이브 gate**: Argo CD `Synced`/`Healthy` 뒤 ready·updated 레플리카, 5분 동안 CrashLoopBackOff 없음, webhook 응답과 CA 번들, 모든 `ClusterIssuer`·`Certificate`의 `Ready=True`를 확인합니다.

실패하면 이후 웨이브를 멈추고, 체크포인트의 pin과 values를 되돌리는 새 커밋을 `scripts/gitops/push-to-gitea.sh`로 올린 뒤 같은 gate를 다시 봅니다. 자동 롤백이 아니며 CRD·Certificate·Secret은 지우지 않습니다. `kubectl apply`로 바꾸면 Argo CD self-heal이 되돌립니다. 스크립트 인자는 [운영 도구 레퍼런스](/oss/narwhal/reference)에 있습니다.

APISIX의 별도 설계 [`apisix-upgrade-sequence.md`](https://github.com/dasomel/narwhal/blob/v1.6.0/docs/common/apisix-upgrade-sequence.md)는 `apisix-etcd`가 단일 레플리카이고 당시 `emptyDir`라는 이유 등으로 최소중단 업그레이드를 승인할 수 없다고 결론 냅니다. v1.6.0에서 `apisix-etcd`는 PVC와 mTLS를 쓰지만 여전히 단일 레플리카입니다. APISIX 3.21이 새 암호화 형식으로 쓴 값은 3.21 이전 게이트웨이가 읽지 못하므로, 올리기 전에 `scripts/ops/apisix-etcd-tls-rollout.sh backup`으로 백업합니다.

## 8. 컴포넌트 버전을 올리는 일반 흐름

[`oss-update-process.md`](https://github.com/dasomel/narwhal/blob/v1.6.0/docs/common/oss-update-process.md)의 흐름은 감지 → 요청 → 분류 → PR → 독립 리뷰 → GitOps 반영 → 라이브 검증입니다. 포털 OSS 업데이트 탭은 요청 이슈 본문만 만들고 클러스터는 바꾸지 않습니다([화면별 기능 가이드](/oss/narwhal-portal/features)). PR에서는 7일 쿨링, amd64·arm64 지원, breaking change를 확인하고 `scripts/airgap/images.txt`까지 함께 바꿉니다. 폐쇄망·Kakao에서는 라이브 전에 배스천 미러에 digest 그대로 복사하고 `scripts/test/check-mirror-pins.py`로 확인하며, 머지 뒤에는 앱이 보고하는 실행 버전을 봅니다.

## 9. v1.5.0 → v1.6.0 업그레이드

저장소에서 v1.5.0 클러스터 전체를 한 번에 올리는 검증된 단일 절차는 찾지 못했습니다. 실제 검증 기록은 로컬 single 클러스터를 단계별로 올린 것과 v1.6.0 신규 설치 리허설입니다. HA와 폐쇄망 업그레이드는 검증되지 않았습니다.

### Kubernetes: `scripts/ops/upgrade-k8s.sh`

한 번에 minor 하나만 올립니다. 로컬 클러스터는 1.35.7 → 1.36.8(2026-12-14), 이어서 1.36.8 → 1.37.4 → 1.38.0(2026-12-17)으로 올렸고, 마지막 두 hop 전에 Velero `daily-full`, CNPG 백업, etcd 스냅샷을 받았습니다. 결과는 노드 v1.38.0, etcd 3.7.3, CoreDNS v1.15.0, Argo CD 62/62 Synced/Healthy였습니다.

기본 모드 `--preflight`는 읽기 전용이며, `--apply`는 버전 규칙, kubelet skew, 호환성 행렬, 7일 쿨링, 폐기 API, 패키지·이미지 가용성, OIDC 플래그 영속성, etcd 스냅샷 공간 등의 게이트를 모두 통과해야 진행합니다. 컨트롤 플레인이 1대면 `--preflight`와 `--apply` 모두 `--accept-downtime`이 필요합니다. 모든 노드를 `--node`로 나열해야 하며, etcd 스냅샷 복원은 자동 실행하지 않습니다. 인자와 롤백은 [`docs/common/k8s-upgrade.md`](https://github.com/dasomel/narwhal/blob/v1.6.0/docs/common/k8s-upgrade.md)를 따릅니다.

```bash
scripts/ops/upgrade-k8s.sh --kubeconfig ~/.kube/config \
  --node master-1=vagrant@192.168.56.10 --known-hosts <known_hosts> \
  --ssh-opt "IdentityFile=<private_key>" --target v1.36.8 --preflight --accept-downtime
```

### 컴포넌트 전환에서 먼저 확인할 것

| 대상 | 내용 |
|---|---|
| Kyverno 1.20 | `kyverno.io` ClusterPolicy 등이 남아 있으면 chart의 hook Job이 sync를 실패시킵니다. CEL 정책으로 바꾸고 옛 정책을 먼저 지웁니다 |
| Keycloak 26.8 | CR이 `v2beta1`로 바뀝니다. `docs/runbooks/keycloak-upgrade-26-8.md`(26.5.7 → 26.8.2 기준, 기본 pin은 26.8.3) |
| Tempo 3.1 | vParquet2 블록은 읽지 못하므로 `tempo-block-version-audit.py`로 먼저 점검합니다. 3.1이 쓴 블록은 2.9가 읽지 못해 롤백하면 사라집니다 (`docs/runbooks/tempo-3-upgrade.md`) |
| SeaweedFS | UID 10100으로 전환하기 전에 volume 서버를 멈추고 `/ssd/object_store` 소유자를 바꿉니다 (`docs/runbooks/nfs-xfs-migration.md`) |
| Cilium 1.20 | 기존 클러스터는 `scripts/ops/reconcile-cilium-hardening.sh`로 한 minor씩 올리며 preflight 확인 인자가 필요합니다 |
| `apisix-etcd` | `scripts/ops/apisix-etcd-tls-rollout.sh`로 mTLS 전환 |
| kube-vip 1.3.2, Gateway API CRD 1.6.3 | 새 설치에서만 적용됩니다. 기존 HA 클러스터 절차(`docs/vagrant/operations.md` 5장)는 다중 노드에서 검증되지 않았습니다 |
| Loki 보존 | 첫 sync 뒤 30일(감사 로그 90일)보다 오래된 로그가 삭제됩니다 |
| 폐쇄망 번들 | 다시 만들어야 하며, 보안 DB의 manifest v1 번들은 다시 fetch합니다 |

`compatibility-matrix.json`의 정적 통과나 위 표는 업그레이드 안전성의 증거가 아닙니다. 단계마다 백업과 `verify-cluster.sh` 확인을 둡니다.

## 10. 폐쇄망 업그레이드 번들

번들 생성과 완전성 검사는 [Day-2 운영 & 재해복구](/oss/narwhal/operations)에 있습니다. 업그레이드용으로는 다음 도구가 더해집니다.

| 도구 | 역할 |
|---|---|
| `scripts/airgap/lib/verify-upgrade-bundle.py --manifest <json>` | 스키마, digest 형식, 라이선스 정책, `created_at`·provenance |
| `scripts/airgap/lib/diff-upgrade-bundle.py --current <json> --new <json>` | 두 스냅샷 비교, 빠진 의존성·라이선스 변경 보고(항상 0 종료) |
| `scripts/airgap/lib/promote-upgrade-bundle.sh --approved-by <name>` | `staged/`를 검증해 `promoted/`로 승격, 직전 것은 `promoted-previous/`에 보관, 감사 로그 기록. `--rollback`은 한 단계 복귀 |

승격은 `created_at`이 `UPGRADE_BUNDLE_MAX_AGE_DAYS`(기본 90일)보다 오래된 번들을 거부하고, `--rollback`은 이 검사를 하지 않습니다. 오케스트레이션과 번들이 아직 연결되지 않았으므로 라이브 업그레이드 전에 목표 차트와 이미지가 번들에 있는지 운영자가 따로 확인합니다.

## 11. 아직 없는 것 (v1.6.0)

- 릴리스별 `tested` 조합을 보존하는 원천, 전체 컴포넌트 자동 호환 검사기, Kubernetes·Istio·Cilium·csi-driver-nfs 밖의 EOL/EOS 인벤토리
- Kubernetes와 cert-manager 파일럿 밖의 업그레이드 실행 자동화, 유지보수 창·승인 워크플로, 다중 클러스터 순차 업그레이드
- 플랫폼 전체의 자동 롤백, HA·폐쇄망 조합의 라이브 업그레이드 증거

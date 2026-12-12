---
title: 호환성 행렬 & 업그레이드
description: Kubernetes·주요 컴포넌트 pin과 선언된 호환 범위, 행렬을 지키는 검사 스크립트, 지원·EOL 정책, 업그레이드 웨이브와 cert-manager 파일럿, 폐쇄망 업그레이드 번들.
project: Narwhal
path: narwhal/upgrade-compatibility
order: 1112
lastModified: 2026-12-12
---

# 호환성 행렬 & 업그레이드

> 기준 버전: narwhal v1.5.0 (2026-11-14 릴리스) · 2026-12-12 확인

기준 문서는 저장소의 [`compatibility-matrix.md`](https://github.com/dasomel/narwhal/blob/v1.5.0/docs/common/compatibility-matrix.md)·[`.json`](https://github.com/dasomel/narwhal/blob/v1.5.0/docs/common/compatibility-matrix.json)과 [`upgrade-orchestration.md`](https://github.com/dasomel/narwhal/blob/v1.5.0/docs/common/upgrade-orchestration.md)·[`upgrade-waves.json`](https://github.com/dasomel/narwhal/blob/v1.5.0/docs/common/upgrade-waves.json)입니다. v1.5.0에는 플랫폼 전체를 자동으로 올려 주는 업그레이드 오케스트레이터가 없습니다. 있는 것은 의존 순서 모델, 그 모델과 버전 pin이 어긋나지 않게 막는 정적 검사, cert-manager 하나에 대한 정적 파일럿입니다.

## 1. pin은 지원 보증이 아니다

호환성 문서는 "설치 스크립트가 이 버전을 고정한다"(`pinned`)와 "이 조합이 검증됐다"를 구분합니다. 그 사이에 `VERSIONS.md`가 범위만 선언한 `declared-compatible`, 저장소 정적 검사만 통과한 `tested-static`, 특정 릴리스·아키텍처·클러스터에서 실제로 실행하고 기록한 `tested-runtime`이 있습니다. v1.5.0 문서 기준으로 `tested-runtime` 기록은 없고 릴리스별 결과를 쌓는 자동화된 행렬도 없으므로, 아래 버전은 모두 `pinned`로 읽습니다.

## 2. 현재 pin (v1.5.0)

주요 계층만 추렸습니다. 전체 목록과 예외 사유는 [`VERSIONS.md`](https://github.com/dasomel/narwhal/blob/v1.5.0/VERSIONS.md)가 우선이고, 영역별 요약은 [플랫폼 개요](/oss/narwhal/overview)에 있습니다.

| 계층 | pin |
|---|---|
| Kubernetes | `v1.35.7` (kubeadm·kubelet·kubectl 동일, `Vagrantfile`의 `K8S_PATCH_VERSION`) |
| OS / 런타임 | Ubuntu 26.04 LTS, Vagrant box `v0.3.1` / containerd는 고정 patch 없음(배포판 기본) |
| CNI | Cilium `v1.19.4` (CLI `v0.19.4`, Hubble `v1.19.4`) |
| 메시 | Istio·`istio-cni`·`ztunnel` `v1.30.1` (ambient) |
| 인그레스 | APISIX `3.15.0`(chart `2.13.0`), Ingress Controller `1.8.0`(동결) |
| 스토리지 | NFS CSI chart `4.13.2`, SeaweedFS chart `4.34.0` |
| 인증서 | cert-manager chart `v1.20.2` |
| GitOps / 아이덴티티 | Argo CD `v3.4.4` / Keycloak `26.5.7`, OpenBao app `v2.5.4` |

## 3. 선언된 Kubernetes 호환 범위

`VERSIONS.md`와 `compatibility-matrix.json`이 같은 표를 선언합니다.

| Kubernetes minor | Cilium | csi-driver-nfs | Istio |
|---|---|---|---|
| `v1.35` | `v1.19+` | `v4.13+` | `v1.29–v1.30` |
| `v1.34` | `v1.17+` | `v4.11+` | `v1.28–v1.30` |
| `v1.33` | `v1.16+` | `v4.10+` | `v1.27–v1.29` |

JSON의 `pinned` 블록은 현재 조합(`kubernetes 1.35.7`, `cilium 1.19.4`, `csi-driver-nfs 4.13.2`, `istio 1.30.1`)을 기록하며 1.35 행 안에 들어갑니다. 다만 이 표는 범위 선언이지 통합 시험 결과가 아니고, 다른 컴포넌트의 호환성은 담지 않습니다. kubeadm·kubelet·kubectl이 같은 patch로 설치되므로 설치 pin 사이의 skew는 0입니다.

## 4. 행렬을 지키는 검사 스크립트

문서와 실제 pin이 따로 놀지 않도록 회귀 스위트(`scripts/test/regression-check-kakao.sh`)가 아래 검사를 돌립니다. `--mutation-verify`는 일부러 값을 틀리게 바꾼 사본을 만들어 검사가 거부하는지까지 확인합니다.

| 검사 | ID | 잡아내는 것 |
|---|---|---|
| `scripts/ci/check-version-consistency.sh` | - | `VERSIONS.md`와 Kubernetes(kubeadm·kubelet·kubectl 포함)·Cilium·Argo CD·Keycloak·APISIX chart pin의 불일치. 값을 못 찾아도 실패 |
| `scripts/test/lib/check-compatibility-pins.py` | R229 | 인벤토리 표의 버전이 그 행이 인용한 소스 파일에 실제로 있는지 |
| `scripts/test/lib/check-compatibility-matrix.py` | R238 | JSON·Markdown 표 일치, JSON `pinned`와 실제 pin 일치, 현재 pin이 해당 행 범위 안인지 |
| `scripts/test/lib/check-upgrade-waves.py` | R241 | 웨이브 그래프의 순환·역전, 모르는 의존성, 빠진 health gate, 없는 rollback 참조, 모델링 안 된 새 Argo CD Application |
| `scripts/verify/upgrade-bundle-check.py` | R240 | 업그레이드 번들의 digest·의존성과, Cilium·csi-driver-nfs·Istio가 대상 Kubernetes 행 범위 안인지 |

이 검사들은 저장소 입력의 정합성을 증명할 뿐 클러스터 동작의 증거는 아닙니다. 스위트 전체는 [회귀 검증 & 카오스](/oss/narwhal/testing)에서 다룹니다.

## 5. 지원·EOL 정책

- **Kubernetes는 한 마이너 뒤를 따라갑니다.** `VERSIONS.md` 작성 시점의 upstream 최신은 1.36이지만 통합 컴포넌트가 호환 버전을 낼 시간을 두려고 1.35에 머뭅니다. 1.35 지원 종료일은 `VERSIONS.md`에 `2027-02-28`로 기록돼 있고, 호환성 문서는 이 날짜를 따로 재검증하지 않았다고 밝힙니다.
- **나머지 EOL/EOS는 `unknown`입니다.** Ubuntu, containerd, 포털, 애드온의 수명주기 인벤토리가 없으며 날짜를 추정하지 않습니다.
- **동결과 보류.** APISIX Ingress Controller `1.8.0`(v2.x는 etcd 없는 구조·새 CRD 스키마의 major break)과 velero-ui `v0.10.1`(upstream 활동 없음)은 의도적으로 올리지 않았습니다. Tempo는 vParquet2 블록 점검 전까지 이미지를 `2.9.0`에 묶어 둡니다.
- **지원 등급(`supported`·`deprecated`·`unsupported`·`unknown`)과 `CompatibilityRecord` 스키마는 제안(PROPOSED) 단계**이며 구현되지 않았습니다. `unknown`은 승인이 아니라 데이터 부재입니다.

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

`upgrade-waves.json`은 이를 실제 Argo CD Application과 부트스트랩 컴포넌트 기준 21개 컴포넌트, 웨이브 0~11로 세분합니다. 전략은 Cilium과 OpenBao만 `ha-failover`이고 나머지는 `rolling`입니다. 독립된 업그레이드 계약이 없는 31개 Application(Falco, Kyverno, 각종 정책 번들 등)은 사유와 함께 `NOT_YET_MODELLED`에 있으며, 어느 쪽에도 없는 새 Application이 생기면 R241이 실패합니다.

주의할 점이 있습니다. `VERSIONS.md`는 Istio 순서를 istiod → istio-cni → ztunnel로 적지만 `upgrade-waves.json`은 `istio-cni`를 `istiod`보다 앞 웨이브에 둡니다. 실제 작업 전에 Istio upstream 업그레이드 안내로 확인합니다. 설치 순서인 sync wave([GitOps 워크플로](/oss/narwhal/gitops))와는 별개입니다.

## 7. cert-manager 파일럿

웨이브 모델 중 끝까지 구현된 것은 cert-manager뿐이며, 설계 문서 작성 당시 Kakao 클러스터가 파기된 상태여서 GitOps에 선언된 상태만 검증했습니다. `cert-manager.yaml`은 `platform-system`에 chart `v1.20.2`를 배포하고, controller·webhook·cainjector마다 레플리카 2개, `RollingUpdate`(`maxSurge: 1`, `maxUnavailable: 1`), `minAvailable: 1` PDB, hostname 기준 `DoNotSchedule` 분산을 선언합니다.

1. **정적 preflight**: `scripts/cluster/preflight-cert-manager-upgrade.sh`가 이 선언 중 하나라도 빠지면 거부합니다(R79, PDB를 지운 사본으로 R80). 쿠버네티스에는 접속하지 않습니다.
2. **체크포인트**: `capture-cert-manager-upgrade-checkpoint.sh --output <dir>`가 commit, chart pin, 매니페스트, values, SHA-256을 저장합니다. 라이브 상태는 담지 않습니다.
3. **라이브 gate**: Argo CD `Synced`/`Healthy` 뒤 ready·updated 레플리카, 5분 동안 CrashLoopBackOff 없음, webhook 응답과 CA 번들, 모든 `ClusterIssuer`·`Certificate`의 `Ready=True`를 확인합니다.

실패하면 이후 웨이브를 멈추고, 체크포인트의 pin과 values를 되돌리는 새 커밋을 `scripts/gitops/push-to-gitea.sh`로 올린 뒤 같은 gate를 다시 봅니다. 자동 롤백이 아니며 CRD·Certificate·Secret은 지우지 않습니다. `kubectl apply`로 바꾸면 Argo CD self-heal이 되돌립니다. 스크립트 인자는 [운영 도구 레퍼런스](/oss/narwhal/reference)에 있습니다.

APISIX의 별도 설계 [`apisix-upgrade-sequence.md`](https://github.com/dasomel/narwhal/blob/v1.5.0/docs/common/apisix-upgrade-sequence.md)는 `apisix-etcd`가 단일 레플리카·`emptyDir`라는 이유로 현재 상태에서는 최소중단 업그레이드를 승인할 수 없다고 결론 냅니다.

## 8. 컴포넌트 버전을 올리는 일반 흐름

[`oss-update-process.md`](https://github.com/dasomel/narwhal/blob/v1.5.0/docs/common/oss-update-process.md)의 흐름은 감지 → 요청 → 분류 → PR → 독립 리뷰 → GitOps 반영 → 라이브 검증입니다. 포털 OSS 업데이트 탭은 요청 이슈 본문만 만들고 클러스터는 바꾸지 않습니다([화면별 기능 가이드](/oss/narwhal-portal/features)). PR에서는 7일 쿨링, amd64·arm64 지원, breaking change를 확인하고 `scripts/airgap/images.txt`까지 함께 바꿉니다. 폐쇄망·Kakao에서는 라이브 전에 배스천 미러에 digest 그대로 복사하고 `scripts/test/check-mirror-pins.py`로 확인하며, 머지 뒤에는 앱이 보고하는 실행 버전을 봅니다.

## 9. Kubernetes 마이너 업그레이드

v1.5.0에는 Kubernetes 업그레이드 자동화가 없습니다. 웨이브 0은 순서 모델에만 있고, 실행에는 프로바이더별 계획과 노드 drain 계획이 따로 필요합니다. 수동 절차는 [`docs/vagrant/operations.md`](https://github.com/dasomel/narwhal/blob/v1.5.0/docs/vagrant/operations.md) 5장에 Vagrant 기준으로, kubeadm 공식 순서(`kubeadm upgrade plan` → `apply` → kubelet·kubectl → 워커 drain·`kubeadm upgrade node`)대로 적혀 있습니다. Narwhal에서 특히 볼 것은 API 서버 OIDC 플래그입니다. `kubeadm upgrade`는 `kubeadm-config`로 정적 파드를 다시 만들기 때문에 그 ClusterConfiguration에 `--oidc-*` 플래그 7개가 있는지 먼저 확인하고(없으면 `scripts/cluster/11-4c-kubeadm-config-oidc.sh`), 업그레이드 뒤 각 마스터의 매니페스트와 `scripts/test/verify-cluster.sh`로 다시 확인합니다.

가이드형 Kubernetes 업그레이드 스크립트는 v1.5.0 이후 main 브랜치에서 개발 중이며 v1.5.0에는 포함되지 않습니다([main의 k8s-upgrade.md](https://github.com/dasomel/narwhal/blob/main/docs/common/k8s-upgrade.md)).

## 10. 폐쇄망 업그레이드 번들

번들 생성과 완전성 검사는 [Day-2 운영 & 재해복구](/oss/narwhal/operations)에 있습니다. 업그레이드용으로는 다음 도구가 더해집니다.

| 도구 | 역할 |
|---|---|
| `scripts/airgap/lib/verify-upgrade-bundle.py --manifest <json>` | 스키마, digest 형식, 라이선스 정책, `created_at`·provenance |
| `scripts/airgap/lib/diff-upgrade-bundle.py --current <json> --new <json>` | 두 스냅샷 비교, 빠진 의존성·라이선스 변경 보고(항상 0 종료) |
| `scripts/airgap/lib/promote-upgrade-bundle.sh --approved-by <name>` | `staged/`를 검증해 `promoted/`로 승격, 직전 것은 `promoted-previous/`에 보관, 감사 로그 기록. `--rollback`은 한 단계 복귀 |

승격은 `created_at`이 `UPGRADE_BUNDLE_MAX_AGE_DAYS`(기본 90일)보다 오래된 번들을 거부하고, `--rollback`은 이 검사를 하지 않습니다. 오케스트레이션과 번들이 아직 연결되지 않았으므로 라이브 업그레이드 전에 목표 차트와 이미지가 번들에 있는지 운영자가 따로 확인합니다.

## 11. 아직 없는 것 (v1.5.0)

- 릴리스별 `tested` 조합과 지원 상태를 보존하는 원천, 전체 컴포넌트 자동 호환 검사기, EOL/EOS 인벤토리
- cert-manager 외 컴포넌트의 업그레이드 실행, 유지보수 창·승인 워크플로, 다중 클러스터 순차 업그레이드
- 자동 롤백, 라이브 health gate 실행, 아키텍처 조합별 라이브 통합 증거

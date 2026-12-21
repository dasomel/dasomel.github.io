---
title: 호환성 행렬 & 업그레이드
description: Kubernetes·주요 컴포넌트 pin과 선언된 호환 범위, 행렬을 지키는 검사 스크립트, 지원·EOL 정책, 업그레이드 웨이브와 cert-manager 파일럿, 폐쇄망 업그레이드 번들.
project: Narwhal
path: narwhal/upgrade-compatibility
order: 1112
lastModified: 2026-12-21
---

# 호환성 행렬 & 업그레이드

> 기준 버전: narwhal v1.6.0 (2026-12-21 릴리스) · 2026-12-21 확인

기준 문서는 저장소의 [`compatibility-matrix.md`](https://github.com/dasomel/narwhal/blob/v1.6.0/docs/common/compatibility-matrix.md)(v1.6.0부터 영문, 한국어판은 [`compatibility-matrix-ko.md`](https://github.com/dasomel/narwhal/blob/v1.6.0/docs/common/compatibility-matrix-ko.md))·[`.json`](https://github.com/dasomel/narwhal/blob/v1.6.0/docs/common/compatibility-matrix.json), [`upgrade-orchestration.md`](https://github.com/dasomel/narwhal/blob/v1.6.0/docs/common/upgrade-orchestration.md)·[`upgrade-waves.json`](https://github.com/dasomel/narwhal/blob/v1.6.0/docs/common/upgrade-waves.json), 그리고 v1.6.0에 들어온 [`k8s-upgrade.md`](https://github.com/dasomel/narwhal/blob/v1.6.0/docs/common/k8s-upgrade.md)입니다. 플랫폼 전체를 자동으로 올려 주는 오케스트레이터는 여전히 없습니다. v1.6.0에서 달라진 점은 웨이브 0(Kubernetes)을 실행하는 게이트형 스크립트 `scripts/ops/upgrade-k8s.sh`가 생겼고 실제 클러스터에서 두 마이너를 올려 봤다는 것, 그리고 버전 값을 `versions/*.yaml` 매니페스트 한곳에서 관리하게 됐다는 것입니다.

## 1. pin은 지원 보증이 아니다

호환성 문서는 "설치 스크립트가 이 버전을 고정한다"(`pinned`)와 "이 조합이 검증됐다"를 구분합니다. 그 사이에 `VERSIONS.md`가 범위만 선언한 `declared-compatible`, 저장소 정적 검사만 통과한 `tested-static`, 특정 릴리스·아키텍처·클러스터에서 실제로 실행하고 기록한 `tested-runtime`이 있습니다. v1.6.0 문서도 `tested-runtime` 기록은 없다고 적습니다. 2026-12-14 single-node 클러스터를 v1.36.8로 올린 뒤의 전체 플랫폼 확인은 `single-node live-ok`라는 별도 표시로만 남기며, 컴포넌트별 적합성 시험이나 HA·멀티아키텍처 증거로 읽지 않습니다. 1.37·1.38 칸은 모두 `untested`입니다.

## 2. 현재 pin (v1.6.0)

주요 계층만 추렸습니다. 전체 목록과 예외 사유는 [`VERSIONS.md`](https://github.com/dasomel/narwhal/blob/v1.6.0/VERSIONS.md)가 우선이고, 영역별 요약은 [플랫폼 개요](/oss/narwhal/overview)에 있습니다.

| 계층 | pin |
|---|---|
| Kubernetes | `v1.38.0` (kubeadm·kubelet·kubectl 동일, `Vagrantfile`의 `K8S_PATCH_VERSION`) |
| 컨트롤 플레인 이미지 | etcd `3.7.3-0`, CoreDNS `v1.15.0`, pause `3.10.2` (`scripts/airgap/lib/kubeadm-images.tsv`) |
| OS / 런타임 | Ubuntu 26.04 LTS, Vagrant box `v0.3.1`(지원 노드 OS는 24.04·26.04) / containerd는 고정 patch 없음(배포판 기본 2.x) |
| CNI | Cilium `v1.20.5` (CLI `v0.20.3`, Hubble `v1.20.5`) |
| 메시 | Istio·`istio-cni`·`ztunnel` `v1.32.1` (ambient) |
| 인그레스 | APISIX `3.21.0`(chart `3.1.0`), Ingress Controller `1.8.4`(2.x 동결), Gateway API CRD `v1.6.3` |
| 스토리지 | NFS CSI chart `4.13.6`, SeaweedFS chart `4.58.0` |
| 인증서 | cert-manager chart `v1.21.3` |
| GitOps / 아이덴티티 | Argo CD `v3.6.7` / Keycloak `26.8.3`, OpenBao app `v2.7.3` |

## 3. 선언된 Kubernetes 호환 범위

`VERSIONS.md`와 `compatibility-matrix.json`이 같은 표를 선언합니다. v1.6.0에서 1.36·1.37·1.38 행이 추가됐습니다.

| Kubernetes minor | Cilium | csi-driver-nfs | Istio |
|---|---|---|---|
| `v1.38` | `v1.20+` | `v4.13+` | `v1.32–v1.32` |
| `v1.37` | `v1.20+` | `v4.13+` | `v1.32–v1.32` |
| `v1.36` | `v1.20+` | `v4.13+` | `v1.30–v1.32` |
| `v1.35` | `v1.19+` | `v4.13+` | `v1.29–v1.32` |
| `v1.34` | `v1.17+` | `v4.11+` | `v1.28–v1.30` |
| `v1.33` | `v1.16+` | `v4.10+` | `v1.27–v1.29` |

JSON의 `pinned` 블록은 현재 조합(`kubernetes 1.38.0`, `cilium 1.20.5`, `csi-driver-nfs 4.13.6`, `istio 1.32.1`)을 기록합니다. 1.37 행은 두 단계 업그레이드의 중간 단계, 1.38 행은 기본 설치를 위한 정적 선언이며 `tested-runtime`이 될 수 없습니다. Cilium `v1.20+` 칸은 고정된 1.20.5가 이 마이너에 머물 수 있게 할 뿐이고, Cilium 1.20의 upstream 시험 범위는 1.33~1.36입니다. Istio 칸이 1.32뿐인 것은 1.37 지원이 기록된 마이너가 1.32 하나이기 때문이며, 1.38에 대한 Istio 문서는 찾지 못했다고 적혀 있습니다. cert-manager 1.21.3은 1.36까지만 지원을 밝힙니다. kubeadm·kubelet·kubectl이 같은 patch로 설치되므로 설치 pin 사이의 skew는 0입니다.

## 4. 행렬과 pin을 지키는 검사

문서와 실제 pin이 따로 놀지 않도록 회귀 스위트(`scripts/test/regression-check-kakao.sh`)가 아래 검사를 돌립니다. `--mutation-verify`는 일부러 값을 틀리게 바꾼 사본을 만들어 검사가 거부하는지까지 확인합니다. v1.6.0에서 R463 이후 항목이 추가됐습니다.

| 검사 | ID | 잡아내는 것 |
|---|---|---|
| `scripts/ci/check-version-consistency.sh` | - | `VERSIONS.md`와 Kubernetes(kubeadm·kubelet·kubectl 포함)·Cilium·Argo CD·Keycloak·APISIX chart pin의 불일치. 값을 못 찾아도 실패 |
| `scripts/test/lib/check-compatibility-pins.py` | R229 | 인벤토리 표의 버전이 그 행이 인용한 소스 파일에 실제로 있는지 |
| `scripts/test/lib/check-compatibility-matrix.py` | R238 | JSON·Markdown 표 일치, JSON `pinned`와 실제 pin 일치, 현재 pin이 해당 행 범위 안인지, `supportPolicy`·`coolingExceptions` 형식 |
| `scripts/test/lib/check-upgrade-waves.py` | R241 | 웨이브 그래프의 순환·역전, 모르는 의존성, 빠진 health gate, 없는 rollback 참조, 모델링 안 된 새 Argo CD Application |
| `scripts/verify/upgrade-bundle-check.py` | R240 | 업그레이드 번들의 digest·의존성과, Cilium·csi-driver-nfs·Istio가 대상 Kubernetes 행 범위 안인지 |
| `scripts/test/lib/check-upgrade-ha-preflight.py` | R463 | 업그레이드 대상의 HA 선언(아래 6절) |
| `scripts/airgap/lib/analyze-upgrade-impact.py` | R467 | 영향 분석 도구가 잘못된 그래프·후보를 거부하는지(아래 8절) |
| `scripts/ops/upgrade-k8s.sh` 정적 계약 | R471 | Kubernetes 업그레이드 스크립트의 결정 사항과 게이트 로직(아래 9절) |
| `scripts/test/lib/check-version-manifest.py` | R488 | `versions/*.yaml` 스키마와 sink. 한 소비처에만 남은 틀린 pin |
| `scripts/test/lib/check-version-manifest-gen.py` | R489 | `VERSIONS.md`의 생성 구역 17개가 새로 생성한 결과와 같은지(구역 밖 편집은 허용) |
| `scripts/test/lib/check-conformance-pins.py` | R496 | CNCF 적합성 pin이 기본 Kubernetes 버전을 따라가는지(아래 11절) |
| `scripts/ci/check-versions-md-coverage.py` | R497 | `images.txt`, Argo CD `targetRevision`, 벤더링한 차트, `binary-checksums.tsv`, kubeadm 이미지, 스크립트의 `<NAME>_VERSION` 기본값에 있는 pin이 모두 `VERSIONS.md`에 적혀 있는지 |
| `scripts/test/lib/check-accept-reason-pins.py` | R498 | 컴플라이언스 예외 사유에 적힌 kubeadm·etcd·CoreDNS 버전이 현재 pin과 같은지 |
| `scripts/test/lib/check-target-revision-pins.py` | R499 | Argo CD `targetRevision`이 `*`·범위·`HEAD`·`latest`·브랜치처럼 떠 있는지, `helm`·`kubectl apply -f` 설치 원천이 고정되지 않았는지 |

이 검사들은 저장소 입력의 정합성을 증명할 뿐 클러스터 동작의 증거는 아닙니다. 스위트 전체는 [회귀 검증 & 카오스](/oss/narwhal/testing)에서 다룹니다.

## 5. 지원·EOL 정책

- **Kubernetes는 최신 마이너를 씁니다.** v1.5.0까지는 한 마이너 뒤를 따라갔지만, 2026-12-17 소유자 결정으로 기본값이 2026-12-16에 GA된 v1.38.0이 됐습니다.
- **지원 등급이 구현됐습니다.** v1.5.0에서 제안 단계였던 지원 등급(`supported`·`maintenance`·`deprecated`·`unsupported`·`unknown`)이 `compatibility-matrix.json`의 `supportPolicy`로 들어왔고 R238이 검사합니다. 대상은 Kubernetes, Cilium, csi-driver-nfs, Istio 네 컴포넌트이며, 날짜로 자동 계산하지 않고 upstream 수명주기를 선언한 값입니다. Narwhal이 그 조합을 시험했다는 뜻은 아닙니다.
- **Kubernetes 지원 기간**은 아래와 같습니다. 1.33(EOL 2026-06-28)과 1.34(EOL 2026-10-27)는 `unsupported`입니다.

| 마이너 | 유지보수 시작 | EOL |
|---|---|---|
| 1.35 | 2026-12-28 | 2027-02-28 |
| 1.36 | 2027-04-28 | 2027-06-28 |
| 1.37 | 2027-08-28 | 2027-10-28 |
| 1.38 | 2027-12-28 | 2028-02-28 |

- **쿨링 기간과 예외.** `upgrade-k8s.sh`는 릴리스 후 7일이 지나지 않은 버전을 거부합니다. `coolingExceptions`에는 정확히 한 버전 `v1.38.0`만 2026-12-17 소유자 결정으로 올라가 있고(2026-12-23에 7일이 지남), 마이너나 범위로는 일치하지 않습니다. 포털의 OSS 업데이트 요청은 별도로 7일 쿨링 규칙을 씁니다.
- **나머지 EOL/EOS는 `unknown`입니다.** Ubuntu, containerd, 포털, 애드온의 수명주기 인벤토리가 없으며 날짜를 추정하지 않습니다. Istio 1.30은 upstream 예상 EOL이 2026-12-16이었지만 pin은 이미 1.32입니다.
- **동결.** APISIX Ingress Controller 2.x만 동결 상태입니다(`GatewayProxy`·`IngressClass`, Gateway API experimental CRD, ADC 전체 동기화 전환과 blue-green 라이브 시험이 필요). v1.5.0에서 보류였던 velero-ui는 v0.12.0으로 올라갔고, Tempo는 vParquet2 고정을 풀고 3.1.2가 됐습니다. 데이터가 있는 클러스터는 `scripts/verify/tempo-block-version-audit.py`로 먼저 점검하며, 3.1이 vParquet5로 쓰기 때문에 되돌릴 수 없습니다.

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

웨이브 0은 이제 `scripts/ops/upgrade-k8s.sh`가 실행하고(9절), 나머지 웨이브는 그 스크립트 밖에 있습니다. `upgrade-waves.json`은 이를 실제 Argo CD Application과 부트스트랩 컴포넌트 기준 21개 컴포넌트, 웨이브 0~11로 세분합니다. 전략은 Cilium과 OpenBao만 `ha-failover`이고 나머지는 `rolling`입니다. 독립된 업그레이드 계약이 없는 45개 Application은 사유와 함께 `NOT_YET_MODELLED`에 있으며, 어느 쪽에도 없는 새 Application이 생기면 R241이 실패합니다.

**HA preflight (v1.6.0, R463).** `upgrade-waves.json`에 `ha_preflight`가 추가됐습니다. 강제 대상은 cert-manager(controller·webhook·cainjector)와 istiod 두 개이며, 레플리카 2개 이상, 워크로드를 선택하고 한 번의 중단을 허용하면서 파드 하나는 지키는 PDB, hostname 분산 또는 anti-affinity, 진행 가능한 RollingUpdate를 요구합니다. 나머지 19개 컴포넌트는 사유와 함께 허용 목록에 있습니다. OpenBao와 Cilium은 `ha-failover`를 선언했지만 이를 뒷받침하는 HA 설정 원천이 없어 후속 과제로 기록돼 있습니다. 선언된 상태만 보는 정적 검사이고 라이브 health gate와 롤링 실행은 아직 없습니다.

주의할 점이 있습니다. `VERSIONS.md`는 Istio 순서를 istiod → istio-cni → ztunnel로 적지만 `upgrade-waves.json`은 `istio-cni`를 `istiod`보다 앞 웨이브에 둡니다. 실제 작업 전에 Istio upstream 업그레이드 안내로 확인합니다. 설치 순서인 sync wave([GitOps 워크플로](/oss/narwhal/gitops))와는 별개입니다.

## 7. cert-manager 파일럿

컴포넌트별 업그레이드 설계 중 끝까지 구현된 것은 cert-manager뿐이며, 설계 문서 작성 당시 Kakao 클러스터가 파기된 상태여서 GitOps에 선언된 상태만 검증했습니다. `cert-manager.yaml`은 `platform-system`에 chart `v1.21.3`을 배포하고, controller·webhook·cainjector마다 레플리카 2개, `RollingUpdate`(`maxSurge: 1`, `maxUnavailable: 1`), `minAvailable: 1` PDB, hostname 기준 `DoNotSchedule` 분산을 선언합니다.

1. **정적 preflight**: `scripts/cluster/preflight-cert-manager-upgrade.sh`가 이 선언 중 하나라도 빠지면 거부합니다(R79, PDB를 지운 사본으로 R80). 쿠버네티스에는 접속하지 않습니다.
2. **체크포인트**: `capture-cert-manager-upgrade-checkpoint.sh --output <dir>`가 commit, chart pin, 매니페스트, values, SHA-256을 저장합니다. 라이브 상태는 담지 않습니다.
3. **라이브 gate**: Argo CD `Synced`/`Healthy` 뒤 ready·updated 레플리카, 5분 동안 CrashLoopBackOff 없음, webhook 응답과 CA 번들, 모든 `ClusterIssuer`·`Certificate`의 `Ready=True`를 확인합니다.

실패하면 이후 웨이브를 멈추고, 체크포인트의 pin과 values를 되돌리는 새 커밋을 `scripts/gitops/push-to-gitea.sh`로 올린 뒤 같은 gate를 다시 봅니다. 자동 롤백이 아니며 CRD·Certificate·Secret은 지우지 않습니다. `kubectl apply`로 바꾸면 Argo CD self-heal이 되돌립니다. 스크립트 인자는 [운영 도구 레퍼런스](/oss/narwhal/reference)에 있습니다.

APISIX의 별도 설계 [`apisix-upgrade-sequence.md`](https://github.com/dasomel/narwhal/blob/v1.6.0/docs/common/apisix-upgrade-sequence.md)(v1.6.0부터 영문, 한국어판 `apisix-upgrade-sequence-ko.md`)는 `apisix-etcd`가 단일 레플리카이고 재생성 뒤 라우팅 재동기화가 멈출 수 있다는 이유로 현재 상태에서는 최소중단 업그레이드를 승인할 수 없다고 결론 냅니다. 이 문서는 `apisix-etcd`가 `emptyDir`를 쓴다고 적지만, v1.6.0 매니페스트는 1Gi `nfs-csi` PVC(`apisix-etcd-data`)를 씁니다. 또한 APISIX 3.21이 etcd에 쓰는 `$ENC$v1$` 암호화 표식은 3.21 미만이 읽지 못하므로, 업그레이드 전에 `apisix-etcd-tls-rollout.sh backup`을 받아 둡니다.

## 8. 컴포넌트 버전을 올리는 흐름

[`oss-update-process.md`](https://github.com/dasomel/narwhal/blob/v1.6.0/docs/common/oss-update-process.md)의 흐름은 감지 → 요청 → 분류 → PR → 독립 리뷰 → GitOps 반영 → 라이브 검증입니다. 포털 OSS 업데이트 탭은 요청 이슈 본문만 만들고 클러스터는 바꾸지 않습니다([화면별 기능 가이드](/oss/narwhal-portal/features)). PR에서는 7일 쿨링, amd64·arm64 지원, breaking change를 확인하고 `scripts/airgap/images.txt`까지 함께 바꿉니다. 폐쇄망·Kakao에서는 라이브 전에 배스천 미러에 digest 그대로 복사하고 `scripts/test/check-mirror-pins.py`로 확인하며, 머지 뒤에는 앱이 보고하는 실행 버전을 봅니다.

**버전 매니페스트(v1.6.0).** `versions/<이름>.yaml`(스키마 `narwhal.versions/v1`, 64개)이 컴포넌트 하나의 기준 버전이고, `sinks`에 같은 값을 반복하는 파일과 정규식을 적습니다. 매니페스트가 있는 컴포넌트를 올리는 순서는 다음과 같습니다.

1. `python3 scripts/versions/manifest.py sinks <이름>`으로 고칠 위치를 `file:line` 목록으로 봅니다.
2. `versions/<이름>.yaml`의 `version`과, 바이너리·이미지면 측정한 `sha256`·`digest`를 고칩니다.
3. `make versions`로 `VERSIONS.md`의 생성 구역과 포털 `oss-versions.generated.json`을 다시 만듭니다. 생성 구역 안의 행은 손으로 고치지 않습니다(R489가 거부).
4. 나머지 sink를 고치고 `python3 scripts/versions/manifest.py check`가 통과할 때까지 반복한 뒤 R488·R489·R498·R499를 돌립니다.

64개 중 sink까지 연결된 것은 `helm`, `cilium-cli`, `hubble-cli`, `csi-driver-nfs`, `valkey`, `kubernetes`, `platform` 일곱 개이고, 나머지 57개는 `VERSIONS.md` 행만 가진 `status: imported` 상태입니다. digest 표, 호환성 행렬, `images.txt`, 스크립트 기본값은 아직 매니페스트에서 생성하지 않고 검사만 합니다. 릴리스 BOM 생성도 포함되지 않았습니다.

**업그레이드 영향 분석(v1.6.0, R467).** `scripts/airgap/lib/analyze-upgrade-impact.py`는 후보 하나(컴포넌트, 현재 → 목표)를 받아 의존 그래프와 위상 순서, 영향받는 컴포넌트·네임스페이스, 호환성 행렬 상태, R463 HA 분류, 중단 등급, 선행 조건, 롤백을 JSON·Markdown으로 씁니다. `upgradable`(알려진 차단 요인 없음)과 `safe_to_upgrade`(모든 위험 입력이 주어졌고 깨끗함)를 따로 판정하며, 빠진 입력은 안전으로 보지 않고 `unknown`으로 둡니다. 선언된 상태만 보며 Helm·CRD diff, 번들 연결, 라이브 상태는 다루지 않습니다.

```bash
python3 scripts/airgap/lib/analyze-upgrade-impact.py --component istiod --current 1.30.0 --target 1.30.1 --k8s-minor 1.35
```

## 9. Kubernetes 업그레이드 (`scripts/ops/upgrade-k8s.sh`)

v1.6.0의 웨이브 0 실행 도구입니다. 운영자 호스트에서 SSH(`--node NAME=USER@HOST`) 또는 `--local`로 실행하는 일반 스크립트이며, 컨트롤러나 Job은 없고 포털은 업그레이드를 실행하지 않습니다. 흐름은 preflight → 노드별 apply → 사후 검증 → (필요 시) 롤백입니다.

| 모드 | 하는 일 |
|---|---|
| `--preflight` (기본) | 읽기 전용 게이트만 실행. 리포트 ConfigMap 외에는 노드·APT·클러스터 상태를 바꾸지 않음 |
| `--apply` | 체크포인트(etcd 스냅샷, `kubeadm-config`, 노드별 매니페스트·패치·kubelet 설정·APT 소스·패키지 버전) 뒤 첫 컨트롤 플레인 → 나머지 컨트롤 플레인 → 워커 순서로 한 대씩 업그레이드하고 사후 검증 |
| `--apply --resume` | 실패를 고친 뒤 이어서 실행. 라이브 상태가 맞을 때만 끝난 단계를 건너뜀 |
| `--verify` | 사후 게이트만 실행. `--with-kube-bench`, `--with-conformance`(Sonobuoy dry-run, 인증 증거 아님)는 선택 |
| `--rollback <dir>` | 노드별 매니페스트·패치·kubelet 설정·APT 소스와 이전 패키지 버전 복원, `kubeadm-config` 복원 |

- **한 번에 한 마이너**: 목표는 같은 마이너의 더 새 patch이거나 정확히 현재 마이너 + 1이어야 합니다. 다운그레이드, 마이너 건너뛰기, 메이저 변경은 거부합니다.
- **모든 노드를 지정**: `--node`가 클러스터의 모든 노드를 덮지 않으면 `kubelet_skew` 게이트가 거부합니다.
- **쿨링**: 릴리스 날짜(`--release-date` 또는 행렬의 `releaseDates`)가 7일보다 새것이면 실패합니다. `--skip-cooling <사유>`로 넘기면 사유가 리포트에 남고, `coolingExceptions`의 `v1.38.0`은 `COOLING EXCEPTION`으로 기록되며 통과합니다.
- **주요 preflight 게이트**: 버전 규칙, kubelet skew, 버전 일관성, `dpkg --audit`, 노드 파일 하드닝 유닛, 호환성 행렬 행, 쿨링, 사용 중인 deprecated API(apiserver `/metrics`), 목표 패키지·이미지 존재, API 서버 OIDC 플래그 7개가 `kubeadm-config`에 남아 있는지, 하드닝 플래그 영속성, etcd 스냅샷 공간, 진행 중인 Velero 백업, 토폴로지 규칙. 하나라도 FAIL이면 노드를 하나도 바꾸지 않습니다.
- **컨트롤 플레인이 1대**면 `--accept-downtime`이 있어야 실행됩니다.
- **사후 게이트**: 서버 버전, 노드 버전·Ready, 각 컨트롤 플레인 매니페스트와 `kubeadm-config`의 OIDC 플래그 7개, kube-apiserver 미러 파드, kubelet 파일 권한, `scripts/test/verify-cluster.sh` 결과.
- **리포트**: 실행마다 `kube-system/narwhal-k8s-upgrade-report` ConfigMap의 `report.json`(512KiB 이하)에 단계·결과·게이트를 기록하며, 포털이 읽기 전용으로 쓰도록 설계됐습니다(narwhal#978). 로컬 사본은 `~/.narwhal/k8s-upgrade/last-report.json`입니다.
- **롤백의 한계**: etcd 스냅샷 복원은 자동으로 하지 않고 명령만 출력합니다. 백업과 라이브의 etcd 이미지 마이너가 다르면 `etcd.yaml` 되돌리기를 거부합니다. CoreDNS, kube-proxy, `kubelet-config` ConfigMap 변경도 자동으로 되돌리지 않습니다.

**2026-12-17 라이브 실행.** 로컬 single-node 클러스터를 v1.36.8 → v1.37.4 → v1.38.0으로 두 번 실행해 올렸습니다(etcd 3.6.8 → 3.7.0 → 3.7.3). 첫 단계는 etcd 마이너가 바뀌고 1.37.4 kubeadm의 etcd 자동 롤백 버그가 고쳐졌는지 확인하지 않았기 때문에, 스크립트의 체크포인트와 별개로 etcd 스냅샷을 노드 밖에 받아 두는 것을 필수로 적습니다. 두 단계 모두 PASS였고 최종 상태는 노드 v1.38.0, etcd 3.7.3-0, CoreDNS v1.15.0, Argo CD 애플리케이션 62/62 Synced/Healthy, Certificate 6/6 Ready, `test-sso.sh` 0 FAIL입니다. 1.38에서는 OIDC JWKS의 RSA 키가 4096비트를 넘으면 인증이 거부되므로 두 번째 단계 전에 Keycloak realm 서명 키 크기를 확인합니다. 단계별 명령과 확인 항목은 `k8s-upgrade.md`의 "Two-hop upgrade" 절에 있습니다.

## 10. 폐쇄망 업그레이드 번들

번들 생성과 완전성 검사는 [Day-2 운영 & 재해복구](/oss/narwhal/operations)에 있습니다. 업그레이드용으로는 다음 도구가 더해집니다.

| 도구 | 역할 |
|---|---|
| `scripts/airgap/lib/verify-upgrade-bundle.py --manifest <json>` | 스키마, digest 형식, 라이선스 정책, `created_at`·provenance |
| `scripts/airgap/lib/diff-upgrade-bundle.py --current <json> --new <json>` | 두 스냅샷 비교, 빠진 의존성·라이선스 변경 보고(항상 0 종료) |
| `scripts/airgap/lib/promote-upgrade-bundle.sh --approved-by <name>` | `staged/`를 검증해 `promoted/`로 승격, 직전 것은 `promoted-previous/`에 보관, 감사 로그 기록. `--rollback`은 한 단계 복귀 |

승격은 `created_at`이 `UPGRADE_BUNDLE_MAX_AGE_DAYS`(기본 90일)보다 오래된 번들을 거부하고, `--rollback`은 이 검사를 하지 않습니다. 오케스트레이션과 번들이 아직 연결되지 않았으므로 라이브 업그레이드 전에 목표 차트와 이미지가 번들에 있는지 운영자가 따로 확인합니다. `upgrade-k8s.sh`는 `AIRGAP=1`에서 노드의 번들 APT 저장소와 containerd 미러만 쓰지만, v1.6.0에서 폐쇄망 번들 빌드와 `AIRGAP=1` 설치는 실행하지 않았습니다.

## 11. CNCF 적합성 입력 (v1.6.0)

CNCF Certified Kubernetes 제출에 필요한 버전은 `scripts/test/conformance/pinned-versions.env` 한곳에 고정되어 있고, R496이 기본 Kubernetes 버전과 맞는지 검사합니다.

| 항목 | 값 |
|---|---|
| 대상 Kubernetes | `v1.38.0` (제출 디렉터리 `v1.38/narwhal`) |
| Sonobuoy | `v0.57.6`, 플랫폼별 tarball SHA256 고정, 모드 `certified-conformance` |
| e2e 이미지 | `registry.k8s.io/conformance:v1.38.0`(digest 고정), 적합성 시험 467개 |

`run-conformance.sh`는 `run`(서버가 고정 버전을 보고하고 Kyverno가 없을 때만 실행), `rehearse`(e2e만), `dry-run`(선택된 시험 목록만), `submission --tarball <file>`(제출 디렉터리 조립·검증)을 제공합니다. Kyverno가 시험이 만드는 일부 파드를 막기 때문에 제출 실행은 전체 플랫폼이 아닌 Phase 1만 올린 깨끗한 클러스터에서 해야 합니다. v1.6.0 시점에는 **적합성 실행을 한 번도 하지 않았고 아무것도 제출하지 않았습니다.** 연락처, 제품 버전, PRODUCT.yaml `type` 같은 소유자 결정도 남아 있습니다.

## 12. 아직 없는 것 (v1.6.0)

- 릴리스별 `tested` 조합을 보존하는 원천, 네 컴포넌트 밖의 지원 상태와 EOL/EOS 인벤토리, 전체 범위의 자동 호환 검사기
- Kubernetes와 cert-manager 파일럿 외 컴포넌트의 업그레이드 실행, 유지보수 창·승인 워크플로, 다중 클러스터 순차 업그레이드
- 자동 롤백, 웨이브 단위의 라이브 health gate 실행, 중단 측정, 아키텍처 조합별 라이브 통합 증거
- HA(3+3) 토폴로지에서의 업그레이드, 폐쇄망 업그레이드, 1.38 적합성 실행

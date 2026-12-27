---
title: 에어갭 배포 가이드
description: offline-bundle.sh로 만든 단일 디렉터리 번들의 구성, offline-install.sh 검증과 imagePullPolicy=Never 설치, 취약점 DB 반입.
project: ldapium
path: ldapium/air-gap
order: 1703
lastModified: 2026-12-28
---

# 에어갭 배포 가이드

> 기준 버전: ldapium v0.4.1 (2026-12-28 릴리스, OpenLDAP 2.6.16) · 2026-12-28 확인

ldapium이 런타임에 필요한 모든 것은 하나의 디렉터리로 옮길 수 있습니다. 연결된 장비에서 `scripts/offline-bundle.sh`로 번들을 만들고, 폐쇄망에서 `scripts/offline-install.sh`로 검증·설치합니다. 별도의 내부 registry로 push하는 스크립트는 없으며, 이미지 아카이브를 노드에 직접 적재하는 방식입니다.

## 1. 번들 만들기 (연결된 장비)

```bash
scripts/offline-bundle.sh 0.4.1 ./bundle
```

필요한 도구는 `docker`, `docker buildx`, `helm`, `jq`, `sha256sum`입니다. 결과 구조는 다음과 같습니다.

```text
bundle/
  chart/ldapium-<version>.tgz            패키징된 chart
  images/ldapium-{amd64,arm64}.tar.gz    서버 이미지, 플랫폼별 아카이브
  images/ldapium-ui-{amd64,arm64}.tar.gz 관리 UI
  sbom/*.spdx.json                       이미지별 SPDX SBOM
  metadata/*-manifest.json               이미지 registry manifest
  metadata/bundle-manifest.json          release, digest, chart 버전, provenance
  SHA256SUMS                             위 모든 파일의 checksum
```

이미지 아카이브는 release 이름(`ghcr.io/<owner>/ldapium:<version>`)을 그대로 갖기 때문에 chart의 기본 `image.repository`를 바꿀 필요가 없습니다.

`--from-local-images` 옵션은 로컬 daemon의 이미지와 작업 트리의 chart로 같은 구조를 만듭니다. CI가 PR에서 이 경로를 시험하기 위한 것이며, 결과에는 `"source": "local-build"`가 기록되고 서명된 attestation이 없으므로 운영용으로 승격하면 안 됩니다.

## 2. 신뢰하기 전에 검증

```bash
scripts/offline-install.sh --bundle ./bundle --verify-only
```

다음 경우 실패합니다.

- 파일이 `SHA256SUMS`와 맞지 않거나 사라진 경우. `SHA256SUMS`가 번들 안의 모든 파일을 빠짐없이 나열해야 하므로, 목록을 비우거나 한 줄을 지우는 방식으로는 통과할 수 없습니다.
- packaged chart, 이미지 아카이브, SBOM 중 하나라도 없는 경우(checksum만으로는 잡히지 않는 누락)
- `bundle-manifest.json`이 release, 두 이미지, chart 버전을 모두 명시하지 않는 경우

CI(`offline-bundle.yml`)는 PR마다 방금 만든 번들에 대해 이 거부 조건을 확인한 뒤 registry 없이 설치합니다.

## 3. 설치

```bash
(umask 077; openssl rand -base64 24 | tr -d '\n' > admin.pw)
kubectl create namespace directory
kubectl -n directory create secret generic ldapium-admin --from-file=admin-password=admin.pw
scripts/offline-install.sh \
  --bundle ./bundle \
  --release directory \
  --namespace directory \
  --set auth.existingSecret=ldapium-admin \
  --set replicaCount=3
```

스크립트는 검증 후 각 아카이브를 `docker load`하고 두 이미지 모두 `imagePullPolicy=Never`로 chart를 설치합니다. 아카이브 적재가 실패하면 외부 registry로 조용히 pull하지 않고 pod 기동이 실패합니다. 비밀번호를 `--set`으로 넘기면 프로세스 목록에 보이므로 Secret 파일 방식을 씁니다.

노드가 로컬 daemon을 공유하지 않으면 `ctr -n k8s.io images import`, `crictl`, 또는 아카이브로 채운 로컬 registry로 적재합니다. kind는 `--kind-cluster NAME`으로 처리합니다.

## 4. 업그레이드와 롤백

```bash
scripts/offline-install.sh --bundle ./bundle-<newer> --release directory \
  --namespace directory --upgrade ...
helm rollback directory --namespace directory
```

업그레이드 전에 반드시 백업을 받습니다. 롤백 대상 revision의 이미지는 이전 번들로 이미 노드에 있으므로 네트워크가 필요 없습니다.

0.3.3 이하에서 0.4.1로 올릴 때는 [업그레이드](/oss/ldapium/upgrading) 절차가 필요합니다. multi-provider라면 업그레이드 **전에** `v0.4.0` 또는 `v0.4.1` checkout의 `scripts/replication-sessionlog.sh`로 session log를 이전해야 하고, 번들 구조에는 `scripts/`가 없으므로 checkout을 함께 반입하십시오. standalone을 포함한 모든 기존 볼륨의 ACL 규칙은 별도로 교체합니다. multi-provider는 rollout 내내 쓰기를 멈춘 상태로 두고 앞뒤로 노드를 비교합니다. 0.4.0에서 올리는 multi-provider도 모든 노드가 0.4.1이 될 때까지 쓰기를 멈추고 앞뒤로 비교합니다.

## 5. 취약점 데이터

번들이 고정할 수 없는 유일한 것은 취약점 DB입니다. 프로젝트 CI가 쓰는 Trivy 기준으로, 연결된 장비에서 DB를 받아 옮긴 뒤 폐쇄망에서 `--skip-db-update`로 스캔합니다.

```bash
trivy image --download-db-only --cache-dir ./trivy-cache
tar czf trivy-cache.tar.gz trivy-cache
# 폐쇄망
tar xzf trivy-cache.tar.gz
trivy image --cache-dir ./trivy-cache --skip-db-update --skip-java-db-update \
  --input ./bundle/images/ldapium-amd64.tar.gz
```

DB를 마지막으로 갱신한 날짜를 스캔 결과의 일부로 기록하십시오.

## 6. 머신 bearer 인증을 켠 경우

`MACHINE_AUTH_ENABLED`(기본 꺼짐)를 켜도 인터넷은 필요 없습니다. UI pod가 내부망의 OIDC issuer(Keycloak) discovery 문서와 JWKS에 https로 닿으면 되고, issuer 인증서는 UI 컨테이너의 시스템 trust store가 신뢰하는 CA로 이어져야 합니다. 이 버전에는 추가 CA 번들 설정이 없습니다.

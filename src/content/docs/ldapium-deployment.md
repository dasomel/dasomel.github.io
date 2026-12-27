---
title: "ldapium 배포 가이드"
description: "ldapium v0.4.1의 Kubernetes Helm 및 Docker Compose 배포, TLS·SSO·백업 설정과 설치 검증 점검 목록"
project: ldapium
path: ldapium/deployment
order: 1705
lastModified: 2026-12-28
---

> 기준 버전: ldapium v0.4.1 (2026-12-28 릴리스, OpenLDAP 2.6.16) · 2026-12-28 확인

배포 전에 확인할 항목을 한 페이지로 모은 점검 목록입니다. 각 절차의 자세한 내용은 [설치 및 배포 가이드](/oss/ldapium/getting-started), [운영 및 백업/복구](/oss/ldapium/operations), [에어갭 배포 가이드](/oss/ldapium/air-gap)를 참고하십시오.

## 릴리스 상태

- 프로젝트 README의 상태는 여전히 **prototype**입니다. 작성자 외에는 아직 실행해 본 사람이 없다고 명시되어 있으므로, 설치 결과는 `helm test`로 직접 확인합니다.
- GitHub Release와 GHCR package(서버/UI 이미지, OCI chart)는 `0.1.0`, `0.1.1`, `0.2.0`, `0.2.1`, `0.3.0`, `0.3.1`, `0.3.2`, `0.3.3`, `0.4.0`, `0.4.1`에 대해 존재합니다. 설치할 버전은 `gh attestation verify oci://ghcr.io/dasomel/ldapium:0.4.1 --repo dasomel/ldapium` 같은 명령으로 직접 확인하십시오.
- `release.yml`은 취약점 스캔, rolling 업그레이드/롤백, 백업 복원과 3노드 복원, 머신 bearer 인증·쓰기, 생성된 credential과 API 오류 코드 검사가 해당 commit에서 모두 성공하지 않으면 tag를 거부합니다.

## Kubernetes / Helm

```bash
# 비밀번호는 인자가 아니라 stdin으로 Helm에 전달합니다
printf 'auth:\n  adminPassword: "%s"\n' "$(openssl rand -base64 24)" |
helm install directory oci://ghcr.io/dasomel/charts/ldapium \
  --version 0.4.1 \
  --namespace directory --create-namespace \
  --set 'ldap.rootDN=dc=example\,dc=org' \
  -f -
```

- 관리자 비밀번호에는 기본값이 없습니다. 위처럼 넘긴 비밀번호도 `helm get values`에는 보이므로, 운영에서는 Secret을 직접 만들고 `auth.existingSecret`으로 참조합니다. 다중 provider(`admin`·`prepare` 신원)에서는 비밀번호에 `"`를 쓰지 않습니다(알려진 문제).
- `helm template`, `--dry-run=client`, GitOps 같은 오프라인 렌더는 자격 증명을 명시하지 않으면 실패합니다. 매 렌더마다 다른 비밀번호가 생겨 디렉터리가 잠기는 일을 막기 위한 fail closed 동작입니다.
- 저장소의 chart를 직접 검증하려면 `helm lint charts/ldapium`과 자격 증명을 명시한 `helm template`을 사용합니다.

## HA / Replication

`replicaCount: 3`이면 N-way multi-provider replication이 자동으로 켜지고, StatefulSet ordinal과 headless Service로 peer 목록이 구성됩니다. v0.3.0부터 이미지에 동일 항목 쓰기 경쟁(#432) 수정 패치가 들어가 있고, opt-in `replication.check.divergence.enabled`로 provider 간 발산 감지 CronJob을 켤 수 있습니다(`replication.identity=dedicated` 필요). Active-Standby와 사이트 간 replication은 지원하지 않습니다.

- **새 클러스터는 마지막 노드가 뜬 뒤에야 쓸 수 있습니다.** pod 0(serverID 1)은 peer를 기다리는 동안 Ready지만 bind는 `49`입니다(#528). 뜨지 못하는 pod가 있으면 디렉터리가 만들어지지 않으며, 데이터가 어디에도 없는 새 클러스터에 한해 `confirm-new-cluster`를 씁니다.
- 새 노드는 첫 복사가 끝날 때까지 닫혀 있습니다(#534). `helm install --wait`와 Ready는 완료의 증거가 아니며, base DN 검색이나 `helm test`로 확인합니다.
- 재시작·업그레이드는 쓰기를 중지하고 합니다(#545는 원인 하나만 0.4.1에서 수정, #536 미해결, [문제 해결](/oss/ldapium/troubleshooting)). 0.3.3 이하에서 올리면 [7단계 절차](/oss/ldapium/upgrading)가, 0.4.0 다중 provider에서 올리면 [0.4.0 → 0.4.1 절차](/oss/ldapium/upgrading)가 필요합니다.

## TLS

v0.4.1 기준으로 TLS는 CI에서 end-to-end 검증됩니다. `e2e.yml`의 `tls` job이 단독·3노드 설치에서 엄격한 인증서 검증, `ldaps://` 복제 수렴, 인증서 교체, 2단계 CA 교체를 확인합니다(초기 v0.1.0의 "TLS 미검증" 제한은 더 이상 해당하지 않습니다).

- `tls.enabled=true`, `tls.existingSecret`(키 `tls.crt`, `tls.key`, 선택 `ca.crt`)
- 인증서 갱신은 Secret 갱신 후 rolling restart, CA 교체는 두 단계로 진행합니다.
- 더 강한 정책은 opt-in입니다: `ldap.hardening.requireTls`, `disallowAnonBind`, `requireAuthc`, `networkPolicy.enabled`.

## 관리 UI와 SSO

`ui.enabled=true`로 관리 UI Deployment를 켭니다. 첫 설치에서는 `ui.session.secret`도 지정합니다(README 안내). 기본은 LDAP bind 로그인이고, 선택적 Keycloak OIDC(authorization code + PKCE) SSO를 켜면 UI는 SSO 전용이 됩니다.

SSO 활성화 시:

- 기밀(confidential) client이므로 `ui.sso.existingSecret` 필요
- 관리자 비밀번호와 별도인 `ui.ldapServiceAccount.existingSecret` 필요(chart는 이 계정을 만들지 않음)
- `ui.ldap.userSearchBase`와 `ui.ldap.userSearchFilter` 필요(SSO 사용자의 `preferred_username`을 LDAP `uid`로 조회)
- `ui.sso.callbackOrigins`는 정확한 origin만 허용, wildcard 불가

## Docker Compose

```bash
make local-up
make local-credentials
```

`make local-up`이 `make local-init`을 먼저 실행해 `.env`에 개발용 자격 증명을 생성합니다. LDAP는 `389`, UI는 `8080`으로 노출되며 `ldap-config`/`ldap-data` named volume에 데이터를 유지합니다.

## 설치 검증

```bash
helm test directory --namespace directory --logs
```

base DN 조회, 관리자 bind, 임시 항목 생성/삭제, `memberOf`(memberof overlay), 중복 `uid`/`mail` 거부(unique overlay), 복제 설치의 peer 전파를 확인합니다. v0.4.0부터 `helm test`는 모든 replica에서 base DN이 보일 때까지 기다립니다.

## 백업 / 복원

- Kubernetes: `backup.enabled=true`로 `ldapsearch` 기반 CronJob이 data tree와 `cn=config`를 별도 PVC에 백업합니다(기본 매일, 보존 7일).
- 단독 환경: `./scripts/backup.sh -b dc=example,dc=org -o ./backups`, 검증은 `scripts/verify-backup.sh`, 복원은 오프라인 `scripts/restore.sh`.
- v0.4.0부터 백업 파일은 소유자 전용입니다. 다른 uid로 가져가는 작업이 있으면 조정합니다.
- 복제 환경 복원은 ordinal `-0`에만 복원하고 나머지 ordinal의 PVC를 비운 뒤 syncrepl로 다시 채웁니다. 같은 백업을 모든 replica에 각각 넣으면 안 됩니다.

---
title: "ldapium"
description: "업스트림 OpenLDAP 소스를 직접 빌드하는 Kubernetes 디렉터리 스택 · 서버 · 관리 UI · Helm"
github: "https://github.com/dasomel/ldapium"
tags: ["OpenLDAP", "LDAP", "Kubernetes", "Helm", "Go", "TypeScript", "TLS", "Air-Gap", "SBOM"]
order: 12
type: "own"
featured: true
problem: "기존 OpenLDAP Kubernetes 이미지와 Helm 선택지의 오래된 버전, 비일관적인 패키징, 기본 credential 위험, ARM64/air-gap 지원 부족으로 유지 가능한 표준 배포 경로를 만들기 어려움"
solution: "OpenLDAP 2.6.16을 업스트림 tarball에서 직접 빌드(syncrepl 수정·종료 crash 수정·복제 따라잡기 수정 패치 3건 포함)하고 zero-default-password 원칙, multi-arch 이미지, 관리 UI, Helm, backup/restore, offline bundle, SBOM/provenance를 하나의 프로젝트로 묶음"
---

> 기준 버전: ldapium v0.4.1 (2026-12-28 릴리스, OpenLDAP 2.6.16) · 2026-12-28 확인

## 프로젝트 소개

**ldapium**은 Kubernetes 환경에서 OpenLDAP을 실제 운영 가능한 형태로 패키징하기 위한 프로젝트입니다.

핵심은 LDAP 서버 자체를 새로 만드는 것이 아니라 **OpenLDAP upstream을 신뢰 가능한 방식으로 빌드·배포·운영하는 packaging boundary**를 제공하는 것입니다. 현재 OpenLDAP 2.6.16(업스트림 소스 + 패치 3건) 기반 서버 이미지, 선택형 Web UI, Helm chart, Docker Compose, backup/restore 및 air-gapped 설치 경로를 함께 제공합니다.

현재 상태는 **prototype**입니다. 프로젝트는 초기부터 실제 실행 상태를 기준으로 문서를 작성하고, `helm test`와 CI를 통해 설치 검증을 자동화하는 방향을 취합니다. 최신 릴리스는 **v0.4.1**(2026-12-28)이며, 프로젝트 README 기준으로 두 이미지와 OCI chart의 GitHub Release/GHCR package가 `0.1.0`부터 `0.4.1`까지 10개 버전에 대해 존재합니다.

## 왜 ldapium인가

프로젝트 README에서 확인한 문제는 특정 OpenLDAP 구현의 기능 부족이 아니라 **배포 생태계의 지속가능성**입니다.

- 오래 유지된 이미지가 현대적인 OpenLDAP LTS 버전을 제공하지 않음
- 일부 chart/image의 배포·접근 조건 변화
- ARM64 지원이 일관되지 않음
- sample account가 directory federation 환경에서 실제 사용자처럼 남을 수 있음
- 기본 관리자 비밀번호가 보안 사고의 시작점이 될 수 있음

ldapium은 이 문제를 “새 LDAP 구현”이 아니라 **오래 유지할 수 있는 upstream packaging** 관점에서 해결합니다.

## 구성 요소

| 경로 | 역할 |
|---|---|
| `image/` | OpenLDAP 2.6.16 서버 이미지. upstream source 직접 빌드 + 패치 3건(#432, #539, #545) |
| `ui/` | DIT browser, user/group CRUD, password 관리 UI |
| `charts/ldapium/` | Kubernetes StatefulSet 및 운영 기능을 포함한 Helm chart |
| `scripts/` | local credential, backup, offline bundle 등 운영 도구 |

OpenLDAP 서버는 `back-mdb`를 사용하고 `memberof`, `refint`, `ppolicy`, `unique`, `deref`, `constraint` overlay가 기본으로 켜지며, `syncprov`는 replication을 켤 때 구성됩니다. TLS(OpenSSL)와 Cyrus SASL을 지원합니다. `accesslog`/`auditlog`는 chart의 `audit.*` 값으로 켜고, `dynlist`, `sssvlv`, `nestgroup`, `otp`는 모듈로 들어 있는 opt-in 기능이며, `{ARGON2}` 비밀번호 해시가 기본입니다. TLS 강화 옵션으로 `olcTLSProtocolMin`을 TLS 1.2 이상으로 강제하고 `olcTLSCipherSuite` baseline을 명시적으로 적용하며, 선택적으로 mTLS 기반 SASL EXTERNAL 매핑과 `LDAP_ANONYMOUS_READ_BASE`를 통한 익명 읽기 서브트리 제한을 사용할 수 있습니다.

### 이미지 및 레지스트리

v0.4.1 기준 이미지와 Helm chart입니다(README는 설치할 버전을 attestation 명령 등으로 직접 확인하라고 안내합니다).

- `ghcr.io/dasomel/ldapium:0.4.1` — OpenLDAP 2.6.16 서버 (Go 백엔드가 아닌 C/OpenLDAP 데몬)
- `ghcr.io/dasomel/ldapium-ui:0.4.1` — Go 백엔드 + React 프런트엔드, distroless static 이미지 단일 컨테이너, uid 65532로 실행
- `oci://ghcr.io/dasomel/charts/ldapium` `--version 0.4.1` — Helm chart

두 이미지 모두 `linux/amd64`, `linux/arm64`를 각각 **네이티브 러너**에서 빌드합니다. OpenLDAP의 `configure`가 에뮬레이션에서는 신뢰할 수 없는 런타임 프로브를 사용하기 때문입니다.

### 관리 UI 기능

DIT browser, 사용자/그룹 CRUD, 검색-선택 방식의 그룹 멤버십 관리, 비밀번호 설정 및 self-service 변경, 계정 잠금 해제, 관리자에 의한 계정 잠금(disable), `memberOf` 표시, 페이지네이션 목록, 비밀번호 정책 뷰, `cn=Monitor` 헬스 뷰, 사용자 조직 메타데이터, 운영자 액션 히스토리/모니터 로그 뷰, 인증 없이 조회 가능한 LDAP provider 헬스 엔드포인트를 제공합니다. 모든 요청은 로그인한 사용자로 bind하므로 세션 권한은 디렉터리 ACL이 결정하며 UI 자체는 서비스 계정을 갖지 않습니다(Keycloak SSO 경로와 opt-in 머신 bearer API는 각각 전용 LDAP identity를 사용). 클라이언트 IP 기준 로그인 실패 쓰로틀링, HTTP 응답에서 내부 에러 상세 redaction, DIT 브라우저에서 `userPassword` 값 redaction 등 보안 강화가 적용되어 있습니다. 선택적 Keycloak SSO(OIDC + PKCE)는 realm role로 게이팅되고, 로그인 상태를 시작한 브라우저에 바인딩해 CSRF성 로그인 하이재킹을 방지합니다. 한국어/영어를 모두 지원합니다.

## 보안 기본값

### Zero Default Passwords

서버와 Compose/Helm 모두 기본 관리자 password를 내장하지 않습니다. 지정하지 않으면 새 단독 서버는 첫 기동 시 무작위 값을 볼륨에 생성하고, chart는 실제 `helm install`에서 관리자 Secret을 생성해 upgrade 때 재사용합니다. 클러스터를 읽지 못하는 오프라인 렌더(`helm template`, GitOps)는 자격 증명 없이 실패하며, Kubernetes에서는 `auth.existingSecret`을 통한 주입을 권장합니다.

### No Sample Data

기본 이미지가 예제 사용자나 그룹을 자동 생성하지 않습니다. 필요한 directory content는 명시적으로 LDIF를 주입합니다. 이 선택은 Keycloak 등 identity provider와 federation하는 환경에서 특히 중요합니다.

### TLS

TLS 활성화 시 636 포트에 LDAPS listener를 제공하고 복제도 `ldaps://`로 전환하며, certificate hostname/CA를 엄격하게 검증합니다. 인증서 갱신은 Secret 교체 후 pod rolling restart로 수행하고, CA 교체는 2단계로 진행합니다. 이 경로는 `e2e.yml`의 `tls` job이 단독·3노드 설치에서 검증합니다.

## Kubernetes 아키텍처

<Mermaid chart={`flowchart TB
  CLIENTS["Keycloak · Applications · LDAP Clients"] -->|"LDAP / LDAPS · 389 / 636"| SERVER["ldapium Server\nOpenLDAP 2.6.16\nMDB · TLS · overlays"]
  UI["Optional Management UI"] -.->|"LDAP service"| SERVER
  SERVER -->|"persistent storage"| DATA["LDAP data · cn=config"]`} />

선택적으로 Web UI가 LDAP service를 통해 사용자와 그룹을 관리하며, Keycloak SSO를 사용할 때는 dedicated service account에 역할을 제한하는 구조를 사용할 수 있습니다.

## HA / Replication

`replicaCount`를 1보다 크게 설정하면 N-way multi-provider replication이 자동으로 켜지고 peer 목록도 자동으로 구성됩니다(`replication.enabled`로 명시적으로 켜고 끌 수도 있습니다). 기본 단일 replica는 local 또는 development 환경에 적합하며, replication 환경에서는 TLS와 peer verification, backup/restore 절차를 함께 검토해야 합니다. 여러 노드가 동시에 부팅될 때 각자 base DIT를 따로 만들지 않도록 server ID 1(ordinal 0)만 base DIT를 만들고 나머지는 syncrepl로 채워집니다. v0.4.0부터 server ID 1은 모든 peer가 비어 있다고 확인될 때만 만들기 때문에 새 클러스터는 마지막 노드가 뜬 뒤에야 쓸 수 있고, 새로 만들거나 재구축한 노드는 첫 복사가 끝날 때까지 닫혀 있습니다. v0.3.0부터 이미지에 동일 항목 쓰기 경쟁(#432)을 고치는 syncrepl `retry_diff` 패치가 들어가 있고, opt-in 발산 감지기(`replication.check.divergence.enabled`, 기본 `false`)를 켤 수 있습니다. Active-Standby, Mirror mode, 사이트 간 replication은 지원하지 않습니다(`docs/ha-profile.md` D11·D13).

Helm chart는 StatefulSet 기반으로 replica마다 별도 PVC, headless Service, PodDisruptionBudget, topology spread를 구성합니다. replication 파라미터(`retry`, `interval`, bind DN, 별도 replication Secret)는 chart values로 조정할 수 있습니다.

## Helm 운영

```bash
printf 'auth:\n  adminPassword: "%s"\n' "$(openssl rand -base64 24)" |
helm install directory oci://ghcr.io/dasomel/charts/ldapium \
  --version 0.4.1 \
  --namespace directory --create-namespace \
  --set 'ldap.rootDN=dc=example\,dc=org' \
  -f -

helm test directory --namespace directory --logs
```

`helm test`는 admin bind, scratch entry 생성/삭제, `memberOf`(memberof overlay) 동작, 중복 `uid`/`mail` 거부(unique overlay), replication 환경의 전파 등을 검증하는 설치 후 smoke test 역할을 합니다. `--set`은 쉼표를 값 구분자로 해석하므로 DN의 쉼표는 `\,`로 escape하거나 values 파일에 적습니다(chart README).

### 주요 Helm values

- `auth.adminPassword` / `auth.existingSecret` — 기본값이 없습니다. 둘 다 비어 있으면 실제 `helm install`은 64자 비밀번호를 `<release>-ldapium-admin` Secret에 생성해 재사용하고, `helm template` 같은 오프라인 렌더는 실패합니다(fail closed).
- `tls.enabled` (기본 `false`) — Secret으로 `tls.crt`/`tls.key`/선택적 `ca.crt`를 마운트해 LDAPS와 TLS 기반 replication을 켭니다. v0.4.1 기준 `e2e.yml`의 `tls` job이 단독·3노드 설치에서 인증서 검증, `ldaps://` 복제, 인증서 교체와 2단계 CA 교체를 검증합니다.
- `replication.*` — `retry`, `interval`, replication bind DN, 별도 replication Secret을 설정합니다.
- `seed.enabled` (기본 `false`) — LDIF를 ConfigMap으로 마운트해 최초 부팅 시에만 주입합니다. 프로젝트 원칙상 기본은 항상 off입니다.
- `backup.enabled` — data tree와 `cn=config`를 덤프하는 CronJob을 켜고, retention에 따라 정리하며 각 실행 기록을 `ou=operations`에 남깁니다.
- `ldap.maxOpenFiles` (기본 `4096`) — slapd의 file-descriptor 한도. `values.yaml` 주석에 따르면 fd당 약 680바이트를 예약하므로 런타임 기본값(1048576)은 약 680 MiB의 상주 메모리를 씁니다.
- `ldap.dbMaxSize` — 비워두면 `persistence.data.size`에서 자동 유도됩니다. mdb map 크기 자체는 RSS에 거의 영향을 주지 않는 것으로 확인됐습니다(10GiB→2GiB 변경 시 RSS 변화 1MiB 미만).
- `ldap.uniqueAttributes` (기본 `uid,mail`) — `unique` overlay가 강제하는 속성.
- `ldap.passwordPolicyEnabled` (기본 `true`), `ldap.passwordHash` (기본 `{ARGON2}`).

## Backup / Restore

LDAP 데이터와 `cn=config`를 모두 백업하는 경로를 제공합니다. Kubernetes에서는 chart의 backup CronJob을 사용하고, standalone 환경에서는 `scripts/backup.sh`로 동일한 dump 경로를 사용할 수 있습니다. 두 경로 모두 `ldapsearch`로 운영 속성까지 dump하고, retention에 따라 오래된 백업을 정리하며, 실행 결과를 디렉터리 자체(`ou=operations`)에 기록합니다. `scripts/verify-backup.sh`가 SHA-256 manifest로 백업을 검증하고, `scripts/restore.sh`는 slapd가 멈춘 빈 대상에만 오프라인으로 복원합니다.

복제 환경에서는 ordinal `-0`에만 복원하고 나머지 ordinal의 PVC를 비운 뒤 syncrepl로 다시 채웁니다. RPO는 백업 주기(기본 스케줄이면 최대 24시간)이고, RTO는 `charts/ldapium/README.md`가 kind 클러스터·소수 항목 기준 46초를 하한(floor)으로 제시할 뿐 실제로는 `slapadd` 시간이 지배하므로 자신의 데이터로 다시 측정해야 합니다.

## Air-Gap

ldapium은 image, Helm chart, SBOM, checksum을 `scripts/offline-bundle.sh`로 하나의 offline bundle로 묶습니다. `scripts/offline-install.sh`는 bundle 내용을 검증한 뒤 `imagePullPolicy=Never`로 설치하므로, 파일이 없거나 verification에 실패하면 외부 registry로 조용히 fallback하지 않고 설치가 그대로 실패합니다.

<Mermaid chart={`flowchart TB
  TAG["release tag"] --> ART["images + Helm chart"]
  ART --> EVIDENCE["SBOM + checksums + provenance"]
  EVIDENCE --> BUNDLE["offline bundle"]
  BUNDLE --> VERIFY["verify"]
  VERIFY --> INSTALL["imagePullPolicy=Never install"]`} />

이는 Narwhal의 air-gapped 운영 모델과 연결하기 좋은 특성입니다.

## Supply Chain / Compliance

프로젝트는 Go modules의 checksum verification(`go.sum` 기반 `-mod=readonly`, 변조 탐지 테스트 포함), GitHub Actions SHA pinning, tool 버전 고정(`latest`로 뜨던 항목 중 `syft`는 digest, `govulncheck`는 버전으로 고정), base 이미지 digest pinning, Trivy, CodeQL, license allow-list(`scripts/licenses.sh --check`), SPDX/CycloneDX SBOM, provenance attestation을 release 경계에 포함합니다.

README에 따르면 SPDX/CycloneDX SBOM이 각 GitHub Release에 첨부되고, `supply-chain.yml`이 `manifest.json`과 `SHA256SUMS`를 release에 올립니다. 이미지의 build provenance attestation은 `gh attestation verify oci://ghcr.io/dasomel/ldapium:0.4.1 --repo dasomel/ldapium`으로 검증할 수 있습니다.

특히 OpenLDAP 자체와 프로젝트 원본 코드를 라이선스 관점에서 분리하고, published image의 third-party license inventory와 NOTICE를 별도로 관리합니다.

## 알려진 제한사항

첫 릴리스 v0.1.0의 CHANGELOG가 명시한 제한사항과 v0.4.1 시점의 상태입니다.

- **TLS end-to-end 미검증(v0.1.0)** → 해소. v0.4.1 README 기준 `e2e.yml`이 TLS와 인증서 교체를 검증합니다.
- **업그레이드 경로 없음(v0.1.0)** → 해소. `upgrade-e2e.yml`이 rolling 업그레이드와 롤백(단독/복제)을 검증하며, 0.3.1 → 0.3.2와 0.3.2 → 0.3.3은 설정 변경 없이 이미지/chart 버전만 올리면 됩니다. 0.3.3 → 0.4.0은 [필수 조치](/oss/ldapium/upgrading)가 있고, 0.4.0 → 0.4.1은 다중 provider만 쓰기 중지와 노드 비교가 필요합니다. 2.5.x → 2.6.x와 이미지 다운그레이드는 검증 대상이 아니므로 백업 복원으로 처리합니다.
- **e2e 워크플로가 CI에서 실행된 적 없음(v0.1.0)** → 해소. README 기준 e2e 워크플로는 pull request와 `main` push에서 실제 kind 클러스터를 대상으로 실행됩니다.
- **UI 설정 페이지의 모듈/overlay 목록은 실행 중인 서버가 아니라 `image/Dockerfile`과 수작업으로 동기화된 값입니다(v0.1.0).** v0.4.1에서도 chart가 손으로 맞춘 값을 전달하며, 모듈 목록의 일치는 `scripts/check-modules.sh`가 검사합니다.
- 프로젝트 README의 상태 표기는 여전히 **prototype**이며, 작성자 외에는 아직 실행해 본 사람이 없다고 밝힙니다.

## 현재 상태

최신 릴리스는 **v0.4.1**(2026-12-28)입니다. CHANGELOG 기준 릴리스 이력은 v0.1.0(2026-08-18), v0.1.1(09-24), v0.2.0(10-14), v0.2.1(10-16), v0.3.0(10-18), v0.3.1(11-09), v0.3.2(11-13), v0.3.3(12-15), v0.4.0(12-27), v0.4.1(12-28)입니다.

- **v0.4.1**: 0.4.0의 데이터 안전·보안 패치이며 새 설정은 없고 `appVersion`은 `2.6.16`입니다. 따라잡는 중인 노드가 보내지 않은 항목까지 peer가 받았다고 여기게 하던 문제(#545의 원인 하나, 세 번째 OpenLDAP 패치)와, 첫 복사를 마친 노드가 닫힌 채 멈추던 문제(#552)를 고쳤습니다. Debian `trixie-slim` base를 `faa19aa`로 재고정해 glibc(CVE-2026-136270), zstd(CVE-2026-124851), shadow(CVE-2026-150246) 수정을 반영했고(ldapium에서 도달 가능한 것으로 알려진 것은 없음), 의존성·base 이미지의 보안 업데이트는 7일 대기 없이 반영합니다.
- **v0.4.0**: 보안·데이터 안전 릴리스. 0.3.3에서 올리면 [조치가 필요](/oss/ldapium/upgrading)합니다. 다중 provider의 변경 유실(#524, 기존 클러스터는 업그레이드 전에 `scripts/replication-sessionlog.sh` 이전 필요), 빈 serverID 1이 새 디렉터리를 만들던 문제와 config 볼륨 유실 시 데이터베이스 삭제(#528), 복사 중인 노드로 인한 항목 삭제(#534), 종료 시 slapd crash(#539)를 고쳤습니다. 사용자가 자기 POSIX 신원과 `authzTo`/`authzFrom`을 바꾸지 못하게 했고(기존 볼륨은 ACL 교체 필요), 백업 파일은 소유자 전용이며, syncrepl keepalive와 peer 누락·연결 불가 알림, `openldap_exporter` v2.9.32를 반영했습니다. `appVersion`은 `2.6.16` 그대로입니다.
- **v0.3.3**: 보안·유지보수 릴리스. UI backend에서 도달 가능한 Go 표준 라이브러리 권고 5건을 Go 툴체인(`golang:1.27.5`, `go 1.26.12`)과 `golang.org/x/net` v0.64.0으로 수정하고, 문제 해결·업그레이드 가이드를 추가했습니다. 설정 변경은 없고 `appVersion`은 `2.6.16` 그대로입니다.
- **v0.3.2**: OpenLDAP 2.6.16(이전 2.6.15). 2.6.16의 `syncrepl.c`가 바뀌지 않아 `retry_diff` 패치를 계속 적용하며 업스트림에는 ITS#10664로 보고했습니다. Go 툴체인 보안 수정(`golang:1.27.4`), Debian `trixie-slim` 베이스 재고정, 설정 변경 없음.
- **v0.3.1**: opt-in UI 컨텍스트 경로(`ui.basePath`), Go 툴체인·Echo 보안 수정.
- **v0.3.0**: 두 provider가 같은 항목을 수 ms 안에 쓰면 속성이 지워지거나 `entryCSN`이 빠진 채 복구되지 않던 데이터 손실 race 수정(#432). CHANGELOG 측정값은 Password Modify 경쟁 패치 전 46/3000 → 패치 후 0/3000, 일반 replace 9/8400 → 0/12600 발산. 서버 바이너리는 이때부터 패치된 수정본입니다. opt-in 발산 감지기 추가.
- **v0.2.0**: machine `setPassword`, 사용자/그룹 목록 cursor 페이지네이션 등 호환성에 영향을 주는 변경이 있는 마이너 릴리스(0.x 구간).

**v0.4.1의 미해결 문제**

- 다중 provider 클러스터에서 쓰기 중 노드를 재시작하면 확인된 항목이 조용히 사라지거나([#545](https://github.com/dasomel/ldapium/issues/545)) 삭제한 항목이 되살아날([#536](https://github.com/dasomel/ldapium/issues/536)) 수 있습니다. 0.4.1은 #545의 원인 하나만 고쳤고 이슈는 열려 있습니다([한계](https://github.com/dasomel/ldapium/blob/v0.4.1/docs/changes/issue-545/CHANGE.md#limits)). 재시작 전에 [문제 해결 문서](https://github.com/dasomel/ldapium/blob/v0.4.1/docs/troubleshooting.md#before-you-restart-a-replicated-node)를 확인하세요.
- 세션 로그를 쓰면 따라잡는 중인 노드의 삭제가 peer에 닿지 않을 수 있습니다([#557](https://github.com/dasomel/ldapium/issues/557)).
- serverID가 가장 낮은 노드의 시계를 뒤로 돌리면 그 노드의 쓰기가 유실될 수 있고([#541](https://github.com/dasomel/ldapium/issues/541)), 노드 재시작 중 부모 항목 이름을 바꾸면 자식이 빠질 수 있으며([#542](https://github.com/dasomel/ldapium/issues/542)), 기동 중인 slapd를 멈추면 crash할 수 있습니다([#554](https://github.com/dasomel/ldapium/issues/554)).
- 스트레스 시험에서 발견: `LDAP_WRITE_TIMEOUT`보다 오래 멈춘 consumer가 변경을 못 받을 수 있고([#546](https://github.com/dasomel/ldapium/issues/546)), 삭제와 변경이 겹치면 노드가 영영 다를 수 있습니다([#548](https://github.com/dasomel/ldapium/issues/548)).
- 복제 신원 `admin`·`prepare`에서 큰따옴표(`"`)가 든 관리자·복제 비밀번호는 복제 설정에 잘못 기록됩니다.
- 실패한 LDAP 트랜잭션(RFC 5805)이 다른 노드의 데이터나 그룹 참조를 손상시킬 수 있습니다([#560](https://github.com/dasomel/ldapium/issues/560), 단독 설치 포함). 0.4.1 이하에서는 쓰지 말고, 쓴 적이 있다면 업그레이드 전에 [점검](/oss/ldapium/troubleshooting)하세요. main은 트랜잭션을 거부하도록 바뀌었습니다(미릴리스).

v0.4.1 이후 main에는 노드 간 항목 수가 어긋나면 알리는 `LDAPiumReplicationEntryCountDivergence` 알림(#561)이 미릴리스 상태로 있습니다.

## 상세 기술 문서

| 주제 | 문서 | 내용 |
|---|---|---|
| Overview | [ldapium 개요](/oss/ldapium/overview) | 문제 정의와 packaging 전략 |
| Architecture | [디렉터리 아키텍처](/oss/ldapium/architecture) | server/UI/chart 구조 |
| Getting Started | [설치 가이드](/oss/ldapium/getting-started) | Docker Compose / Helm |
| Air-Gap | [오프라인 배포](/oss/ldapium/air-gap) | bundle / verification / disconnected install |
| Operations | [운영 가이드](/oss/ldapium/operations) | TLS, backup/restore, replication |
| Deployment | [배포 가이드](/oss/ldapium/deployment) | 배포 전 점검 목록 |
| Upgrading | [업그레이드](/oss/ldapium/upgrading) | 절차, 사전 점검, 롤백, 버전별 조치 |
| Troubleshooting | [문제 해결](/oss/ldapium/troubleshooting) | 증상별 원인·확인·조치 |

## 프로젝트 관계

<Mermaid chart={`flowchart TB
  UP["OpenLDAP upstream"] --> LDAP["ldapium"]
  LDAP --> IMG["server image"]
  LDAP --> UI["management UI"]
  LDAP --> HELM["Helm chart"]
  LDAP --> OFFLINE["offline bundle"]
  IMG --> IDP["Narwhal / Kubernetes IDP"]
  UI --> IDP
  HELM --> IDP
  OFFLINE --> IDP
  IDP --> SSO["Keycloak / SSO / Apps"]`} />

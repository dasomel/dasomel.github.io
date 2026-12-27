---
title: 디렉토리 아키텍처
description: OpenLDAP 2.6.16 서버 이미지, 관리 UI, Helm chart의 런타임 경계와 N-way multi-provider HA 구조.
project: ldapium
path: ldapium/architecture
order: 1701
lastModified: 2026-12-28
---

# 디렉토리 아키텍처

> 기준 버전: ldapium v0.4.1 (2026-12-28 릴리스, OpenLDAP 2.6.16) · 2026-12-28 확인

ldapium에서 LDAP 디렉터리는 언제나 기준 저장소(system of record)입니다. 관리 UI와 백업·테스트 작업은 별도의 신원 데이터베이스를 두지 않고 일반 LDAP 인터페이스로 디렉터리에 접근합니다.

## 시스템 구성

<Mermaid chart={`flowchart LR
  C["LDAP clients · IdP · PAM/SSSD"] --> L["OpenLDAP StatefulSet"]
  A["Directory administrator"] --> U["Management UI"]
  U --> L
  J["Backup · restore · helm test"] --> L
  L --> V["Persistent config and data"]
  K["Helm / Kubernetes"] -.->|"manages"| L
  K -.->|"manages"| U
  K -.->|"schedules"| J`} />

| 구성 요소 | 소스 | 역할 |
|---|---|---|
| 서버 이미지 | `image/` | 업스트림 소스로 빌드한 OpenLDAP, overlay, TLS, 기동 시 설정 검증 |
| UI backend | `ui/backend/` | LDAP bind 인증, 디렉터리 작업, 선택적 OIDC, opt-in 머신 bearer |
| UI frontend | `ui/frontend/` | DIT 탐색, 사용자/그룹 관리 |
| Helm chart | `charts/ldapium/` | StatefulSet, Service, Secret, 스토리지, replication, UI, 백업 Job |
| 운영 스크립트 | `scripts/` | 백업, 복원, 폐쇄망 패키징, 검증, 호환성 테스트 |

## 서버 이미지

- **OpenLDAP 2.6.16**을 업스트림 tarball(버전과 sha256 고정)에서 빌드하고 `image/patches/`의 syncrepl `retry_diff` 패치를 `patch --fuzz=0`으로 적용합니다. 버전을 올릴 때 패치가 맞지 않으면 빌드가 실패합니다. v0.3.3부터는 빌드 인자 `APPLY_RETRY_DIFF_PATCH`(기본 `true`)로 적용 여부를 정하며, `false`는 검토된 원본 릴리스 검증용입니다. v0.4.0은 slapd가 종료 중 crash(exit 139)하던 문제를 막는 두 번째 패치 `openldap-2.6.16-its-pool-join.patch`(#539)를 추가했습니다. v0.4.1은 세 번째 패치 `openldap-2.6.16-catch-up-claim.patch`를 추가했습니다. 아직 따라잡는 중인 provider가 보내지 않은 항목까지 peer가 받았다고 여기게 하던 문제(#545의 원인 하나, `syncprov.c`만 수정)를 막으며, 빌드 인자 `APPLY_CATCH_UP_CLAIM_PATCH`(기본 `true`)로 정합니다. 모든 노드에 적용돼야 하고 디스크·전송 형식은 바뀌지 않습니다. v0.4.1은 두 이미지의 Debian `trixie-slim` base도 `faa19aa`로 재고정해 glibc(CVE-2026-136270), zstd(CVE-2026-124851), shadow(CVE-2026-150246) 수정을 가져왔습니다(ldapium에서 도달 가능한 것으로 알려진 것은 없음, #515).
- 백엔드는 `back-mdb`입니다. 첫 부팅 설정은 `cn=config`로만 이루어집니다.
- 기본으로 켜지는 overlay: `memberof`, `refint`, `ppolicy`, `unique`(기본 `uid,mail`), `deref`, `constraint`. `syncprov`는 replication이 켜질 때 구성됩니다.
- `accesslog`/`auditlog`는 chart의 `audit.*` 값으로 켜고, `dynlist`, `sssvlv`, `nestgroup`, `otp`는 모듈로 들어 있지만 opt-in입니다.
- 비밀번호 해시 기본값은 `{ARGON2}`입니다.
- 스키마: `core`, `cosine`, `inetorgperson`, `nis`(RFC 2307)를 기본으로 로드하고, `dynlist`를 켜면 `dyngroup`이 추가됩니다.
- 포트: LDAP 389(StartTLS 포함), `tls.enabled=true`일 때 LDAPS 636. TLS를 켜면 `olcTLSProtocolMin`으로 TLS 1.2 하한이 항상 적용됩니다.

## HA 구조

<Mermaid chart={`flowchart TB
  S["LDAP Service"] --> P1["slapd-0"]
  S --> P2["slapd-1"]
  S --> P3["slapd-2"]
  P1 <--> P2
  P2 <--> P3
  P3 <--> P1
  P1 --> D1["PVC"]
  P2 --> D2["PVC"]
  P3 --> D3["PVC"]`} />

- `replicaCount: 1`은 replication이 꺼진 단독 구성입니다. `replicaCount > 1`이면 N-way multi-provider replication이 자동으로 켜지고, peer 목록은 `replicaCount`와 headless Service로 생성되어 이미지에 전달됩니다. 이미지는 매 기동 시 `cn=config`의 replication 설정을 peer 목록에 맞춰 다시 맞춥니다.
- 모든 노드가 쓰기를 받고 같은 항목 충돌은 CSN 기준 last-writer-wins로 정리됩니다. 쿼럼이나 강한 일관성은 제공하지 않습니다.
- base DIT는 server ID 1(ordinal 0)만 만듭니다. v0.4.0부터는 모든 peer가 비어 있다고 확인될 때만 만들고, 데이터가 있는 peer에는 합류하며, 그 밖에는 기다립니다. 따라서 새 클러스터는 마지막 노드가 뜬 뒤에야 디렉터리를 갖습니다(#528).
- 디렉터리를 만들지 않는 노드(새로 만들거나 재구축한 노드)는 완전한 사본을 받을 때까지 닫혀 있어 클라이언트를 받지 않고 아무에게도 복제하지 않습니다(#534).
- config 볼륨을 잃어도 data 볼륨의 데이터베이스를 지우지 않으며, 단독·server ID 1은 그런 기동을 거부합니다(#528).
- 새 클러스터는 syncprov 세션 로그를 만들지 않아 돌아온 provider가 전체 refresh를 합니다. 0.3.3 이하로 만든 클러스터는 [이전](/oss/ldapium/upgrading)이 필요합니다(#524). `olcSyncrepl`에는 `keepalive=10:3:5`가 들어갑니다.
- 미해결: 쓰기 중 재시작의 항목 유실·부활(#545는 원인 하나만 0.4.1에서 수정, #536) 등은 [문제 해결](/oss/ldapium/troubleshooting)에 있습니다.
- `replicaCount > 1`일 때만 PodDisruptionBudget과 topologySpreadConstraints가 렌더됩니다.
- 지원하지 않는 토폴로지(HA 프로필 결정 D11, D13): Active-Standby, Mirror mode, provider/consumer 단일 writer, 사이트 간(WAN) replication. 사이트 간 DR은 백업 전송 후 오프라인 복원으로 처리합니다.

### 쓰기 경쟁 수정과 발산 감지기

OpenLDAP 2.6.15의 syncrepl `retry_diff` 결함 때문에 두 provider가 같은 항목을 수 밀리초 안에 쓰면 먼저 쓴 CSN 쪽 노드에서 속성이 지워지거나 `entryCSN`/`modifyTimestamp`가 빠진 채 복구되지 않을 수 있었습니다(#432). v0.3.0부터 이미지가 이 패치를 포함하며, CHANGELOG의 측정값은 Password Modify 경쟁이 패치 전 46/3000에서 패치 후 0/3000, 일반 replace가 패치 전 9/8400에서 패치 후 0/12600 발산입니다. 2.6.16에서 `syncrepl.c`가 바뀌지 않아 패치는 계속 적용되며, 업스트림에는 ITS#10664로 보고되어 있습니다.

안전망으로 opt-in 발산 감지기(`replication.check.divergence.enabled`, 기본 `false`)가 있습니다. 복제 점검 CronJob이 최근 변경 항목을 provider끼리 비교하고, 실제 발산이면 job이 실패해 `LDAPiumReplicationCheckFailed` 알림이 발생합니다. 이 CronJob은 `replication.identity=dedicated`에서만 렌더되며, 전환 절차는 [운영 및 백업/복구](/oss/ldapium/operations)에 있습니다.

## 신원과 신뢰 경계

- 디렉터리 비밀번호와 UI 세션 시크릿은 기본값으로 내장되지 않습니다.
- 관리자 인증의 기본 경로는 LDAP bind입니다. 선택적 Keycloak 로그인은 role로 제한되고 전용 LDAP 서비스 계정을 씁니다.
- replication은 기본적으로 관리자 DN으로 bind합니다. opt-in `dedicated` 모드는 검증된 LDAPS 위에서 읽기 전용 `cn=replicator` identity를 사용합니다.
- TLS 자료는 Secret으로 공급하며, 갱신 후에는 rolling restart가 필요합니다.
- 저장 시 암호화는 스토리지/플랫폼 경계의 책임입니다.

## Helm과 Compose의 차이

두 경로 모두 같은 서버·UI 이미지를 사용합니다. Kubernetes는 StatefulSet identity, 영구 볼륨, health probe(ldapi 소켓의 `ldapwhoami`), replication 자동 구성, CronJob 백업을 더합니다. Compose는 단일 노드 개발·단독 실행 프로필이며 Kubernetes의 HA나 스케줄링 동작을 흉내 내지 않습니다.

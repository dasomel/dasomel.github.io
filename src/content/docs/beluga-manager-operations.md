---
title: 배포 및 운영
description: v0.3.0의 Manager 클러스터 배포 — beluga-platform 차트 구성, manager-db와 백업, 읽기 신원, 업그레이드 주의, Secret, 끄는 방법과 라이브 테스트.
project: Beluga
path: beluga/manager-operations
order: 1508
lastModified: 2026-12-28
---

# 배포 및 운영

> 기준 버전: Beluga v0.3.0 (2026-12-28 릴리스) · 2026-12-28 확인

v0.1.0까지 Manager에는 클러스터 배포 차트가 없었습니다. v0.2.0부터는 별도 차트 없이 `beluga-platform` 차트(`manager.yaml`, `manager-db.yaml`, `manager-db-backup.yaml`, `manager-live-reader.yaml`)가 `platform-system` 네임스페이스에 Manager를 배포합니다. Argo CD가 플랫폼의 나머지와 함께 동기화합니다.

## 구성 요소

| 리소스 | 내용 |
|---|---|
| Deployment `manager-domain-api` | GHCR 이미지를 digest로 고정. `/api/v1/health`로 readiness·liveness 확인. 내부 CA를 `NODE_EXTRA_CA_CERTS`로 추가 |
| Deployment `manager-web` | nginx 비특권 실행, read-only 루트. ConfigMap `manager-web-config`로 OIDC issuer와 클라이언트 `beluga-manager` 전달. CSP `connect-src`는 자기 origin과 `sso` 호스트만 허용 |
| APISIX 라우트 `manager` | `manager.<baseDomain>`의 `/api/*`는 domain-api, 나머지는 web. 두 경로 모두 `limit-req`(API 20 rps·burst 40, web 50 rps·burst 100) |
| CNPG `manager-db` | 인스턴스 1개, PostgreSQL 18.7, TLS. hook Job이 `files/manager-db/migrations/`를 owner 롤로 적용하고 Manager는 writer 롤로만 접속. Barman Cloud Plugin으로 `beluga-manager-db-backups` 버킷에 WAL과 매일 02:30 base backup(보존 30일, `managerDb.backup.enabled`) |
| RBAC | 데이터 네임스페이스 4개의 Role `manager-live-reader`(목록 조회와 이름을 지정한 get), `platform-system`의 같은 이름 Role(`grafana`·`victoria-metrics` get만), `argocd`의 `manager-argocd-app-reader`(`beluga-platform`/`beluga-data` Application get만) |

이미지 digest의 단일 원천은 `VERSIONS.md`입니다. v0.3.0은 domain-api에 main `08eb92b`, web에 main `a107bb7` 빌드를 씁니다. web 액세스 로그는 쿼리 문자열과 Referer를 남기지 않지만 nginx 오류 로그에는 요청 라인이 남을 수 있습니다.

## 업그레이드 주의

- **PostgreSQL 17 → 18은 제자리 업그레이드가 안 됩니다.** `manager-db`와 `postgres-main`은 17 데이터로 18.7을 시작할 수 없습니다. 필요한 데이터가 있는 클러스터에 v0.3.0을 동기화하지 말고, 재구축하거나 직접 덤프·복원합니다. 마이그레이션 런북은 없고 제자리 업그레이드는 시험하지 않았습니다.
- 재구축하지 않는 클러스터는 동기화 전에 Secret을 만듭니다. `keycloak-manager-quality-reader-secret`과 `keycloak-manager-query-history-secret`은 부트스트랩 전체를 다시 실행해 만듭니다. 품질 리더 Secret이 없으면 새 Manager 파드가 뜨지 못하고 `beluga-platform` 동기화가 거기서 멈춥니다(또는 `managerQualityReader.enabled: false`).
- 감사 DB 백업에는 `scripts/gitops/install-barman-cloud-plugin.sh`와 `01-argocd-bootstrap.sh --manager-db-secrets-only`, 경보 수신에는 `--alert-receiver-secrets-only`가 먼저 필요합니다.

## 인증 경계

게이트웨이 OIDC를 붙이지 않습니다(`sso.yaml`의 `manager`는 `app-oidc`). SPA가 Keycloak PKCE로 로그인하고 domain-api가 Bearer JWT를 검증하며, 인가는 `groups` 클레임의 `admins`로 합니다. `NODE_ENV=production`이므로 인증을 끈 상태로는 뜨지 않습니다.

## Secret과 자격 증명

- `manager-db-owner`, `manager-db-writer`: 부트스트랩(`scripts/gitops/01-argocd-bootstrap.sh`, `--manager-db-secrets-only`로 이것만 다시 만들 수 있음)이 생성합니다. Git과 렌더 값에는 비밀번호가 없습니다.
- `keycloak-manager-catalog-reader-secret`: Lakekeeper 이름 조회 전용 클라이언트의 secret입니다. 자격 증명은 domain-api 안에만 있고 UI로 가지 않습니다.
- `keycloak-manager-query-history-secret`: Trino 쿼리 이력 전용 신원 `manager-query-history`.
- `keycloak-manager-quality-reader-secret`: 신원 `svc-manager-quality-reader`(LDAP 그룹 `quality_readers`)용. `gold_shop.dbt_run_audit`만 조회할 수 있습니다. LDAP 항목과 OPA 규칙은 항상 배포되고 Keycloak 클라이언트는 `managerQualityReader.enabled`일 때만 생깁니다.
- `alertmanager-portal-receiver`(`url`, `token`): Alertmanager와 Manager가 공유하는 수신 토큰.
- `manager-db-backup-s3-credential`: 백업 버킷 전용 S3 자격 증명.
- `manager-github-app`(`app-id`, `installation-id`, `private-key.pem`): **소유자가 직접 만드는** Secret이며 부트스트랩이 만들지 않습니다. 없으면 SSO 변경 쓰기가 503(`GIT_WRITER_UNCONFIGURED`)이고 reconciler도 돌지 않습니다. GitHub App 권한은 Contents·Pull requests 쓰기와 Metadata 읽기이고, 병합 호출은 없습니다.

## 끄는 방법

| 기능 | 끄는 방법 | 결과 |
|---|---|---|
| Flink 파이프라인 | `BELUGA_FLINK_REST_URL` 제거 | 파이프라인이 fixture로 돌아감 |
| Lakekeeper 데이터 자산 | 두 차트에서 `managerCatalogReader.enabled: false` | 데이터 자산이 fixture로 돌아감. 품질 표시는 Lakekeeper가 필요하므로 함께 꺼야 함 |
| dbt 검사 결과 | `managerQualityReader.enabled: false` | 카탈로그에 품질 영역이 없음 |
| Trino 쿼리 이력 | `managerQueryHistory.enabled: false` | 이력 API가 503 |
| 경보 수신 | `observability.alertmanager.portal.enabled: false` | Manager로 경보를 보내지 않음 |
| SQL 편집기 링크 | `BELUGA_SQL_EDITOR_URL`·`DB_ID` 제거 | SQL Lab 버튼이 없음 |
| Kubernetes 실상태 | `KUBE_API_*`와 `manager-live-reader` 바인딩 제거 | 서비스·이벤트·리소스가 fixture로 돌아감 |
| SSO 변경 쓰기 | `SSO_WRITE_ENABLED` 제거 또는 GitHub App Secret 없음 | 읽기 전용 SSO 화면만 남음 |

## 알려진 한계 (v0.3.0)

- `platform-system`은 default-deny NetworkPolicy 아래에 있습니다. domain-api의 egress는 DNS, `manager-db` 5432, 게이트웨이 443(Keycloak JWKS), Flink 8081, 기능별 Keycloak 8080·Lakekeeper 8181·Trino 8443, Kubernetes API와 `api.github.com` 443(CiliumNetworkPolicy)만 허용합니다. 비 Cilium 클러스터에서 `platformSystem.ciliumPolicies: false`로 두면 default-deny를 포함한 이 파일의 정책 전체가 빠집니다.
- 백업은 클러스터 안의 SeaweedFS에 있고 노드 밖 사본도 클러스터 안입니다. 삭제를 따라가므로 삭제 보호나 클러스터 밖 백업이 아닙니다.
- Trino 쿼리 이력은 Manager 신원의 쿼리만 보여 거의 비어 있습니다. 데이터 자산의 노드 단위 인가 필터링은 없습니다.
- GitHub 쪽 브랜치 보호 ruleset 설정은 소유자 작업으로 남아 있습니다.
- 라이브 증거는 32 GB 프로필 Vagrant 실습 환경 한 대뿐입니다. `tests/25`의 PR 단계(GitHub App Secret 없음), 수동 UI 호환성 확인, 업그레이드·롤백·부하 시험은 실행하지 않았습니다.

## 라이브 테스트

| 테스트 | 확인 내용 |
|---|---|
| `tests/23-manager-audit-db.sh` | 감사 DB와 롤 권한 |
| `tests/24-manager-sso-change.sh` | SSO 변경 미리보기·제출 |
| `tests/25-manager-sso-github.sh` | GitHub PR 생성·재생·취소 (`--create-pr`을 주고 Secret이 있을 때만, 아니면 해당 단계 건너뜀) |
| `tests/30-manager-lakekeeper-assets.sh` | Lakekeeper 데이터 자산 (`MANAGER_LAKEKEEPER_LIVE=1` 필요) |
| `tests/53-manager-quality-reader.sh` | 읽기 전용. 품질 리더가 `dbt_run_audit`만 조회하고 나머지는 `PERMISSION_DENIED` (꺼져 있으면 SKIP) |

정적 계약은 `scripts/ci/check-manager-db.py`, `check-manager-github.py`와 `tests/test_manager_live_rbac.py`, `test_manager_catalog_reader_render.py`가 검사합니다.

---
title: 배포 및 운영
description: v0.2.0의 Manager 클러스터 배포 — beluga-platform 차트 구성, 감사 DB, 읽기 권한, GitHub App Secret, 끄는 방법과 라이브 테스트.
project: Beluga
path: beluga/manager-operations
order: 1508
lastModified: 2026-12-27
---

# 배포 및 운영

> 기준 버전: Beluga v0.2.0 (2026-11-14 릴리스) · 2026-12-27 확인

v0.1.0까지 Manager에는 클러스터 배포 차트가 없었습니다. v0.2.0에서는 별도 차트를 만들지 않고 `beluga-platform` 차트(`manager.yaml`, `manager-db.yaml`, `manager-live-reader.yaml`)가 `platform-system` 네임스페이스에 Manager를 배포합니다. Argo CD가 플랫폼의 나머지와 함께 동기화합니다.

## 구성 요소

| 리소스 | 내용 |
|---|---|
| Deployment `manager-domain-api` | GHCR 이미지를 digest로 고정. `/api/v1/health`로 readiness·liveness 확인. 내부 CA를 `NODE_EXTRA_CA_CERTS`로 추가 |
| Deployment `manager-web` | nginx 비특권 실행, read-only 루트. ConfigMap `manager-web-config`로 OIDC issuer와 클라이언트 `beluga-manager` 전달. CSP `connect-src`는 자기 origin과 `sso` 호스트만 허용 |
| APISIX 라우트 `manager` | `manager.<baseDomain>`의 `/api/*`는 domain-api, 나머지는 web. 두 경로 모두 `limit-req`(API 20 rps·burst 40, web 50 rps·burst 100) |
| CNPG `manager-db` | 인스턴스 1개, PostgreSQL 17.6, TLS. hook Job이 `files/manager-db/migrations/`를 owner 롤로 적용하고 Manager는 writer 롤로만 접속 |
| RBAC | 데이터 네임스페이스 4개의 Role `manager-live-reader`(목록 조회와 이름을 지정한 get), `platform-system`의 같은 이름 Role(`grafana`·`victoria-metrics` get만), `argocd`의 `manager-argocd-app-reader`(`beluga-platform`/`beluga-data` Application get만) |

이미지 digest의 단일 원천은 `VERSIONS.md`입니다. v0.2.0은 main `492b7ef`에서 빌드한 이미지를 씁니다.

## 인증 경계

게이트웨이 OIDC를 붙이지 않습니다(`sso.yaml`의 `manager`는 `app-oidc`). SPA가 Keycloak PKCE로 로그인하고 domain-api가 Bearer JWT를 검증하며, 인가는 `groups` 클레임의 `admins`로 합니다. `NODE_ENV=production`이므로 인증을 끈 상태로는 뜨지 않습니다.

## Secret과 자격 증명

- `manager-db-owner`, `manager-db-writer`: 부트스트랩(`scripts/gitops/01-argocd-bootstrap.sh`, `--manager-db-secrets-only`로 이것만 다시 만들 수 있음)이 생성합니다. Git과 렌더 값에는 비밀번호가 없습니다.
- `keycloak-manager-catalog-reader-secret`: Lakekeeper 이름 조회 전용 클라이언트의 secret입니다. 자격 증명은 domain-api 안에만 있고 UI로 가지 않습니다.
- `manager-github-app`(`app-id`, `installation-id`, `private-key.pem`): **소유자가 직접 만드는** Secret이며 부트스트랩이 만들지 않습니다. 없으면 SSO 변경 쓰기가 503(`GIT_WRITER_UNCONFIGURED`)이고 reconciler도 돌지 않습니다. GitHub App 권한은 Contents·Pull requests 쓰기와 Metadata 읽기이고, 병합 호출은 없습니다.

## 끄는 방법

| 기능 | 끄는 방법 | 결과 |
|---|---|---|
| Flink 파이프라인 | `BELUGA_FLINK_REST_URL` 제거 | 파이프라인이 fixture로 돌아감 |
| Lakekeeper 데이터 자산 | 두 차트에서 `managerCatalogReader.enabled: false` | 데이터 자산이 fixture로 돌아감 |
| Kubernetes 실상태 | `KUBE_API_*`와 `manager-live-reader` 바인딩 제거 | 서비스·이벤트·리소스가 fixture로 돌아감 |
| SSO 변경 쓰기 | `SSO_WRITE_ENABLED` 제거 또는 GitHub App Secret 없음 | 읽기 전용 SSO 화면만 남음 |

## 알려진 한계 (v0.2.0)

- `platform-system`에는 default-deny NetworkPolicy가 없어 domain-api의 GitHub API, Keycloak JWKS, Kubernetes API 접근이 별도 허용 없이 열려 있습니다. 나중에 default-deny를 도입하면 이 경로를 같이 허용해야 합니다(main에는 이후 추가됨, 미릴리스).
- 감사 DB 백업(barman)은 아직 없습니다.
- Trino 쿼리 이력은 클러스터에서 꺼져 있습니다.
- GitHub 쪽 브랜치 보호 ruleset 설정은 소유자 작업으로 남아 있습니다.

## 라이브 테스트

| 테스트 | 확인 내용 |
|---|---|
| `tests/23-manager-audit-db.sh` | 감사 DB와 롤 권한 |
| `tests/24-manager-sso-change.sh` | SSO 변경 미리보기·제출 |
| `tests/25-manager-sso-github.sh` | GitHub PR 생성·재생·취소 (`--create-pr`을 주고 Secret이 있을 때만, 아니면 해당 단계 건너뜀) |
| `tests/30-manager-lakekeeper-assets.sh` | Lakekeeper 데이터 자산 (`MANAGER_LAKEKEEPER_LIVE=1` 필요) |

정적 계약은 `scripts/ci/check-manager-db.py`, `check-manager-github.py`와 `tests/test_manager_live_rbac.py`, `test_manager_catalog_reader_render.py`가 검사합니다.

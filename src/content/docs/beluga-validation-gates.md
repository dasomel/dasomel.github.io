---
title: 검증·보안 게이트
description: make validate가 묶는 정적 검사, 라이브 테스트 01~31의 구성, GitHub Actions 워크플로와 보안 게이트 G1~G24, 라이선스 정책과 네트워크 정책 범위.
project: Beluga
path: beluga/validation-gates
order: 1513
lastModified: 2026-12-27
---

# 검증·보안 게이트

> 기준 버전: Beluga v0.2.0 (2026-11-14 릴리스) · 2026-12-27 확인

Beluga는 검증을 세 단계로 나눕니다. 렌더와 정적 계약(`make validate`), 실상태 조회(`make test`), 그리고 PR·릴리스에서 강제하는 CI 게이트입니다. 앞의 것이 통과했다고 뒤의 것을 증명한 것으로 보지 않는 것이 저장소의 원칙입니다.

## make validate

클러스터 없이 실행되고, CI `validate` 잡이 같은 타깃을 돌립니다. v0.2.0의 검사를 영역별로 묶으면 다음과 같습니다.

| 영역 | 검사 |
|---|---|
| 렌더 | 두 차트 `helm template`, `policies/`·`gitops/apps`·`gitops/values` YAML 문법, 렌더된 Job 셸 문법(OpenFGA 켜짐·꺼짐) |
| 인증·인가 계약 | Lakekeeper 인가 렌더(15), Flink signer 토큰 교환 렌더(17), OpenMetadata OIDC 렌더(21), 평문 identity 엔드포인트 금지(11), 게이트웨이 SSO 정합(`check-gateway-sso.py`), ROPC 금지(`check-identity-bootstrap-ropc.py`), 정책 컴파일러 seam(14) |
| 프로파일·오버레이 | `BELUGA_PROFILE` 검증(18), Kakao 오버레이(19), 프로파일 GitOps(26), 프로파일별 선언 사이징 |
| 공급망 | `VERSIONS.md`와 렌더 이미지 태그 일치, 불변 태그(태그 고정 또는 digest), 차트·이미지 핀 래칫, 업스트림 아티팩트 SHA-256 고정, 의존성 해시, NOTICE 일치, 라이선스 정책과 라이선스 변경 리뷰 |
| 보안 기준선 | 렌더 매니페스트 Kubernetes 보안 기준선 래칫, NetworkPolicy 커버리지 래칫, 인증서 인벤토리와 갱신 정책, Kafka 리스너 보안, APISIX 라우트 rate limit·요청 크기 제한, 외부 엔드포인트 인벤토리, 보안 통제-증적 맵 |
| 데이터 | 데이터 표준, ODCS 계약, 컬럼 lineage, 소스 등록, API 계약 드리프트, CDC 슬롯 WAL 설정([데이터 거버넌스](/oss/beluga/data-governance)) |
| 운영 | CNPG 백업 설정, SeaweedFS 볼륨 한도, 경보 파이프라인, hook revision, Flink SQL 멱등(13), 자산 인벤토리 드리프트, `run-all.sh` 완전성, Makefile과 문서화된 CI 단계 일치 |
| Manager | 감사 DB 렌더(`check-manager-db.py`), GitHub writer·Argo CD reader 렌더(`check-manager-github.py`), live RBAC가 워크로드 어댑터 대상과 맞는지, 카탈로그 reader 렌더 |
| 회귀 테스트 | QA 보고서 생성기, 라이브 drift 오프라인 단위 테스트, 릴리스 라이선스 인벤토리, 라이브 테스트 fail-closed 이식성, 릴리스 증적 번들과 dry-run |

라이선스 변경 검사는 `LICENSE_BASE_REF`를 주면 그 기준 대비로 봅니다. "래칫"은 기존 위반을 기준선 파일에 고정해 두고 새 위반이나 이미 사라진 기준선 항목을 실패시키는 방식입니다.

## 라이브 테스트 (make test)

`tests/run-all.sh`가 01부터 31까지 순서대로 실행합니다. 일부는 정적 검사라 클러스터 없이도 돌지만 묶음 자체는 라이브 클러스터를 전제합니다.

| 번호 | 확인 |
|---|---|
| 01–05 | 클러스터 상태, Kafka·CDC 수집, Flink → Iceberg, Trino 조회, Airflow·Superset |
| 06–07 | 신규 테이블 기본 거부, Trino OPA default-deny 라이브 회귀 |
| 08–10 | APISIX Admin API 네트워크 제한, SeaweedFS S3 인증·인가, SSO·identity 경계 TLS |
| 11–13 | 평문 identity 엔드포인트(정적), 게이트웨이 라우트 상태 정합, Flink SQL 멱등 |
| 14–19 | 정책 컴파일러 seam, Lakekeeper 인가 렌더, lakehouse default-deny 집행, Flink signer, 프로파일, Kakao 오버레이 |
| 20–22 | 게이트웨이 SSO·OIDC, OpenMetadata 인증 렌더, SSO 로그인 E2E |
| 23–26 | Manager 감사 DB, SSO 변경, GitHub PR, 프로파일 GitOps |
| 27–31 | dbt(`DBT_RUN_ID`), Iceberg 유지보수(`MAINT_RUN_ID`), CDC 슬롯 WAL, Manager Lakekeeper 자산(`MANAGER_LAKEKEEPER_LIVE=1`), 경보 파이프라인 |

`EXPECTED_NODES`(기본 4)로 기대 노드 수를 바꿀 수 있습니다. 단일 노드 환경은 `EXPECTED_NODES=1 make test`입니다.

## GitHub Actions 워크플로

| 워크플로 | 트리거 | 내용 |
|---|---|---|
| `ci.yml` | push, PR | `dbt`(fixture 빌드·게시 게이트), `lint`, `validate` |
| `sast.yml` | push, PR | 배포되는 모든 values 조합의 렌더 매니페스트에 Trivy IaC 스캔(CRITICAL·HIGH 차단, HIGH 부채 래칫), 저장소 전체 Trivy secret 스캔 |
| `supply-chain.yml` | push, PR | dependabot 설정·`VERSIONS.md` 존재, 차트에 떠다니는 이미지 태그 금지, Actions의 커밋 SHA 고정 |
| `operations-agent-security.yml` | push, PR | Operations Agent 정책·실행 경계 |
| `manager-ci.yml`, `manager-images.yml` | `manager/**` 변경 | Manager 타입체크·테스트·빌드, amd64/arm64 이미지 빌드와 main 병합 시 GHCR 게시 |
| `flink-image.yml`, `dbt-image.yml` | push, PR, 수동 | Beluga Flink·dbt 이미지 빌드와 게시 |
| `docs-check.yml` | push, PR | 루트 사용자 문서의 영문·한글 쌍, `docs/adr/` ADR의 쌍과 색인 |
| `release.yml` | SemVer 태그 push | 릴리스 게이트 후 증적 번들과 provenance |

## 보안 게이트 G1~G24

저장소 `docs/security-gates.md`는 각 통제를 실행 위치와 차단 여부로 정리합니다. 요약은 다음과 같습니다.

| 게이트 | 내용 |
|---|---|
| G1–G3 | 렌더 매니페스트 IaC 오설정 CRITICAL·HIGH, HIGH 부채 래칫 |
| G4 | 저장소 secret 스캔(HIGH·CRITICAL) |
| G5 | shellcheck, `helm lint` |
| G6 | runAsNonRoot, 권한 상승, read-only 루트, seccomp, capability drop, privileged·host*·hostPath 기준선 래칫 |
| G7 | 워크로드 네임스페이스마다 실제 default-deny ingress 정책(기준선 6개 네임스페이스 제외), 커버된 네임스페이스는 default-deny egress 필수 |
| G8–G9 | TLS 인증서 인벤토리, Kafka 리스너 TLS·인증(알려진 평문·익명 리스너 2개 고정) |
| G10 | 외부 노출 APISIX 라우트 rate limit, 게이트웨이 전역 요청 본문 상한 |
| G11–G14 | identity 부트스트랩 위생, 평문 identity 엔드포인트, 인가 렌더 계약, 정책 컴파일러 seam |
| G15–G17 | 이미지 태그 불변성과 핀, 공급망 워크플로, 의존성 업데이트 자동화(github-actions 생태계, 주 1회) |
| G18 | 라이선스·NOTICE 준수 |
| G19–G22 | 외부 엔드포인트 래칫, 백업·데이터 표준, Operations Agent 경계, 통제-증적 맵 일관성 |
| G23 | 병합 전 작성자가 아닌 리뷰어의 `independent-review` 커밋 상태 |
| G24 | 릴리스 게이트: main의 태그 커밋, 그 커밋의 최신 `sast.yml` push 실행 성공, `make lint`·`make validate`, 증적 번들 생성·검증·provenance |

## 라이선스 정책

`policies/license-policy.yaml`의 승인 목록은 Apache-2.0, PostgreSQL License, OpenLDAP Public License 2.8, curl License, PSF License 2.0, AGPL-3.0입니다. AGPL-3.0은 Grafana에만 승인된 예외이며, 컴포넌트와 새 라이선스 쌍마다 승인자·사유가 있는 `license_change_reviews` 항목이 있어야 `check-license-change.py`를 통과합니다.

## 네트워크 정책 범위 (v0.2.0)

v0.2.0에서 네임스페이스 전체 default-deny(ingress·egress)가 있는 곳은 `governance`, `lakehouse`, `storage`입니다. `lakehouse`는 클러스터 DNS와 Lakekeeper ingress·egress, migrate·bootstrap Job egress를 따로 허용하고, `tests/16`이 집행을 라이브로 확인합니다. 그 밖에 OpenFGA, `manager-db`, 관측성 컴포넌트에 개별 NetworkPolicy가 있습니다. 나머지 네임스페이스는 G7 기준선에 들어 있으며, 범위를 넓히는 작업은 v0.2.0 이후 main에 있습니다.

APISIX 게이트웨이의 전역 요청 본문 상한은 `client_max_body_size: 50m`이고, Manager(API 20 rps·burst 40, web 50 rps·burst 100)와 Grafana(50 rps·burst 100) 라우트에 `limit-req`가 있습니다.

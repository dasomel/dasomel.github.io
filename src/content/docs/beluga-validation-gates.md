---
title: 검증·보안 게이트
description: make validate가 묶는 정적 검사, 라이브 테스트 01~56의 구성, GitHub Actions 워크플로와 보안 게이트 G1~G29, 라이선스 정책과 네트워크 정책 범위.
project: Beluga
path: beluga/validation-gates
order: 1513
lastModified: 2026-12-28
---

# 검증·보안 게이트

> 기준 버전: Beluga v0.3.0 (2026-12-28 릴리스) · 2026-12-28 확인

Beluga는 검증을 세 단계로 나눕니다. 렌더와 정적 계약(`make validate`), 실상태 조회(`make test`), 그리고 PR·릴리스에서 강제하는 CI 게이트입니다. 앞의 것이 통과했다고 뒤의 것을 증명한 것으로 보지 않는 것이 저장소의 원칙입니다.

## make validate

클러스터 없이 실행됩니다. CI `validate` 잡은 같은 검사 목록을 병렬로 돌리는 `make validate-parallel`을 씁니다. v0.3.0의 검사를 영역별로 묶으면 다음과 같습니다.

| 영역 | 검사 |
|---|---|
| 렌더 | 두 차트 `helm template`, `policies/`·`gitops/apps`·`gitops/values` YAML 문법, 렌더된 Job 셸 문법(OpenFGA 켜짐·꺼짐) |
| 인증·인가 계약 | Lakekeeper 인가 렌더(15), Flink signer 토큰 교환 렌더(17), OpenMetadata OIDC 렌더(21), 평문 identity 엔드포인트 금지(11), 게이트웨이 SSO 정합(`check-gateway-sso.py`), ROPC 금지(`check-identity-bootstrap-ropc.py`), 정책 컴파일러 seam(14) |
| 프로파일·오버레이 | `BELUGA_PROFILE` 검증(18), Kakao 오버레이(19), 프로파일 GitOps(26), 프로파일별 선언 사이징 |
| 공급망 | `VERSIONS.md`와 렌더 이미지 태그·digest 일치, 불변 태그, 차트·이미지·Dockerfile 베이스·부트스트랩 이미지 digest 잠금, helm 값 재정의 잠금, 업스트림 아티팩트 SHA-256 고정, Vagrant 박스 고정, 의존성 해시·격리 목록, NOTICE 일치, 라이선스 정책과 라이선스 변경 리뷰 |
| 보안 기준선 | 렌더 매니페스트 Kubernetes 보안 기준선 래칫, NetworkPolicy 커버리지 래칫, 네임스페이스별 netpol 렌더 테스트, 인증서 인벤토리와 갱신 정책, Kafka 리스너 보안, APISIX 라우트 rate limit·요청 크기 제한, 액세스 로그 형식, 감사 로깅 통제, 프로세스 인자의 비밀, 보안 예외 등록부, 외부 엔드포인트 인벤토리, 통제-증적 맵 |
| 데이터 | 데이터 표준, ODCS 계약, 컬럼 lineage(dbt 포함)와 민감도 전파, 거버넌스 보고서, dbt 소스 드리프트, 소스 등록, API 계약 드리프트, 수집 대사·외부 API 추출기 fixture, CDC 슬롯 WAL 설정([데이터 거버넌스](/oss/beluga/data-governance)) |
| 운영 | CNPG 백업 설정, SeaweedFS 볼륨 한도, 경보 파이프라인과 경보 규칙 계약, 릴리스 검증 매트릭스, 시간 소스 정책, k3s 데이터스토어, hook revision, Flink SQL 멱등(13), 자산 인벤토리 드리프트, `run-all.sh` 완전성, Makefile과 문서화된 CI 단계 일치 |
| Manager | 감사 DB 렌더(`check-manager-db.py`), GitHub writer·Argo CD reader 렌더(`check-manager-github.py`), live RBAC가 워크로드 어댑터 대상과 맞는지, 카탈로그 reader 렌더 |
| 회귀 테스트 | QA 보고서 생성기, 라이브 drift 오프라인 단위 테스트, 릴리스 라이선스 인벤토리, 라이브 테스트 fail-closed 이식성, 릴리스 증적 번들과 dry-run |

라이선스 변경 검사는 `LICENSE_BASE_REF`를 주면 그 기준 대비로 봅니다. "래칫"은 기존 위반을 기준선 파일에 고정해 두고 새 위반이나 이미 사라진 기준선 항목을 실패시키는 방식입니다. Rust 도구(`tools/`)는 `make validate` 밖의 `make tools-check`가 검사합니다.

## 라이브 테스트 (make test)

`tests/run-all.sh`가 01부터 56까지의 셸 테스트를 순서대로 실행합니다(`tests/13-operations-agent-security.py`는 `make test-agent`, `tests/15-k8s-security-baseline-inventory.py`는 `make validate`가 따로 돌립니다). 일부는 정적 검사라 클러스터 없이도 돌지만 묶음 자체는 라이브 클러스터를 전제합니다. 릴리스 필수 여부는 `tests/release-verification-matrix.yaml`이 선언하며, 아래 명시 활성화 테스트를 뺀 `run-all.sh` 항목은 모두 릴리스 필수입니다.

| 번호 | 확인 |
|---|---|
| 01–05 | 클러스터 상태, Kafka·CDC 수집, Flink → Iceberg, Trino 조회, Airflow·Superset |
| 06–07 | 신규 테이블 기본 거부, Trino OPA default-deny 라이브 회귀 |
| 08–10 | APISIX Admin API 네트워크 제한, SeaweedFS S3 인증·인가, SSO·identity 경계 TLS |
| 11–13 | 평문 identity 엔드포인트(정적), 게이트웨이 라우트 상태 정합, Flink SQL 멱등 |
| 14–19 | 정책 컴파일러 seam, Lakekeeper 인가 렌더, lakehouse default-deny 집행, Flink signer, 프로파일, Kakao 오버레이 |
| 20–22 | 게이트웨이 SSO·OIDC, OpenMetadata 인증 렌더, SSO 로그인 E2E |
| 23–26 | Manager 감사 DB, SSO 변경, GitHub PR, 프로파일 GitOps |
| 27–31 | dbt(`DBT_RUN_ID` 필요), Iceberg 유지보수(`MAINT_RUN_ID` 필요), CDC 슬롯 WAL, Manager Lakekeeper 자산(`MANAGER_LAKEKEEPER_LIVE=1`), 경보 파이프라인 |
| 32–35 | 노드 시계, 파이프라인 E2E(`PIPELINE_E2E=1`), PostgreSQL 복원 훈련(`RESTORE_DRILL=1`), 노드 밖 백업 사본 |
| 36–38 | 클러스터 DNS 업스트림과 HA, Airflow 원격 태스크 로그 |
| 39–47 | 네임스페이스별 NetworkPolicy 라이브: orchestration, analytics, database, streaming, cert-manager, argocd, iam, platform-system, storage |
| 48–50 | Kafka TLS 거부 검사, 새 테이블 default-deny(`NEW_TABLE_DENY=1`), 수집 대사 |
| 51–55 | 감사 로깅, CA 신뢰 신선도, Manager 품질 조회 identity, 접근 추적, 중앙 로그 저장소 |
| 56 | 쿼리 지연 한계(performance, 32GB Vagrant 랩 9회 결과로 정한 회귀 한계이며 SLO가 아님) |

명시 활성화 테스트(27, 28, 30, 33, 34, 49)는 변수가 없으면 SKIP(종료 0)하므로 릴리스 필수가 아닙니다. 환경에 따라 일부가 건너뛰는 테스트도 있습니다. 25는 GitHub App Secret이 없거나 `--create-pr` 없이는 PR 단계를 SKIP하고, 35·38·48·53은 해당 기능(백업 사본, 원격 로그, TLS 리스너, 품질 조회)이 꺼져 있으면 SKIP하며, 31·47은 꺼진 항목만 SKIP합니다. 37은 Vagrant kubeconfig이거나 `COREDNS_HA_ENABLE=1`일 때만 동작합니다. `EXPECTED_NODES`(기본 4)로 기대 노드 수를 바꿀 수 있습니다. 단일 노드 환경은 `EXPECTED_NODES=1 make test`입니다.

## GitHub Actions 워크플로

| 워크플로 | 트리거 | 내용 |
|---|---|---|
| `ci.yml` | push(main), PR | `dbt`(fixture 빌드·게시 게이트), `tools`(Rust), `lint`, `validate`(lineage 영향 job summary, `make validate-parallel`, Airflow 오프라인 잠금 설치) |
| `sast.yml` | push, PR | 배포되는 모든 values 조합의 렌더 매니페스트에 Trivy IaC 스캔(CRITICAL·HIGH 차단, HIGH 부채 래칫), 저장소 전체 Trivy secret 스캔 |
| `supply-chain.yml` | push, PR | dependabot 설정·`VERSIONS.md` 존재, 차트에 떠다니는 이미지 태그 금지, Actions의 커밋 SHA 고정 |
| `operations-agent-security.yml` | push, PR | Operations Agent 정책·실행 경계 |
| `manager-ci.yml`, `manager-images.yml` | `manager/**` 변경 | Manager 타입체크·테스트·빌드, amd64/arm64 이미지 빌드와 main 병합 시 GHCR 게시 |
| `flink-image.yml`, `dbt-image.yml`, `debezium-connect-image.yml` | 경로 필터 PR·main push, 수동 | Beluga Flink·dbt·Debezium Connect 이미지 빌드와 게시 |
| `debezium-connect-pin.yml`, `image-source-mirror.yml` | 경로 필터 | 고정 digest smoke 테스트, 배포판 패키지 소스 번들 게시 |
| `research-evidence*.yml`, `cleanup-merged-branch.yml`, `openforge-status.yml` | 각각의 조건 | 연구 증적, 병합 브랜치 정리, 상태 게시(게이트 아님) |
| `docs-check.yml` | push, PR | 루트 사용자 문서의 영문·한글 쌍, `docs/adr/` ADR의 쌍과 색인 |
| `release.yml` | SemVer 태그 push | 릴리스 게이트 후 증적 번들과 provenance |

## 보안 게이트 G1~G29

저장소 `docs/security-gates.md`는 각 통제를 실행 위치와 차단 여부로 정리합니다. 요약은 다음과 같습니다.

| 게이트 | 내용 |
|---|---|
| G1–G3 | 렌더 매니페스트 IaC 오설정 CRITICAL·HIGH, HIGH 부채 래칫 |
| G4 | 저장소 secret 스캔(HIGH·CRITICAL) |
| G5 | shellcheck, `helm lint` |
| G6 | runAsNonRoot, 권한 상승, read-only 루트, seccomp, capability drop, privileged·host*·hostPath 기준선 래칫, Namespace의 Pod Security `audit`·`warn` 라벨과 렌더 파드의 `baseline` 충족(`enforce` 없음) |
| G7 | 모든 워크로드 네임스페이스의 실제 default-deny ingress·egress (기준선 비어 있음) |
| G8–G9 | TLS 인증서 인벤토리, Kafka 리스너 TLS·인증(평문 9092는 비보안 개발 프로파일에만) |
| G10 | 외부 노출 APISIX 라우트 rate limit, 게이트웨이 전역 요청 본문 상한 |
| G11–G14 | identity 부트스트랩 위생, 평문 identity 엔드포인트, 인가 렌더 계약, 정책 컴파일러 seam |
| G15–G17 | 이미지 태그 불변성과 digest·아티팩트 고정, 공급망 워크플로, 의존성 업데이트 자동화(github-actions·npm·docker·pip, 주 1회, 14일 냉각. 보안 수정은 냉각 없음) |
| G18 | 라이선스·NOTICE 준수 |
| G19–G22 | 외부 엔드포인트 래칫, 백업·데이터 표준, Operations Agent 경계, 통제-증적 맵 일관성 |
| G23 | 병합 전 작성자가 아닌 리뷰어의 `independent-review` 커밋 상태 |
| G24 | 릴리스 게이트: main의 태그 커밋, 그 커밋의 최신 `sast.yml` push 실행 성공, `make lint`·`make validate`, 검증한 실행의 Trivy 보고서 재검사, 증적 번들 생성·검증·provenance |
| G25 | 모든 CI 잡의 이그레스 차단(Harden-Runner block 모드, 와일드카드 없는 허용 목록) |
| G26 | 검토한 의존성 격리 목록(`policies/quarantine.yaml`, 현재 비어 있음) |
| G27 | 보안 예외 등록부(`policies/security-exceptions.yaml`) 형식·만료·증적 경로 |
| G28 | OPA 결정 로그와 Keycloak 이벤트 등 특권 활동 로깅 통제 |
| G29 | 프로세스 인자에 비밀 값 전달 금지 |

## 라이선스 정책

`policies/license-policy.yaml`의 승인 목록은 Apache-2.0, PostgreSQL License, OpenLDAP Public License 2.8, curl License, PSF License 2.0, AGPL-3.0입니다. AGPL-3.0은 Grafana에만 승인된 예외이며, 컴포넌트와 새 라이선스 쌍마다 승인자·사유가 있는 `license_change_reviews` 항목이 있어야 `check-license-change.py`를 통과합니다.

## 네트워크 정책 범위 (v0.3.0)

v0.3.0에서는 차트의 워크로드 네임스페이스 `storage`, `governance`, `lakehouse`, `orchestration`, `analytics`, `database`, `streaming`, `iam`, `platform-system`에 네임스페이스 전체 default-deny(ingress·egress)와 필요한 흐름만 여는 허용 정책이 있고, `cert-manager`, `argocd`, `log-collection`에도 적용됩니다. `kube-system`, `metallb-system`, `cnpg-system`은 범위 밖입니다. API 서버·FQDN 허용은 CiliumNetworkPolicy라 Cilium이 필요합니다. 정책은 `tests/16`과 `39`~`47`이 라이브로 확인합니다(`governance`는 라이브 스크립트가 없습니다).

APISIX 게이트웨이의 전역 요청 본문 상한은 `client_max_body_size: 50m`이고, Manager(API 20 rps·burst 40, web 50 rps·burst 100)와 Grafana(50 rps·burst 100) 라우트에 `limit-req`가 있습니다.

## 알려진 한계와 실행하지 않은 것

- 라이브 증거는 2026-12-28에 재구축한 32GB 프로필 Vagrant 실습 환경 하나뿐이고 태그 커밋의 인수 결과는 이슈 #757에 기록합니다.
- 실행하지 않은 것: 수동 UI 호환성 확인, `tests/25`의 PR 단계(GitHub App Secret 없음), 업그레이드·롤백·부하 시험. 업그레이드는 검증 매트릭스에도 공백(`upgrade` gap)으로 적혀 있습니다.
- Kafka 브로커 권한 검사는 꺼져 있고 토픽 복제본은 하나이며, etcd 스냅숏 복원은 시험하지 않았습니다.

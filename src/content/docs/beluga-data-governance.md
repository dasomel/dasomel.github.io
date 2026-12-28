---
title: 데이터 거버넌스와 품질 검사
description: 데이터 표준 레지스트리, ODCS 데이터 계약, 정적 컬럼 lineage, 소스 등록 preflight, API 계약 드리프트, dbt 품질 게이트와 실행 감사 테이블.
project: Beluga
path: beluga/data-governance
order: 1511
lastModified: 2026-12-28
---

# 데이터 거버넌스와 품질 검사

> 기준 버전: Beluga v0.3.0 (2026-12-28 릴리스) · 2026-12-28 확인

Beluga의 거버넌스 기능은 대부분 **클러스터 없이 저장소의 SQL·JSON·YAML을 대조하는 정적 검사**입니다. 모두 `make validate`에 들어가 있고 stdlib Python으로 동작합니다. 런타임 카탈로그 동기화나 실데이터 측정을 하지 않으므로, 검사 통과는 "선언과 DDL이 일치한다"는 뜻이지 데이터가 실제로 그 상태라는 뜻은 아닙니다.

저장소 `docs/`에는 PII 분류 강제, lineage 메타데이터(둘 다 일부 구현), 데이터 품질 프레임워크, 데이터 수명주기, 메달리온 구조, 데이터 계약 표준 같은 문서도 있지만 문서 자체는 **제안(Proposal)** 상태입니다. 이 페이지는 `make validate`와 코드에 있는 것만 다룹니다.

## 데이터 표준 레지스트리

`policies/data-standards.yaml`이 여덟 테이블(접근 정책 대상 일곱 개와 CDC heartbeat)과 여섯 전송 노드(Kafka 토픽 3개, Flink 잡 3개)의 메타데이터 원천입니다. 90일 보존하는 `gold_shop.dbt_run_audit`는 `run_metadata_tables`에 따로 선언합니다.

| 영역 | 테이블 | DDL 원천 |
|---|---|---|
| PostgreSQL 원천 | `public.customers`, `public.orders`, `public.cdc_heartbeat` | `beluga-data/files/shop-schema.sql` |
| Iceberg 정본 | `lake.customers`, `lake.orders`, `lake.events_enriched` | `beluga-data/files/flink-sql/*.sql`의 `lakekeeper.lake.*` |
| dbt 산출물 | `silver_shop.orders`, `gold_shop.daily_revenue` | `dbt/models/schema.yml` |

- 식별자는 `^[a-z][a-z0-9_]*$`, 예약어 `timestamp` 금지. 접미사 `_at`은 timestamp, `_date`는 date 형식이어야 합니다.
- 테이블은 `owner`, `steward`, `classification`, `description`, `retention`, `freshness`, 컬럼은 `description`, `classification`이 필수이고, 분류는 `internal`·`pii`, 기간은 ISO-8601 기간 정규식을 따릅니다. 완전성 임계값은 100%입니다.
- 모든 테이블과 전송 노드는 `root: <사유>` 또는 `derived_from`을 선언합니다. 검사기는 선언한 간선을 Flink SQL, dbt 모델, Debezium 커넥터 JSON에서 도출한 간선과 대조하고(지원하지 않는 구문은 실패), `pii` 입력이 `declassified_by` 메모 없이 낮게 분류되는 것을 실패시킵니다. `resources.yaml`의 분류·`sensitiveColumns`와도 일치해야 합니다.
- `scripts/ci/check-data-standards.py`가 SQL 주석을 걷어낸 뒤 범위 안의 모든 비임시 `CREATE TABLE`을 파싱해 레지스트리와 1:1로 대조합니다. 등록되지 않은 새 DDL, 오래된 레지스트리 항목, 컬럼을 선언하지 않는 CTAS·`LIKE`는 실패합니다.
- `baselines`는 기존 위반만 담는 래칫입니다. 항목마다 이슈와 사유가 있어야 하고 현재 위반과 정확히 일치해야 하며, v0.3.0에서는 비어 있습니다.

## 데이터 계약 (ODCS)

계약은 `contracts/`에 ODCS v3.2.0 JSON으로 두 개 있습니다. 사용자별 1분 집계 `lake.events_enriched`와 dbt Gold 테이블 `gold_shop.daily_revenue`(1.0.0, draft)입니다. Gold 테이블은 `dbt/models/schema.yml`의 dbt 모델 계약(`contract.enforced`)으로도 강제합니다. 이 강제는 DuckDB에서만 확인했고 라이브 Trino에서는 증명되지 않았습니다.

```bash
python3 scripts/ci/check-data-contracts.py               # 모든 contracts/*.json 검사
python3 scripts/ci/check-data-contracts.py --self-test   # 정상·누락·변조 fixture로 검사기 자체 검증
python3 scripts/ci/check-data-contracts.py --contract other.json --root /path/to/checkout
```

검사기는 ODCS 전체 스키마 검증기가 아니라 Beluga 최소 프로파일입니다. 필수 필드(`apiVersion`, `kind`, `id`, `version`, `status`, `name`, `domain`, 용도·제한, owner, 컬럼 설명·분류)와 `major.minor.patch` 버전을 보고, 계약의 `beluga.schemaSource`(Flink DDL 또는 dbt `schema.yml`)와 컬럼 이름·타입을 대조하며, 레지스트리의 owner·분류·보존과 같은지도 확인합니다. 품질 규칙은 아직 텍스트 기대값이며 실행하지 않습니다.

- git 베이스(`--base-ref`, 기본 `origin/main`) 대비 호환성을 봅니다. 컬럼 추가는 마이너, 컬럼 삭제·타입 변경·축소는 메이저 증가가 필요합니다. 베이스가 없으면 로컬에서는 건너뛰고 CI에서는 실패합니다.
- **분류 하향(`pii` → `internal` 등)과 보존 삭제·단축은 버전 증가와 무관하게 거부합니다.** 예외는 같은 계약의 `pii` → `internal` 하향이나 일 단위 보존 단축에 대해 같은 변경에서 `policies/contract-approvals.json`에 승인 기록(승인자, 사유, 날짜)을 추가한 경우뿐입니다. 승인 기록은 현재 비어 있고, 신원 증명이 아닌 절차적 통제입니다.
- `check-dbt-source-drift.py`는 `dbt/models/sources.yml`이 Flink 싱크 DDL과 PostgreSQL 원천에서 어긋나면 실패합니다.

## 정적 컬럼 lineage

```bash
python3 scripts/ci/check-column-lineage.py > /tmp/column-lineage.json
python3 scripts/ci/check-column-lineage.py --output docs/generated/column-lineage.json
python3 scripts/ci/check-column-lineage.py --check     # 커밋된 보고서와 재생성 결과 대조
```

`gitops/**/*.sql`, `sql/**/*.sql`과 dbt 모델을 읽어 출력 컬럼이 어떤 입력 컬럼에서 오는지 계산합니다(`scripts/lineage/`, `extractor_version` 2). dbt 모델은 `ref()`/`source()`를 dbt 없이 해석하고 CTE를 평탄화해 Silver·Gold까지 연결합니다. 지원하지 않는 Jinja·SQL은 사유를 붙여 `unknown`으로 남깁니다. WHERE·JOIN 조건 같은 행 선택 의존성은 다루지 않습니다. 모두 정적 증거이며 런타임 lineage가 아닙니다.

lineage를 쓰는 검사와 보고는 다음과 같습니다.

- `check-column-lineage-sensitivity.py`: `pii` 컬럼이 더 낮은 분류로 흐르거나 검토된 허용 항목 없는 미해석 경로가 있으면 실패합니다.
- `check-governance-report.py --check`: 레지스트리와 계약에서 만든 `docs/generated/governance-report.json`(owner, steward, 분류, 보존, 계보, 계약 버전)이 낡으면 실패합니다. 신선도는 측정하지 않고 `not-measured`로 적습니다.
- CI의 `column-lineage-pr-impact`: PR이 바꾼 컬럼과 하위 영향을 job summary에 씁니다. 참고용이며 실패시키지 않고, 분석할 수 없으면 "Cannot determine"으로 표시합니다.

## 소스 등록 preflight

`sources/shop/shop-cdc.json`은 기존 PostgreSQL CDC 소스의 등록 manifest입니다. 소스 identity, owner, 클래스·모드, DB, 토픽 접두사, 신선도·보존 목표, 소스·테이블·컬럼 분류, 키 필드를 담고 자격 증명은 담지 않습니다.

```bash
python3 scripts/ci/check-source-onboarding.py
```

검사기는 `03-strimzi-kafka.yaml`에 실제로 들어 있는 Debezium 커넥터 JSON과 PUT 커넥터 이름, `shop-schema.sql`의 인라인 기본 키를 읽어 테이블 목록·토픽 접두사·키·컬럼 분류가 정확히 일치하는지 보고, `data-standards.yaml` 레지스트리와 owner, steward, 분류, 컬럼 집합, 보존, 신선도도 대조합니다. 상위 분류는 하위 PII를 덮어야 합니다. 지원 대상은 shop PostgreSQL CDC 하나뿐입니다.

## API 응답 계약 드리프트

`contracts/apis/mock-rest/`는 OpenAPI 계약과 "제공자가 바꿨다고 가정한" 문서 두 개를 담은 fixture입니다. OpenAPI가 없는 API용 JSON Schema 계약 예는 `contracts/apis/mock-legacy/`입니다. 실제 HTTP 서버는 없습니다. `make validate`는 `--all`로 모든 `contracts/apis/<dir>`를 검사하며, 파괴적 변경에는 버전 상향이 필요하고 계약 삭제·인식하지 못하는 파일·심볼릭 링크는 거부합니다.

```bash
python3 scripts/ci/check-api-contract-drift.py   # 선택 필드 추가 → NON_BREAKING, 종료 0
python3 scripts/ci/check-api-contract-drift.py \
  --declared contracts/apis/mock-rest/openapi.json \
  --observed contracts/apis/mock-rest/observed-breaking.json   # 필드 삭제·타입 변경 → BREAKING, 종료 1
```

OpenAPI 3.0·3.1 JSON을 operation·응답 상태·미디어 타입·중첩 필드 단위로 비교합니다. 필드 삭제, 타입 변경, 필수 보장 해제, operation 삭제·ID 변경, 응답 상태 추가·삭제, 미디어 타입 삭제는 파괴적 변경이고, 입력 누락·JSON 손상·미지원 스키마는 종료 코드 2입니다.

## dbt 품질 게이트

`make dbt-check`(`scripts/ci/check-dbt-project.py`)는 클러스터 없이 DuckDB fixture로 dbt 프로젝트를 검증합니다. `DBT_BIN`으로 dbt 실행 파일을 지정합니다.

```bash
python3.12 -m venv .venv-dbt
.venv-dbt/bin/python -m pip install --require-hashes -r requirements-dbt-ci.txt -r images/dbt/requirements.txt
DBT_BIN=.venv-dbt/bin/dbt make dbt-check
```

1. 정상 fixture로 `dbt build`를 돌리고 Gold 기대값을 정확히 확인합니다.
2. 잘못된 status가 섞인 음성 빌드(`gate_negative`)에서 테스트가 실패하고 Gold가 **건너뛰어지는지** 확인합니다. 종료 코드가 0이 아닌 것만으로는 통과시키지 않습니다. Gold SQL의 컬럼을 빼거나 타입을 바꾼 음성 빌드 두 개는 dbt 계약 오류로 실패해야 합니다.
3. 더미 JWT로 `parse --target trino`를 오프라인 실행합니다. 파싱 성공은 SQL 실행이나 인증 연결을 증명하지 않습니다.

치명 테스트(`order_id` not_null·unique, 허용 status, 금액·매출 음수 금지)는 `severity: error`입니다. `dbt build`는 상위 테스트가 실패하면 하위를 건너뛰지만, 자기 테스트에 실패한 모델을 되돌리지는 않습니다. `dbt/models/exposures.yml`은 저장소에 실제로 있는 소비자(Superset "Beluga Overview"가 읽는 `lake.orders`)만 선언합니다.

클러스터 실행은 `trino` 타깃을 씁니다. 연결 값은 `DBT_TRINO_HOST`(기본 `trino.analytics.svc.cluster.local`), `DBT_TRINO_PORT`(8443), `DBT_TRINO_HTTP_SCHEME`(https), `DBT_TRINO_USER`, `DBT_TRINO_CERT`에서, 토큰은 기본값 없는 `DBT_ENV_SECRET_TRINO_JWT`에서 읽습니다.

### 실행 감사 테이블

노드 결과가 있는 모든 `dbt build`는 `on-run-end` hook으로 모델·테스트·시드마다 한 행씩 `gold_shop.dbt_run_audit`에 추가합니다(실패·건너뜀 포함). 테이블이 모델 그래프 밖에 있어 재빌드해도 이전 기록이 남고, 감사 쓰기에 실패하면 성공한 빌드도 실패로 처리합니다. 마지막 hook은 90일이 지난 행을 지우며(이전 Iceberg 스냅샷이 7일 뒤 만료되면 되돌릴 수 없음) 이 테이블은 매시 유지보수 DAG 대상입니다. 주요 컬럼은 `invocation_id`, `run_started_at`, `dbt_version`, `target_name`, `project_git_revision`(이미지의 `BELUGA_DBT_GIT_SHA`), `orchestrator_run_id`(Airflow `run_id`, 기본 `manual`), `node_unique_id`, `resource_type`, `status`, `execution_time`, `rows_affected`, `failures`, `message`입니다. `svc-dbt`는 기존 Gold SELECT 권한으로, Manager의 `svc-manager-quality-reader`는 이 테이블만 조회해 마지막 검사 결과를 카탈로그에 "통과"·"실패"·"확인 불가"로 보여 줍니다.

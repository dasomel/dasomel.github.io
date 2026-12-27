---
title: 데이터 거버넌스와 품질 검사
description: 데이터 표준 레지스트리, ODCS 데이터 계약, 정적 컬럼 lineage, 소스 등록 preflight, API 계약 드리프트, dbt 품질 게이트와 실행 감사 테이블.
project: Beluga
path: beluga/data-governance
order: 1511
lastModified: 2026-12-27
---

# 데이터 거버넌스와 품질 검사

> 기준 버전: Beluga v0.2.0 (2026-11-14 릴리스) · 2026-12-27 확인

Beluga의 거버넌스 기능은 대부분 **클러스터 없이 저장소의 SQL·JSON·YAML을 대조하는 정적 검사**입니다. 모두 `make validate`에 들어가 있고 stdlib Python으로 동작합니다. 런타임 카탈로그 동기화나 실데이터 측정을 하지 않으므로, 검사 통과는 "선언과 DDL이 일치한다"는 뜻이지 데이터가 실제로 그 상태라는 뜻은 아닙니다.

저장소 `docs/`에는 PII 분류 강제, 데이터 품질 프레임워크, 데이터 수명주기, 메달리온 구조, lineage 메타데이터 같은 문서도 있지만 v0.2.0에서 모두 **제안(Proposal)** 상태라 이 페이지에서 다루지 않습니다.

## 데이터 표준 레지스트리

`policies/data-standards.yaml`이 지속 저장되는 여섯 테이블(접근 정책 대상 다섯 개와 CDC heartbeat)의 메타데이터 원천입니다.

| 영역 | 테이블 | DDL 원천 |
|---|---|---|
| PostgreSQL 원천 | `public.customers`, `public.orders`, `public.cdc_heartbeat` | `beluga-data/files/shop-schema.sql` |
| Iceberg 정본 | `lake.customers`, `lake.orders`, `lake.events_enriched` | `beluga-data/files/flink-sql/*.sql`의 `lakekeeper.lake.*` |

- 식별자는 `^[a-z][a-z0-9_]*$`, 예약어 `timestamp` 금지. 접미사 `_at`은 timestamp, `_date`는 date 형식이어야 합니다.
- 테이블은 `owner`, `classification`, `description`, `retention`, `freshness`, 컬럼은 `description`, `classification`이 필수이고, 분류는 `internal`·`pii`, 기간은 ISO-8601 기간 정규식을 따릅니다. 완전성 임계값은 100%입니다.
- `scripts/ci/check-data-standards.py`가 SQL 주석을 걷어낸 뒤 범위 안의 모든 비임시 `CREATE TABLE`을 파싱해 레지스트리와 1:1로 대조합니다. 등록되지 않은 새 DDL, 오래된 레지스트리 항목, 컬럼을 선언하지 않는 CTAS·`LIKE`는 실패합니다.
- `baselines`는 기존 위반만 담는 래칫입니다. 항목마다 이슈와 사유가 있어야 하고 현재 위반과 정확히 일치해야 하며, v0.2.0에서는 비어 있습니다.

## 데이터 계약 (ODCS)

`contracts/lake.events_enriched.json`은 사용자별 1분 집계 테이블의 데이터 계약으로, ODCS v3.2.0을 JSON으로 표현합니다.

```bash
python3 scripts/ci/check-data-contracts.py               # 기본 계약 검사
python3 scripts/ci/check-data-contracts.py --self-test   # 정상·누락·변조 fixture로 검사기 자체 검증
python3 scripts/ci/check-data-contracts.py --contract other.json --root /path/to/checkout
```

검사기는 ODCS 전체 스키마 검증기가 아니라 Beluga 최소 프로파일입니다. 필수 필드(`apiVersion`, `kind`, `id`, `version`, `status`, `name`, `domain`, 용도·제한, owner, 컬럼 설명·분류)와 `major.minor.patch` 버전을 보고, `schema[].properties[]`의 이름과 `physicalType`이 Flink DDL의 `lakekeeper.lake.events_enriched`와 정확히 같은지 대조합니다(순서 무관). 파서는 STRING·BIGINT·TIMESTAMP(3)와 NOT ENFORCED 기본 키만 지원하고 새 구문은 실패합니다. 품질 규칙은 아직 텍스트 기대값이며 실행하지 않습니다.

## 정적 컬럼 lineage

```bash
python3 scripts/ci/check-column-lineage.py > /tmp/column-lineage.json
python3 scripts/ci/check-column-lineage.py --output docs/generated/column-lineage.json
python3 scripts/ci/check-column-lineage.py --check     # 커밋된 보고서와 재생성 결과 대조
```

`gitops/**/*.sql`과 `sql/**/*.sql`을 읽어 출력 컬럼이 어떤 입력 컬럼에서 오는지 계산합니다(`scripts/lineage/sql_lineage.py`). Flink `INSERT INTO … SELECT`와 Trino `CREATE [OR REPLACE] VIEW … AS SELECT`, 단순 산술·CASE, 평면 JOIN, CAST·집계·문자열 함수, `TUMBLE_START/END`를 지원합니다. CTE, 하위 쿼리, UNION, 윈도 함수, `*`, 모호한 컬럼 등은 사유를 붙여 `unknown`으로 남기고 이것만으로는 실패하지 않습니다. WHERE·JOIN 조건 같은 행 선택 의존성은 다루지 않습니다.

## 소스 등록 preflight

`sources/shop/shop-cdc.json`은 기존 PostgreSQL CDC 소스의 등록 manifest입니다. 소스 identity, owner, 클래스·모드, DB, 토픽 접두사, 신선도·보존 목표, 소스·테이블·컬럼 분류, 키 필드를 담고 자격 증명은 담지 않습니다.

```bash
python3 scripts/ci/check-source-onboarding.py
```

검사기는 `03-strimzi-kafka.yaml`에 실제로 들어 있는 Debezium 커넥터 JSON과 PUT 커넥터 이름, `shop-schema.sql`의 인라인 기본 키를 읽어 테이블 목록·토픽 접두사·키·컬럼 분류가 정확히 일치하는지 봅니다. 상위 분류는 하위 PII를 덮어야 합니다. 지원 대상은 shop PostgreSQL CDC 하나뿐입니다.

## API 응답 계약 드리프트

`contracts/apis/mock-rest/`는 OpenAPI 계약과 "제공자가 바꿨다고 가정한" 문서 두 개를 담은 fixture입니다. 실제 HTTP 서버는 없습니다.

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
2. 잘못된 status가 섞인 음성 빌드(`gate_negative`)에서 테스트가 실패하고 Gold가 **건너뛰어지는지** 확인합니다. 종료 코드가 0이 아닌 것만으로는 통과시키지 않습니다.
3. 더미 JWT로 `parse --target trino`를 오프라인 실행합니다. 파싱 성공은 SQL 실행이나 인증 연결을 증명하지 않습니다.

치명 테스트(`order_id` not_null·unique, 허용 status, 금액·매출 음수 금지)는 `severity: error`입니다. `dbt build`는 상위 테스트가 실패하면 하위를 건너뛰지만, 자기 테스트에 실패한 모델을 되돌리지는 않습니다.

클러스터 실행은 `trino` 타깃을 씁니다. 연결 값은 `DBT_TRINO_HOST`(기본 `trino.analytics.svc.cluster.local`), `DBT_TRINO_PORT`(8443), `DBT_TRINO_HTTP_SCHEME`(https), `DBT_TRINO_USER`, `DBT_TRINO_CERT`에서, 토큰은 기본값 없는 `DBT_ENV_SECRET_TRINO_JWT`에서 읽습니다.

### 실행 감사 테이블

노드 결과가 있는 모든 `dbt build`는 `on-run-end` hook으로 모델·테스트·시드마다 한 행씩 `gold_shop.dbt_run_audit`에 추가합니다(실패·건너뜀 포함). 테이블이 모델 그래프 밖에 있어 재빌드해도 이전 기록이 남고, 감사 쓰기에 실패하면 성공한 빌드도 실패로 처리합니다. 주요 컬럼은 `invocation_id`, `run_started_at`, `dbt_version`, `target_name`, `project_git_revision`(이미지의 `BELUGA_DBT_GIT_SHA`), `orchestrator_run_id`(Airflow `run_id`, 기본 `manual`), `node_unique_id`, `resource_type`, `status`, `execution_time`, `rows_affected`, `failures`, `message`입니다. `svc-dbt`는 기존 Gold SELECT 권한으로 이 테이블을 조회할 수 있습니다.

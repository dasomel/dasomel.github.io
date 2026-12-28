---
title: 정책 선언과 컴파일러
description: policies/의 그룹·롤·리소스·카탈로그 YAML 스키마, 마스킹·행 필터·프로시저 그랜트 규칙, policyctl 컴파일과 산출물이 배포되는 곳.
project: Beluga
path: beluga/policy
order: 1510
lastModified: 2026-12-28
---

# 정책 선언과 컴파일러

> 기준 버전: Beluga v0.3.0 (2026-12-28 릴리스) · 2026-12-28 확인

Beluga의 접근 권한은 `policies/`의 YAML 한 벌에서 출발합니다. `manager/packages/policy-compiler`의 `policyctl`이 이 선언을 Trino OPA Rego, PostgreSQL 권한 DDL, Keycloak 롤·그룹 명세로 컴파일하고, 산출물은 차트 파일로 커밋되어 GitOps로 배포됩니다.

<Mermaid chart={`flowchart LR
  Y["policies/*.yaml"] --> C["policyctl compile"]
  C --> R["trino.rego"]
  C --> S["roles.sql"]
  C --> K["keycloak.json"]
  R --> OPA["beluga-platform files/opa/trino.rego · OPA"]
  S --> PG["beluga-data files/db-roles.sql · hook Job"]
  K --> T14["tests/14 · Keycloak 선언과 대조"]`} />

## 선언 파일

| 파일 | 필수 | 최상위 키 |
|---|---|---|
| `roles.yaml` | 예 | `roles` |
| `groups.yaml` | 예 | `groups` |
| `resources.yaml` | 예 | `resources`, 선택 `schemaGrants`, `procedureGrants` |
| `catalog.yaml` | 아니오 | `catalogGrants`, 선택 `queryOwnerGrants` |
| `logins.yaml` | 아니오 | `logins` (PostgreSQL 로그인 롤. `shop`의 `beluga-analyst`·`beluga-engineer`·`beluga-admin`) |

각 파일은 엄격한 스키마로 읽으므로 `resourcs:` 같은 최상위 키 오타도 오류입니다. `policies/`에는 이 밖에 `data-standards.yaml`·`contract-approvals.json`·`column-lineage-sources.yaml`([데이터 거버넌스](/oss/beluga/data-governance))과 `license-policy.yaml`·`quarantine.yaml`·`security-exceptions.yaml`·`asset-lifecycle.yaml`([검증 게이트](/oss/beluga/validation-gates))이 있지만 컴파일러 입력은 아닙니다.

### 롤과 그룹

- 롤: `name`과 선택 `includes`(상속할 롤). v0.3.0은 `analysts` ← `engineers` ← `admins` 상속 사슬과, 상속 없는 서비스 롤 `transformers`(dbt)·`maintainers`(Iceberg 유지보수)·`quality_readers`(Manager 품질 결과)를 선언합니다. 상속은 Keycloak 컴포지트 롤로 표현됩니다.
- 그룹: `name`과 `roles`. 같은 이름의 그룹 여섯 개가 각 롤을 가집니다. OpenLDAP에서 `svc-dbt`는 `transformers`, `svc-maintenance`는 `maintainers`, `svc-manager-quality-reader`는 `quality_readers` 그룹의 구성원입니다.

### 리소스 그랜트

```yaml
resources:
  - resource: lake.customers        # schema.table
    classification: pii             # public | internal | pii
    sensitiveColumns: [city, email, name]
    engine: trino                   # trino(기본) | postgres
    grants:
      - roles: [engineers]
        privileges: [select, insert, update, delete]
        allowUnmasked: true
        # columnMask: { email: hash }   # hash | partial | null
        # rowFilter: "region = 'kr'"
```

검증 규칙(오류 코드)은 다음과 같습니다.

- `pii` 리소스는 `sensitiveColumns`가 있어야 하고(`PII_NO_SENSITIVE_COLUMNS`), `select` 그랜트는 민감 컬럼마다 `columnMask`를 두거나 `allowUnmasked: true`여야 합니다(`PII_UNMASKED`).
- 같은 리소스는 한 엔트리로만 선언합니다(`DUPLICATE_RESOURCE`). 나누면 그랜트 사이 마스킹 충돌 검사를 피할 수 있기 때문입니다(`CONFLICTING_MASK`).
- `rowFilter`는 허용된 문법만 받습니다. AND와 OR을 섞을 수 없고 괄호도 지원하지 않습니다(`ROW_FILTER_REJECTED`).
- `engine: postgres` 리소스는 표준 테이블 GRANT만 컴파일하므로 `columnMask`와 `rowFilter`를 쓸 수 없습니다(`POSTGRES_UNSUPPORTED_MASK`, `POSTGRES_UNSUPPORTED_ROW_FILTER`).
- 없는 롤 참조, 순환 상속, 잘못된 식별자, 롤·로그인 이름 충돌도 오류입니다(`UNKNOWN_ROLE`, `CYCLIC_INHERITANCE`, `INVALID_IDENTIFIER`, `ROLE_NAME_COLLISION`, `LOGIN_NAME_COLLISION`).

`allowUnmasked` 그랜트를 가진 그룹에는 다른 그랜트의 마스킹·행 필터가 적용되지 않도록 Rego에 가드가 붙습니다. `partial` 마스크는 공백·제어 문자를 뺀 길이가 1~2자인 값을 `***`로 가립니다. `make validate`는 길이 제한 없는 varchar가 아닌 컬럼의 `hash`·`partial` 마스크를 거부합니다(Trino에서 해당 롤의 쿼리가 모두 실패하기 때문). 배포 정책에는 마스크 선언이 없습니다. 또 리소스의 분류와 `sensitiveColumns`는 `data-standards.yaml`과 같아야 합니다.

`resources.yaml`은 `lake.*` 원천과 dbt 산출물 `silver_shop.orders`·`gold_shop.daily_revenue`(분석가 `select`), `gold_shop.dbt_run_audit`(`quality_readers` `select`), PostgreSQL `public.orders`·`public.customers`를 선언합니다. `lake.customers`·`public.customers`의 민감 컬럼은 `city`, `email`, `name`이며 분석가는 거부됩니다.

### 스키마·프로시저·카탈로그 그랜트

| 블록 | 쓰임 | 제약 |
|---|---|---|
| `schemaGrants` | `transformers`가 `iceberg`의 `silver_shop`, `gold_shop`에서 테이블·뷰를 만들고 쓰는 오퍼레이션 | `catalog`은 `iceberg`만, 스키마 이름은 명시적 식별자, 오퍼레이션은 정해진 17개 중에서 |
| `procedureGrants` | `maintainers`가 여섯 테이블(`gold_shop.dbt_run_audit` 포함)에 `optimize`·`expire_snapshots` 실행 | 와일드카드 없는 `schema.table` 목록, 프로시저는 두 가지만. 데이터 권한을 암시하지 않음 |
| `catalogGrants` | `analysts`의 `iceberg` 조회 진입(ExecuteQuery, AccessCatalog, Show*, Filter* 등), `quality_readers`의 ExecuteQuery·AccessCatalog | 쿼리 오퍼레이션 12개 중에서 |
| `queryOwnerGrants` | `admins`가 다른 사용자의 Trino 쿼리 조회·종료(`ViewQueryOwnedBy`, `FilterViewQueryOwnedBy`, `KillQueryOwnedBy`) | 세 오퍼레이션만. 리터럴을 포함한 쿼리 본문이 보임. 시스템 테이블·프로시저 권한은 없음 |

## policyctl 실행

```bash
cd manager
npm install
npm run policyctl -- compile "$PWD/../policies" --out /tmp/policy-out
# 컴파일 완료 → /tmp/policy-out (trino.rego, roles.sql, keycloak.json)
```

`npm run policyctl`은 policy-compiler 워크스페이스 디렉터리에서 실행되므로 정책 디렉터리는 절대 경로로 주는 편이 안전합니다(`tests/14`도 절대 경로를 씁니다). `compile`이 유일한 하위 명령이고 `--out`은 필수입니다. 인자 오류는 종료 코드 2, 선언 오류는 스택 없이 메시지를 출력하고 종료 코드 1입니다.

| 산출물 | 배포 위치 | 확인 방법 |
|---|---|---|
| `trino.rego` | `gitops/charts/beluga-platform/files/opa/trino.rego` (헤더: 자동 생성, 직접 수정 금지). 기본 `allow := false` | `tests/14`가 재컴파일 결과와 0 diff인지 확인 |
| `roles.sql` | `gitops/charts/beluga-data/files/db-roles.sql`의 Generated Body(정책 롤, `logins.yaml`의 로그인 롤·멤버십·`CONNECT`, 테이블 권한). hook Job이 적용 | Generated Body 바이트 일치. 수기 Epilogue는 ADR-0013이 고정한 부트스트랩 배선만 허용 |
| `keycloak.json` | 직접 배포하지 않음 | `realmRoles`·`groups`가 선언과 정확히 일치하는지 확인 |

`tests/14-policy-compiler-seam.sh`는 `make validate`와 CI에서 같은 트리의 `manager/` 컴파일러로 이 대조를 하고, `trino.rego`·`db-roles.sql`을 일부러 변조했을 때 실제로 실패하는지도 스스로 검사합니다. 수기 Epilogue는 `beluga_admin`을 `admins`에 넣고 `admins`의 `shop` `CONNECT`·`TEMPORARY`를 유지하며 `CREATE`는 회수합니다. 따라서 `beluga-admin`은 `shop`에 스키마·publication·확장을 만들 수 없습니다.

OPA는 `trino.rego`와 함께 `kafka.rego`도 로드하고 결정 로그를 콘솔에 남깁니다. Kafka OPA authorizer(`strimzi.opaAuthorizer`)는 v0.3.0에서 기본 꺼져 있습니다.

## Manager 화면의 정책 요약

Manager의 Policy 화면과 `GET /api/v1/policies`는 같은 선언을 빌드 준비 단계에서 컴파일한 스냅숏(`overviewPolicy.generated.ts`, `npm run generate:overview-policy`)을 보여 줍니다. API 프로세스가 런타임에 `policies/`를 읽지 않으므로, 정책을 바꾸면 Manager 이미지를 다시 빌드해야 화면에 반영됩니다. 자세한 내용은 [Manager 웹 콘솔 가이드](/oss/beluga/manager-console)에 있습니다.

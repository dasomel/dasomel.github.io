---
title: 데이터 운영 가이드
description: dbt·Iceberg 유지보수 DAG 실행, VictoriaMetrics/Grafana 관측성과 vmalert 경보, GitOps 동기화와 리소스 상한 운영 지침.
project: Beluga
path: beluga/operations
order: 1503
lastModified: 2026-12-11
---

# 데이터 운영 가이드

> 기준 버전: Beluga v0.2.0 (2026-11-14 릴리스) · 2026-12-11 확인

Beluga 데이터 플랫폼을 일상적으로 운영할 때의 지침입니다. 클러스터 명령은 공유 `~/.kube/config`가 아니라 저장소 로컬 kubeconfig를 격리 복사해서 쓰는 것이 저장소의 원칙(`AGENTS.md`)입니다.

## Airflow DAG

v0.2.0의 Airflow 3는 LocalExecutor로 동작하며, 두 DAG는 모두 **일시정지 상태로 생성**됩니다. 실행은 명시적으로 켜야 합니다.

| DAG | 주기 | 실행 identity | 하는 일 |
|---|---|---|---|
| `dbt_shop_medallion` | 매일 | `svc-dbt` | dbt 이미지로 `silver_shop.orders`, `gold_shop.daily_revenue` 빌드, 노드별 결과를 `gold_shop.dbt_run_audit`에 기록 |
| `iceberg_table_maintenance` | 매시, 동시 실행 1 | `svc-maintenance`(Keycloak 클라이언트 `maintenance`) | 정해진 Iceberg 테이블에 컴팩션과 스냅샷 만료 |

```bash
kubectl -n orchestration exec deployment/airflow-webserver -c airflow -- airflow dags unpause dbt_shop_medallion
kubectl -n orchestration exec deployment/airflow-webserver -c airflow -- airflow dags trigger dbt_shop_medallion --run-id "$DBT_RUN_ID"
```

라이브 테스트 `tests/27`(dbt)과 `tests/28`(유지보수)은 DAG를 직접 실행하지 않고, `DBT_RUN_ID`/`MAINT_RUN_ID`로 넘긴 실행을 관찰합니다.

## Iceberg 테이블 유지보수

유지보수 DAG는 Keycloak client credentials로 토큰을 받아 Trino(8443, TLS 검증)에 붙은 뒤, 다섯 테이블에 차례로 다음 프로시저를 실행합니다.

```sql
ALTER TABLE iceberg.lake.orders EXECUTE optimize;
ALTER TABLE iceberg.lake.orders EXECUTE expire_snapshots(retention_threshold => '7d');
```

대상은 `lake.orders`, `lake.customers`, `lake.events_enriched`, `silver_shop.orders`, `gold_shop.daily_revenue`입니다. 새 클러스터에서 dbt 산출물이 아직 없으면 `TABLE_NOT_FOUND`를 건너뜁니다. 이 identity는 정책 컴파일러의 와일드카드 없는 `procedureGrants`로 이 다섯 테이블의 `optimize`·`expire_snapshots`만 허용됩니다(ADR-0008). 테이블을 추가하려면 DAG의 목록과 `policies/resources.yaml`을 함께 바꿔야 합니다.

## 관측성과 경보

- **VictoriaMetrics**: single-node, 보존 7일, PVC 5Gi. vmagent 없이 내장 스크레이프를 씁니다. 관리 엔드포인트(`delete_series`, `snapshot` 등)는 부트스트랩이 만든 랜덤 키가 있어야 열립니다.
- **Grafana**: `grafana.<baseDomain>`, SSO 로그인 전용이며 Keycloak 그룹에 따라 역할이 정해집니다. AGPL-3.0 예외는 수정 없는 업스트림 이미지 사용을 조건으로 라이선스 검토에 기록되어 있습니다.
- **스크레이프 대상**: VictoriaMetrics·Grafana 자신, Argo CD 컴포넌트, cert-manager, OPA, kubelet(볼륨 통계)·cAdvisor(노드 루트 파일시스템)·리소스 메트릭, CNPG exporter(`postgres-main`, `manager-db`). Kafka·Flink·Trino 메트릭은 v0.2.0에서 수집하지 않습니다.

vmalert 규칙은 `beluga-platform` 차트의 `files/observability/rules/`에 있습니다.

| 그룹 | 경보 |
|---|---|
| 파이프라인 | `ScrapeTargetDown`, `Watchdog`(항상 발생, 평가·전달 경로 확인용) |
| 저장소 | `NodeRootFilesystemLow`, `DataFilesystemLow`(PVC 여유), `NodeRootFilesystemMetricAbsent` |
| CDC WAL | `ReplicationSlotRetainedWALHigh`(warning 512MiB, critical 900MiB), `ReplicationSlotInactive`, `PgWalDirectoryLarge`, `WalArchiveBacklog` |

Alertmanager는 내부 전용이고 기본 수신자가 null입니다. 알림 채널을 직접 설정하기 전까지 경보는 어디로도 전달되지 않습니다. `tests/31`이 Watchdog의 발생과 Alertmanager 수신을 확인합니다.

## GitOps 동기화

- 두 Application은 `selfHeal: true`입니다. 클러스터를 바꾸려면 커밋하고 푸시합니다. 커밋 없는 `kubectl apply`는 되돌아갑니다.
- hook만 바뀐 커밋도 `*-hook-revision` ConfigMap 해시 덕분에 OutOfSync가 되어 전체 자동 동기화가 hook을 다시 실행합니다. 자동 동기화가 돌고 있을 수 있는 동안 Application의 `operation`을 직접 패치하면 hook을 건너뛰는 부분 동기화가 되므로 하지 않습니다.
- `make drift-live`는 라이브 클러스터의 GitOps drift를 읽기 전용으로 점검합니다(`KUBECONFIG` 필요). 분류와 종료 코드는 [운영 도구 레퍼런스](/oss/beluga/tooling)에 있습니다.
- 48·64GB 프로파일의 OpenMetadata와 Trino worker는 `gitops/values/profile-full.yaml`과 `gitops/profiles/full` 오버레이로 Argo CD가 관리합니다. 프로파일을 바꿀 때 부트스트랩은 루트 Application만 적용합니다.

## PostgreSQL 백업

`beluga-data`의 CNPG 클러스터 `postgres-main`(`database` 네임스페이스)은 barman object store로 SeaweedFS 버킷 `beluga-postgres-backups`에 WAL과 데이터를 gzip으로 보관하고, 보존 정책은 `30d`입니다. `ScheduledBackup` `postgres-main-backup`이 cron `0 0 2 * * *`(초 포함 6필드)로 매일 백업합니다. 버킷은 그 버킷의 Admin 권한만 가진 전용 identity를 쓰는 hook Job이 만들고, 백업 identity 자체는 Admin 권한이 없습니다. 버킷은 Object Lock 없이 만들어집니다.

백업 설정(secretKeyRef, WAL 아카이브, 보존)은 `scripts/ci/check-postgres-backup-config.py`가 `make validate`에서 정적으로 검사합니다. 복원을 자동화한 스크립트나 매니페스트는 v0.2.0 저장소에 없고, Manager 감사 DB(`manager-db`)에는 백업이 설정되어 있지 않습니다.

## 리소스 상한

v0.2.0부터 디스크를 쓰는 모든 `emptyDir`에 `sizeLimit`, 모든 컨테이너에 ephemeral-storage request/limit이 있고, 차트가 소유한 네임스페이스에는 LimitRange 기본값이 있습니다. LimitRange는 파드 생성 시점에 적용되므로, 업그레이드 전부터 있던 오퍼레이터 생성 파드는 재시작해야 상한이 붙습니다. 이 변경이 동기화되면 단일 인스턴스 CNPG 클러스터 두 개가 재시작합니다.

## 릴리스 증적

SemVer 태그(`vX.Y.Z`) 푸시가 릴리스 워크플로를 시작합니다. main 조상 여부, 취약점 스캔, `make lint`·`make validate`(라이선스 변경 게이트 포함)를 통과하면 CycloneDX SBOM, 라이선스 인벤토리, 플랫폼 자산 인벤토리, 체크섬이 붙은 증적 번들과 GitHub 빌드 provenance를 만듭니다. 로컬에서는 `make release-evidence`(`RELEASE_VERSION`, `RELEASE_COMMIT` 필요)로 같은 번들을 만들고 `make release-evidence-verify`로 오프라인 검증할 수 있습니다. 게이트 전체 목록은 [검증·보안 게이트](/oss/beluga/validation-gates)에 있습니다.

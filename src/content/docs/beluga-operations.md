---
title: 데이터 운영 가이드
description: dbt·Iceberg 유지보수 DAG 실행, VictoriaMetrics/Grafana 관측성과 vmalert 경보, GitOps 동기화와 리소스 상한 운영 지침.
project: Beluga
path: beluga/operations
order: 1503
lastModified: 2026-12-28
---

# 데이터 운영 가이드

> 기준 버전: Beluga v0.3.0 (2026-12-28 릴리스) · 2026-12-28 확인

Beluga 데이터 플랫폼을 일상적으로 운영할 때의 지침입니다. 클러스터 명령은 공유 `~/.kube/config`가 아니라 저장소 로컬 kubeconfig를 격리 복사해서 쓰는 것이 저장소의 원칙(`AGENTS.md`)입니다.

## v0.2.0 → v0.3.0 업그레이드 주의

**기존 클러스터의 제자리 업그레이드는 시험하지 않았습니다.** v0.3.0의 라이브 증거는 2026-12-28에 삭제 후 재구축한 4노드 Vagrant 랩(32GB 프로필) 한 대뿐입니다. Argo CD는 기본 브랜치를 추적하므로 기존 클러스터에는 동기화하는 즉시 새 이미지가 적용됩니다.

- **PostgreSQL 17 → 18은 제자리 업그레이드가 안 됩니다.** PostgreSQL 18은 17의 데이터로 시작할 수 없습니다. 필요한 PostgreSQL 17 데이터가 있는 클러스터에는 이 릴리스를 동기화하지 않습니다. 클러스터를 재구축(`make down` 후 `make up`, 데이터는 삭제됨)하거나 데이터를 직접 덤프하고 복원해야 하며, 마이그레이션 런북은 없습니다. 오퍼레이터의 제자리 업그레이드 Job은 한 번 관찰했을 때 `Error`로 끝났습니다.
- **k3s 데이터스토어**: 기존 SQLite 클러스터에서 `make up`은 `configs/cluster.env`에 `K3S_DATASTORE=sqlite`를 둘 때까지 멈춥니다. etcd로 옮기려면 재구축하거나 직접 변환합니다(ADR-0017).
- **Flink operator CRD**: Helm은 `crds/`를 갱신하지 않습니다. operator가 1.15.0에서 올라가기 전에 1.16.1 CRD를 `kubectl apply --server-side`로 직접 적용합니다(안 하면 `flinkVersion: v2_3`이 거부됨). operator 자체는 부트스트랩을 다시 돌릴 때 바뀝니다.
- **Flink 잡**: 파이프라인 잡이 활성이면 `flink-sql-submit`이 제출을 건너뛰므로, 새 카탈로그 옵션(`token-exchange-enabled=false`)이 적용되도록 실행 중인 잡을 한 번 취소합니다.
- **동기화 전에 먼저 만들어야 하는 것** (`make up`은 모두 처리합니다):

```bash
bash scripts/gitops/install-barman-cloud-plugin.sh                        # Barman Cloud Plugin
bash scripts/gitops/01-argocd-bootstrap.sh --manager-db-secrets-only      # manager-db 계정·백업 S3 자격
bash scripts/gitops/01-argocd-bootstrap.sh --airflow-log-secrets-only     # Airflow 원격 로그 자격
bash scripts/gitops/01-argocd-bootstrap.sh --alert-receiver-secrets-only  # Alertmanager 포털 수신자
bash scripts/gitops/01-argocd-bootstrap.sh --shop-generator-secrets-only  # 랩의 shop CDC 생성기
```

  `keycloak-manager-quality-reader-secret`은 전용 옵션이 없어 전체 부트스트랩을 다시 실행하거나 `managerQualityReader.enabled`를 끕니다. 없으면 새 Manager 파드가 뜨지 못하고 `beluga-platform` 동기화 전체가 멈춥니다.

- **Kafka**: 평문 리스너(9092)와 선택 외부 리스너(9094, NodePort 30094)가 없어졌습니다. 클라이언트는 TLS와 SCRAM으로 9095를 쓰며 `externalListenerEnabled: true`는 렌더가 실패합니다.
- **게이트웨이**: APISIX는 etcd 없이 standalone으로 동작하고, 컨트롤러가 1분 주기 동기화로 라우트와 인증서를 다시 밀어 넣습니다. APISIX 재시작 뒤의 지연은 측정하지 않았습니다.
- **그 밖의 동작 변경**: `scripts/credentials.sh`는 기본으로 값을 출력하지 않고, `admins` 롤은 `shop`에서 스키마·publication·확장을 만들 수 없으며, `dbt build`는 90일이 지난 `dbt_run_audit` 행을 지웁니다(이전 스냅샷이 7일 뒤 만료되면 되돌릴 수 없음). Airflow triggerer는 기본으로 꺼져 UI에 unhealthy로 보이는 것이 정상입니다.
- **OpenMetadata를 켠 클러스터**: 1.13 → 2.1 데이터베이스 마이그레이션과 OpenSearch 2 → 3 데이터 디렉터리 경로는 시험하지 않았습니다. 인덱스 PVC와 `openmetadata` 데이터베이스를 새로 만듭니다.

## Airflow DAG

v0.3.0의 Airflow 3.4.0은 LocalExecutor(병렬도 4)로 동작하며, 두 DAG는 모두 **활성 상태로 생성**됩니다. 이전에 등록된 클러스터는 일시정지 상태가 유지되므로 직접 켭니다. 태스크 로그는 SeaweedFS의 `airflow-logs` 버킷에 남습니다.

| DAG | 주기 | 실행 identity | 하는 일 |
|---|---|---|---|
| `dbt_shop_medallion` | 매일 | `svc-dbt` | dbt 이미지로 `silver_shop.orders`, `gold_shop.daily_revenue` 빌드, 노드별 결과를 `gold_shop.dbt_run_audit`에 기록(90일 보존). 실패하면 10분 간격으로 두 번 재시도 |
| `iceberg_table_maintenance` | 매시 30분, 동시 실행 1 | `svc-maintenance`(Keycloak 클라이언트 `maintenance`) | 정해진 Iceberg 테이블에 컴팩션과 스냅샷 만료 |

```bash
kubectl -n orchestration exec deployment/airflow-webserver -c airflow -- airflow dags unpause dbt_shop_medallion
kubectl -n orchestration exec deployment/airflow-webserver -c airflow -- airflow dags trigger dbt_shop_medallion --run-id "$DBT_RUN_ID"
```

라이브 테스트 `tests/27`(dbt)과 `tests/28`(유지보수)은 DAG를 직접 실행하지 않고, `DBT_RUN_ID`/`MAINT_RUN_ID`로 넘긴 실행을 관찰합니다.

## Iceberg 테이블 유지보수

유지보수 DAG는 Keycloak client credentials로 토큰을 받아 Trino(8443, TLS 검증)에 붙은 뒤, 여섯 테이블에 차례로 다음 프로시저를 실행합니다.

```sql
ALTER TABLE iceberg.lake.orders EXECUTE optimize;
ALTER TABLE iceberg.lake.orders EXECUTE expire_snapshots(retention_threshold => '7d');
```

대상은 `lake.orders`, `lake.customers`, `lake.events_enriched`, `silver_shop.orders`, `gold_shop.daily_revenue`, `gold_shop.dbt_run_audit`입니다. 새 클러스터에서 dbt 산출물이 아직 없으면 `TABLE_NOT_FOUND`를 건너뛰고, 한 테이블이 Trino 쿼리 오류로 실패해도 나머지를 정비한 뒤 태스크를 실패시킵니다. 이 identity는 정책 컴파일러의 와일드카드 없는 `procedureGrants`로 이 여섯 테이블의 `optimize`·`expire_snapshots`만 허용됩니다(ADR-0008). 테이블을 추가하려면 DAG의 목록과 `policies/resources.yaml`을 함께 바꿔야 합니다.

## 관측성과 경보

- **VictoriaMetrics** v1.158.0: single-node, 보존 7일, PVC 5Gi. vmagent 없이 내장 스크레이프를 씁니다. 관리 엔드포인트(`delete_series`, `snapshot` 등)는 부트스트랩이 만든 랜덤 키가 있어야 열립니다.
- **Grafana**: `grafana.<baseDomain>`, SSO 로그인 전용이며 Keycloak 그룹에 따라 역할이 정해집니다. AGPL-3.0 예외는 수정 없는 업스트림 이미지 사용을 조건으로 라이선스 검토에 기록되어 있습니다.
- **스크레이프 대상**: VictoriaMetrics·Grafana 자신, Argo CD 컴포넌트, cert-manager, OPA, Flink, kubelet·cAdvisor·리소스 메트릭, CNPG exporter(`postgres-main`, `manager-db`), 중앙 로그 저장소와 수집기, 백업 사본 팔로워. Kafka와 Trino 자체 메트릭은 수집하지 않습니다.
- **중앙 로그 저장소**: VictoriaLogs(보존 90일, PVC 20Gi, 데이터 상한 16GiB)와 Fluent Bit가 OPA 결정 로그, APISIX 액세스 로그, Lakekeeper 감사 이벤트, Keycloak 로그를 모읍니다. 분리된 장애 도메인도 Object Lock도 없어 변조에 견디지 않습니다.

vmalert 규칙은 `beluga-platform` 차트의 `files/observability/rules/`에 있습니다.

| 그룹 | 경보 |
|---|---|
| 파이프라인 | `ScrapeTargetDown`, `Watchdog`, Flink 잡·체크포인트 경보(`FlinkNoRunningJobs`, `FlinkJobMissing`, `FlinkCheckpointsStalled` 등), 노드 메모리, 컨테이너 재시작, `ArgoCDAppOutOfSync`/`ArgoCDAppUnhealthy` |
| 서비스 | `ServiceDown`, `KafkaBrokerMissing`, `KafkaQuorumLost`, `KafkaAllBrokersDown` |
| 저장소 | `NodeRootFilesystemLow`, `DataFilesystemLow`(PVC 여유), `KubeletPodEvictions`, `BackupCopySyncStalled` |
| CDC WAL | `ReplicationSlotRetainedWALHigh`(warning 512MiB, critical 900MiB), `ReplicationSlotInactive`, `PgWalDirectoryLarge`, `WalArchiveBacklog` |
| 데이터베이스 | `CNPGDatabaseDown`, base backup 실패·26시간 초과·이력 없음·메트릭 부재 |
| 인증서 | `CertificateNotReady`, `CertificateRenewalOverdue`, `CertificateExpiringSoon`, CA·리프 갱신 전에 시작된 소비자 |
| 로그 | `LogStoreDown`, 수집 중단·전달 실패·디스크 상한 근접 |

Alertmanager는 내부 전용이고, v0.3.0에서는 내부 포털 수신자가 켜져 있어 Beluga Manager의 **플랫폼 경보** 화면에서 볼 수 있습니다(30일 보관). `Watchdog`은 하트비트로 보관합니다. 외부 webhook·Slack 수신자는 기본 꺼짐이므로 설정하기 전까지 클러스터 밖으로는 통지가 나가지 않습니다. `tests/31`이 Watchdog과 포털 전달을 확인합니다. 일부 새 규칙(서비스·DB·인증서 등)의 실제 발화는 라이브로 확인하지 않았습니다.

## GitOps 동기화

- 두 Application은 `selfHeal: true`입니다. 클러스터를 바꾸려면 커밋하고 푸시합니다. 커밋 없는 `kubectl apply`는 되돌아갑니다.
- hook만 바뀐 커밋도 `*-hook-revision` ConfigMap 해시 덕분에 OutOfSync가 되어 전체 자동 동기화가 hook을 다시 실행합니다. 자동 동기화가 돌고 있을 수 있는 동안 Application의 `operation`을 직접 패치하면 hook을 건너뛰는 부분 동기화가 되므로 하지 않습니다.
- `make drift-live`는 라이브 클러스터의 GitOps drift를 읽기 전용으로 점검합니다(`KUBECONFIG` 필요). 분류와 종료 코드는 [운영 도구 레퍼런스](/oss/beluga/tooling)에 있습니다. `ArgoCDAppOutOfSync`(30분)와 `ArgoCDAppUnhealthy`(15분) 경보도 있습니다.
- 48·64GB 프로파일의 OpenMetadata와 Trino worker는 `gitops/values/profile-full.yaml`과 `gitops/profiles/full` 오버레이로 Argo CD가 관리합니다. 프로파일을 바꿀 때 부트스트랩은 루트 Application만 적용합니다.

## PostgreSQL 백업

CNPG 클러스터 두 개(PostgreSQL 18.7)가 Barman Cloud Plugin으로 SeaweedFS에 WAL과 베이스 백업을 30일 보존합니다.

| 클러스터 | 버킷 | 스케줄 |
|---|---|---|
| `database/postgres-main` | `beluga-postgres-backups` | 매일 02:00 |
| `platform-system/manager-db` (감사 DB) | `beluga-manager-db-backups` | 매일 02:30 |

- 두 번째 작은 SeaweedFS(`seaweedfs-backup-copy`)가 `filer.sync`로 두 버킷을 다른 노드에 따라 복사합니다. 삭제도 따라가므로 클러스터 안의 두 번째 장애 도메인일 뿐, 삭제 보호나 클러스터 밖 백업이 아닙니다. **사본에서의 복원은 실행한 적이 없습니다.**
- 복원 훈련은 `RESTORE_DRILL=1 bash tests/34-postgres-restore-verify.sh`로 별도 네임스페이스에 일회용 클러스터를 복구해 확인합니다. `tests/35`는 사본의 크기·MD5 일치를 읽기 전용으로 점검합니다.
- etcd 스냅숏은 `master-1` 디스크에만 있고 복원은 시험하지 않았습니다.

## 리소스 상한

v0.2.0부터 디스크를 쓰는 모든 `emptyDir`에 `sizeLimit`, 모든 컨테이너에 ephemeral-storage request/limit이 있고, 차트가 소유한 네임스페이스에는 LimitRange 기본값이 있습니다. LimitRange는 파드 생성 시점에 적용되므로, 업그레이드 전부터 있던 오퍼레이터 생성 파드는 재시작해야 상한이 붙습니다. v0.3.0 부트스트랩은 인프라 네임스페이스(`argocd`, `metallb-system`, `cert-manager`, `cnpg-system`)에도 LimitRange를 적용합니다. 기존 클러스터는 `scripts/gitops/apply-infra-limitranges.sh`를 실행한 뒤 파드를 재시작해야 합니다. Airflow 컨테이너의 메모리 limit은 3072Mi이며 request(1024Mi)가 실사용보다 낮아 노드 메모리 압박 시 먼저 축출될 수 있습니다.

## 릴리스 증적

SemVer 태그(`vX.Y.Z`) 푸시가 릴리스 워크플로를 시작합니다. main 조상 여부, 취약점 스캔, `make lint`·`make validate`(라이선스 변경 게이트 포함)를 통과하면 CycloneDX SBOM, 라이선스·플랫폼 자산·사이징 리포트, 데이터·API 계약 목록, SAST 결과, 체크섬이 붙은 증적 번들과 GitHub 빌드 provenance를 만듭니다. `make release-evidence`는 v0.3.0부터 GitHub Actions 안에서만 동작하고, 로컬에서는 `make release-evidence-dryrun`으로 시험하며 받은 번들은 `make release-evidence-verify`로 오프라인 검증합니다. 게이트 전체 목록은 [검증·보안 게이트](/oss/beluga/validation-gates)에 있습니다.

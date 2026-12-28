---
title: 장애 대응 가이드
description: CDC 복제 슬롯 WAL로 인한 디스크 압박, 비정상 종료 뒤 Flink HA 크래시 루프, hook 전용 변경, TLS·Colima 문제의 원인과 대응.
project: Beluga
path: beluga/troubleshooting
order: 1504
lastModified: 2026-12-28
---

# 장애 대응 가이드

> 기준 버전: Beluga v0.3.0 (2026-12-28 릴리스) · 2026-12-28 확인

실제로 겪은 장애와 저장소에 기록된 대응 절차를 정리했습니다. 원본은 `docs/runbooks/cdc-slot-wal-retention.md`, `docs/runbooks/flink-ha-broken-checkpoint.md`, `docs/colima-single-node.md`, `docs/mistakes-log.md`, `research/incidents/`입니다. 클러스터를 바꾸는 복구 단계는 저장소 원칙상 사고 대응 승인을 받고 진행합니다.

## 1. CDC 복제 슬롯이 WAL을 붙잡아 디스크가 가득 참

- **증상**: 2026-11-12, 변경이 거의 없던 `shop` DB의 Debezium 슬롯이 WAL 22.85GB를 붙잡았고, 디스크 압박으로 파드가 대량 축출되었습니다. Debezium Connect가 노드 파일시스템에 쓰던 로그가 급증한 것도 함께 확인됐지만, 어느 파일시스템이 먼저 축출 임계값을 넘었는지는 확정되지 않았습니다.
- **예방책**: Debezium 10초 heartbeat, CNPG `max_slot_wal_keep_size=1GB`(뒤처진 슬롯은 무효화되고 재스냅샷이 필요), Connect 로그를 콘솔로 전환하고 ephemeral-storage 상한 적용, `ReplicationSlotRetainedWALHigh` 등 CDC WAL 경보.
- **확인(읽기 전용)**: `bash tests/29-cdc-slot-wal-retention.sh`가 heartbeat 설정, 슬롯 상태와 보존 WAL(1GiB 미만), Connect 로그 크기, 노드 DiskPressure와 여유 공간(20% 이상)을 검사합니다.
- **복구 원칙**: 슬롯을 지우거나 앞당기지 않고, Connect 오프셋을 초기화하지 않고, `pg_wal` 파일을 지우지 않습니다. 관계없는 공간을 확보해 Kafka와 Connect를 되살린 뒤, `confirmed_flush_lsn`이 전진해 보존량이 줄어드는 것을 확인하고 나서 승인된 운영자가 `CHECKPOINT`를 실행합니다. `wal_status=lost`이면 자동 복구를 멈추고 별도 승인된 계획으로 재스냅샷합니다.

```sql
SELECT slot_name, active, wal_status, confirmed_flush_lsn,
       pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn) AS retained_bytes
FROM pg_replication_slots WHERE slot_name = 'beluga_shop_slot';
```

## 2. 비정상 종료 뒤 Flink JobManager 크래시 루프

- **증상**: 2026-11-13 호스트 전원이 끊긴 뒤 JobManager가 읽을 수 없는 HA 체크포인트 핸들 때문에 계속 재시작했습니다. SeaweedFS `fs.verify /buckets`에서 24,577개 중 4개 파일이 손상되었고 모두 Flink 체크포인트였습니다.
- **원인**: Flink Kubernetes HA는 체크포인트를 SeaweedFS에 두고 재시작 시 이어 읽는데, 핸들이 가리키는 객체를 읽을 수 없으면 그대로는 기동하지 못합니다(#412).
- **v0.3.0의 자동 복구**: JobManager init 컨테이너 `ha-handle-guard`가 핸들이 가리키는 객체를 읽어 보고, 유예 시간(300초) 내내 읽히지 않으면 깨진 것으로 확정합니다. 기본값 `flink.haHandleGuard.mode: repair`는 값을 ConfigMap `flink-cluster-ha-guard-backup`에 백업한 뒤 키를 제거해, 해당 잡이 그 체크포인트의 상태 없이 재시작합니다(**상태를 버리는 복구**). 사람이 판단하려면 `report`로 두며, 볼륨 서버가 여러 대인 저장소에도 `report`를 권합니다. Flink 2.x의 `executionPlan-*` 이름도 인식합니다.

```bash
kubectl -n streaming logs -l app=flink-cluster,component=jobmanager -c ha-handle-guard
kubectl -n streaming get configmap flink-cluster-ha-guard-backup -o yaml   # repair가 키를 제거했을 때만 존재
```

- **수동 복구(`report` 모드)**: `streaming` 네임스페이스의 `flink-cluster-<jobid>-config-map` ConfigMap 세 개를 백업하고, 손상된 객체를 가리키는 `checkpointID-…` 키만 지운 뒤 JobManager 파드를 지웁니다. 잡은 체크포인트 상태 없이 Kafka 그룹 오프셋에서 다시 시작합니다. 임의의 체크포인트 키를 지우지 않습니다.
- **경보**: `FlinkNoRunningJobs`, `FlinkJobManagerRestarting`, `FlinkJobMissing`, `FlinkCheckpointsStalled`/`Failing`.

## 3. hook만 바꾼 커밋이 적용되지 않음

- **증상**: WAL 대응 커밋이 hook만 바꿔서 Application이 계속 `Synced`로 남았고, 컨트롤러가 `Skipping auto-sync: application status is Synced`를 남기며 hook을 다시 실행하지 않았습니다(#404).
- **조치**: v0.2.0부터 두 차트가 hook별 SHA-256을 담은 `*-hook-revision` ConfigMap을 렌더해, hook 전용 변경도 OutOfSync와 전체 자동 동기화로 이어집니다. `scripts/ci/check-hook-revisions.py`가 이를 오프라인으로 검사합니다. 커밋을 올린 뒤에는 refresh만 하고, 자동 동기화 중에 `operation`을 손으로 패치하지 않습니다.

## 4. 직접 바꾼 리소스가 되돌아감

두 Application이 `selfHeal: true`이기 때문입니다. 원하는 변경을 커밋하고 푸시합니다. 렌더만 통과하고 실제로는 동작하지 않는 경우를 구분하려고 저장소는 실상태를 조회하는 `tests/`를 따로 둡니다.

## 5. HTTPS 인증서 오류

모든 서비스 인증서는 클러스터 내부 CA가 발급합니다. CA를 신뢰 저장소에 등록하거나 `curl --cacert`로 지정합니다. macOS 시스템 curl은 로그인 키체인을 참조하므로 신뢰 루트를 분리하려 해도 내부 CA를 계속 신뢰할 수 있습니다. 그래서 `tests/10`의 음성 TLS 검사는 OpenSSL과 공개 루트 번들을 씁니다.

## 6. Colima 단일 노드 특유의 문제

- **먼저 조정할 값**: 기본값은 JVM 파드가 컨트롤 플레인 노드를 피하므로 노드 하나에서는 Debezium Connect가 Pending으로 남고 CDC가 멈춥니다. `beluga-data` 값에 `debezium.avoidControlPlane: false`, `flink.avoidControlPlane: false`(OpenMetadata를 켰다면 `openmetadata.avoidControlPlane: false`), `seaweedfs.backupCopy.enabled: false`를 두고, `beluga-platform`에는 `observability.seaweedfsBackupSync.enabled: false`를 둡니다.
- **`tests/01` 실패**: 노드 수 기본값이 4이므로 `EXPECTED_NODES=1`을 줍니다. Pending 파드는 이 값과 관계없이 실패입니다.
- **cilium-operator Pending**: 기본 replica 2개가 노드 하나에서 hostPort를 다툽니다. 해당 실습 환경에서는 `helm upgrade ... --reuse-values --set operator.replicas=1`로 1개로 줄였습니다(GitOps 차트 변경이 아닌 실습 전용 조정). 단일 노드에서 operator를 무작정 rollout restart하지 않습니다.
- **`tests/31` 실패**: 모니터링 파드가 뜬 직후 1분 안에 돌리면 스크레이프와 Watchdog이 준비되지 않아 실패합니다. 준비를 기다린 뒤 실행합니다.
- **게이트웨이 접근 불가**: vz 환경에서는 macOS에서 MetalLB VIP로 가는 경로가 없어, 운영자가 VM 안의 socat 릴레이와 루프백 DNS로 우회했습니다. 이 구성은 저장소가 관리하지 않으며 VM 재시작 뒤 다시 만들어야 합니다.

## 7. `make up`이 SQLite 서버에서 멈춤

- **증상**: v0.2.0으로 만든 클러스터에 v0.3.0의 `make up`을 다시 실행하면, `master-1`이 SQLite로 돌고 있어 etcd로 영구 변환된다는 메시지와 함께 종료합니다. k3s는 변환을 되돌리는 방법을 문서에 두지 않아 의도적으로 막습니다.
- **조치**: 그대로 유지하려면 `configs/cluster.env`에 `K3S_DATASTORE=sqlite`를 둡니다. 호스트의 환경 변수는 노드의 스크립트에 전달되지 않습니다. 변환하려면 ADR-0017을 따릅니다.

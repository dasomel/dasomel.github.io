---
title: 스토리지 & 데이터베이스
description: nfs-csi + nfs-quota-agent, SeaweedFS S3, CloudNativePG와 백업 보호 범위.
project: Narwhal
path: narwhal/storage
order: 1106
lastModified: 2026-12-21
---

# 스토리지 & 데이터베이스

> 기준 버전: narwhal v1.6.0 (2026-12-21 릴리스) · 2026-12-21 확인

Narwhal의 스토리지 계층은 파일(NFS), 객체(SeaweedFS S3), 관계형 DB(CloudNativePG) 세 가지이며 모두 같은 클러스터 안에 있습니다.

<Mermaid chart={`flowchart LR
  PVC["PVC"] --> SC["StorageClass nfs-csi"]
  SC --> NFS["master-1 NFS export\nXFS prjquota"]
  QA["nfs-quota-agent"] -.->|"PVC별 쿼터"| NFS
  DB["CNPG narwhal-db"] --> SC
  DB -->|"barman base + WAL"| S3["SeaweedFS S3"]
  VEL["Velero Kopia"] -->|"bucket velero"| S3
  LOKI["Loki"] -->|"bucket loki"| S3
  TEMPO["Tempo"] -->|"bucket tempo"| S3`} />

## 1. NFS PersistentVolume

- **StorageClass**: 기본 클래스는 `nfs-csi` 하나입니다. provisioner `nfs.csi.k8s.io`(csi-driver-nfs 차트 4.13.6), `reclaimPolicy: Retain`, NFSv3 `hard` 마운트를 씁니다. NFSv4.1은 이 토폴로지에서 서버 세션 해제와 클라이언트 콜백이 서로를 기다리는 교착이 생겨 쓰지 않습니다.
- **NFS 서버**: master-1이 `/srv/nfs/k8s`를 `sync,root_squash`로 export합니다. v1.4.0부터 export는 master-1의 전용 데이터 디스크(새 클러스터 기본 200GB sparse, `NARWHAL_NFS_DISK_GB`)를 XFS `prjquota`로 포맷해 씁니다. etcd와 NFS가 디스크 하나를 함께 쓰다 생긴 I/O 사고 이후의 변경입니다.
- **nfs-quota-agent v0.6.0**: XFS Project Quota로 PVC 요청 크기만큼 디렉터리 용량을 강제합니다.
- **CSI 드라이버 하드닝**: 부트스트랩 설치는 Helm 4 post-renderer(`csi-nfs-postrender`)로 사이드카의 권한 상승을 막고 읽기 전용 루트 파일시스템을 적용합니다. v1.6.0에서는 마운트를 실제로 수행하는 `nfs` 컨테이너도 읽기 전용 루트로 바꾸고, 쓰기가 필요한 `/run`, `/var/lib/nfs`, `/tmp`만 크기 제한 `emptyDir`로 마운트합니다. `privileged`와 `SYS_ADMIN`은 마운트에 필요해 그대로 둡니다.

## 2. SeaweedFS S3 (v4.58)

- 엔드포인트는 `seaweedfs-s3.storage.svc.cluster.local:8333`이며 Velero, CNPG 백업, Loki, Tempo가 사용합니다.
- 클라이언트별 무작위 S3 자격(loki, tempo, velero, cnpg)이 각자의 버킷으로만 제한됩니다.
- master·volume·filer는 각각 레플리카 1개입니다. volume 서버 데이터는 노드 로컬 hostPath이므로 `narwhal.io/seaweedfs-volume=true` 라벨 노드에 고정합니다.
- **UID/GID 10100**: v1.6.0에서 master, filer, S3, volume 서버가 모두 UID/GID 10100의 non-root로 실행됩니다. NFS CSI 드라이버는 `fsGroup`을 적용하지 않으므로, 기존 클러스터는 StatefulSet을 재시작하기 전에 NFS의 root 소유 항목을 `10100:10100`으로 맞춰야 합니다. 기존 volume 데이터는 volume 서버를 멈춘 상태로 라벨 노드에서 한 번 재귀 chown이 필요합니다.
- **S3 게이트웨이 메모리**: Velero 일일 백업 중 `seaweedfs-s3`가 메모리 한도 512Mi에서 OOMKilled된 뒤, 한도를 1Gi로 올리고 `GOMEMLIMIT=896MiB`, `-concurrentUploadLimitMB=128`을 설정했습니다.
- 새로 추가된 S3 Lance 리스너는 쓰지 않으므로 `s3.lancePort: 0`으로 꺼 둡니다.

## 3. CloudNativePG (PostgreSQL)

- CNPG v1.31.0, PostgreSQL 18.7, `database` 네임스페이스의 통합 클러스터 `narwhal-db`(20Gi, `nfs-csi`)입니다.
- HA 프로파일은 인스턴스 2개(Primary 1 + Replica 1)이며 호스트명 기준 anti-affinity를 필수로 요구합니다. single-node 프로파일은 인스턴스 1개입니다.
- 데이터베이스는 `keycloak`, `harbor`, `gitea` 세 개입니다. Keycloak, Harbor, Gitea는 모두 `narwhal-db-rw.database.svc.cluster.local`에 직접 연결하며, v1.6.0에서 예전의 DB용 ExternalName 별칭 세 개를 정리했습니다. `07-cnpg.sh`는 PgBouncer Pooler `narwhal-db-pooler-rw`(transaction 모드)도 함께 만듭니다.
- 백업: barman이 `s3://cnpg-backup/narwhal-db`에 base backup과 WAL을 보내며 `retentionPolicy`는 7일입니다. ScheduledBackup은 `07-cnpg.sh`가 만드는 `narwhal-db-backup`(6필드 cron `0 0 2 * * *`, 매일 02:00) 하나입니다. GitOps에 선언만 되어 있고 실제로 적용된 적이 없던 `narwhal-db-daily` 매니페스트는 v1.6.0에서 지웠고, 이런 주인 없는 백업 스케줄은 정적 검사가 거부합니다.
- **백업 신선도 경보(v1.6.0)**: `CNPGBackupStale`(critical)은 마지막 base backup이 26시간보다 오래됐거나, 가장 오래된 인스턴스 파드가 26시간을 넘었는데 성공한 적이 없거나, 수집기는 살아 있는데 백업 메트릭이 없을 때 울립니다. `CNPGBackupFailed`(warning)는 마지막 실패가 마지막 성공보다 최근일 때 울립니다. `pgdata`는 Velero에서 제외되므로 이전에는 ScheduledBackup이 멈추거나 실패해도 알림이 없었습니다. 대응 절차는 저장소의 `docs/common/database.md`에 있고, 실제 장애 주입으로 검증하지는 않았습니다.
- CNPG 1.31은 내장 `barmanObjectStore`를 가진 마지막 마이너이며 1.32에서 제거됩니다. 다음 CNPG 마이너로 가려면 백업 설정을 먼저 옮겨야 합니다.

## 4. 보호 범위와 한계

NFS `root_squash`에서 Velero는 owner-only 볼륨을 읽지 못하므로 다음 다섯 볼륨은 Velero fs-backup에서 제외됩니다.

| 볼륨 | 대체 보호 |
|---|---|
| CNPG `pgdata` | CNPG barman (v1.6.0부터 신선도 경보) |
| OpenBao `data` | 암호화 raft snapshot (#613, 클러스터마다 수신자 인증서 설정 필요, 복원 드릴 미검증) |
| Gitea `data` | 없음 |
| Harbor jobservice `job-logs` | 없음 |
| SeaweedFS master `data-storage` | 없음 |

v1.6.0 새 설치 리허설에서 `verify-backup.sh`는 16 PASS / 1 FAIL / 4 WARN이었고, FAIL 1개는 아직 활성화하지 않은 OpenBao 스냅샷 수신자였습니다. Velero 1.19.0은 DataUploadResult 정리를 위해 노드 `get, list`와 네임스페이스 범위의 `configmaps` `deletecollection` 권한을 추가로 받고, Velero CRD에는 `Prune=false,Delete=false`가 붙어 Argo CD가 지우지 않습니다.

백업 위치(SeaweedFS)와 보호 대상이 같은 클러스터 장애 영역에 있고 CSI 스냅샷은 꺼져 있습니다. 따라서 이 구성만으로 클러스터·사이트 재해 복구를 보장한다고 보지 않습니다. 백업 스케줄과 복원 절차는 [Day-2 운영 & 재해복구](/oss/narwhal/operations)를 참고하세요.

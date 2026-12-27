---
title: 스토리지 & 데이터베이스
description: nfs-csi + nfs-quota-agent, SeaweedFS S3, CloudNativePG와 백업 보호 범위.
project: Narwhal
path: narwhal/storage
order: 1106
lastModified: 2026-12-28
---

# 스토리지 & 데이터베이스

> 기준 버전: narwhal v1.6.0 (2026-12-21 릴리스) · 2026-12-28 확인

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

- **StorageClass**: 기본 클래스는 `nfs-csi` 하나입니다. provisioner `nfs.csi.k8s.io`(csi-driver-nfs 차트 4.13.6), `reclaimPolicy: Retain`, NFSv3 `hard` 마운트를 씁니다.
- **NFS 서버**: master-1이 `/srv/nfs/k8s`를 `sync,root_squash`로 export합니다. v1.4.0부터 export는 master-1의 전용 데이터 디스크(새 클러스터 기본 200GB sparse, `NARWHAL_NFS_DISK_GB`)를 XFS `prjquota`로 포맷해 씁니다. etcd와 NFS가 디스크 하나를 함께 쓰다 생긴 I/O 사고 이후의 변경입니다.
- **nfs-quota-agent v0.6.0**: XFS Project Quota로 PVC 요청 크기만큼 디렉터리 용량을 강제합니다.

## 2. SeaweedFS S3 (v4.58)

- 엔드포인트는 `seaweedfs-s3.storage.svc.cluster.local:8333`이며 Velero, CNPG 백업, Loki, Tempo가 사용합니다.
- 클라이언트별 무작위 S3 자격(loki, tempo, velero, cnpg)이 각자의 버킷으로만 제한됩니다.
- master·volume·filer는 각각 레플리카 1개입니다. volume 서버 데이터는 노드 로컬 hostPath이므로 `narwhal.io/seaweedfs-volume=true` 라벨 노드에 고정합니다.
- SeaweedFS는 UID 10100 non-root로 실행합니다. 기존 클러스터는 volume 서버를 멈추고 `/ssd/object_store` 소유자를 바꾼 뒤 전환합니다(`docs/runbooks/nfs-xfs-migration.md`).
- S3 게이트웨이는 백업 폭주 때의 OOMKill을 막기 위해 메모리 limit 1Gi와 동시 업로드 상한을 씁니다.

## 3. CloudNativePG (PostgreSQL)

- CNPG v1.31.0, PostgreSQL 18.7, `database` 네임스페이스의 통합 클러스터 `narwhal-db`(20Gi, `nfs-csi`)입니다.
- HA 프로파일은 인스턴스 2개(Primary 1 + Replica 1)이며 호스트명 기준 anti-affinity를 필수로 요구합니다. single-node 프로파일은 인스턴스 1개입니다.
- 애플리케이션 데이터베이스는 `keycloak`, `harbor`, `gitea` 세 개이며 세 애플리케이션은 `narwhal-db-rw` 서비스에 직접 접속합니다. PgBouncer Pooler `narwhal-db-pooler-rw`(transaction 모드)도 함께 배포됩니다.
- 백업: barman이 `s3://cnpg-backup/narwhal-db`에 base backup과 WAL을 보내며 `retentionPolicy`는 7일, ScheduledBackup은 매일 02:00 UTC입니다. 백업이 26시간 넘게 갱신되지 않거나 마지막 실패가 성공보다 새로우면 경보가 울립니다.
- 현재 쓰는 in-tree `barmanObjectStore`는 CNPG 1.32에서 제거되므로 다음 CNPG 업그레이드 전에 전환이 필요합니다.

## 4. 보호 범위와 한계

NFS `root_squash`에서 Velero는 owner-only 볼륨을 읽지 못하므로 다음 볼륨(owner-only 파일 또는 다시 만들 수 있는 캐시)은 Velero fs-backup에서 제외됩니다.

| 볼륨 | 대체 보호 |
|---|---|
| CNPG `pgdata` | CNPG barman |
| OpenBao `data` | 암호화 raft snapshot (#613, 운영자 설정 필요, 복원 드릴 미검증) |
| Gitea `data` | 없음 |
| Harbor jobservice `job-logs` | 없음 |
| SeaweedFS master `data-storage` | 없음 |
| `apisix-etcd` `data` | APISIX CR이 원천이며 Velero가 백업, 재동기화로 복구 |
| `trivy-server` 캐시 | 다시 내려받는 캐시 |

백업 위치(SeaweedFS)와 보호 대상이 같은 클러스터 장애 영역에 있고 CSI 스냅샷은 꺼져 있습니다. 따라서 이 구성만으로 클러스터·사이트 재해 복구를 보장한다고 보지 않습니다. 백업 스케줄과 복원 절차는 [Day-2 운영 & 재해복구](/oss/narwhal/operations)를 참고하세요.

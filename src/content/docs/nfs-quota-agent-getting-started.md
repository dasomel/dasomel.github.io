---
title: 설치 및 설정
description: NFS 서버 노드 준비, 파일시스템 quota 사전 조건, Helm 배포, air-gapped 설치와 첫 적용 검증.
project: NFS Quota Agent
path: nfs-quota-agent/getting-started
order: 1303
lastModified: 2026-12-28
---

# 설치 및 설정

> 기준 버전: nfs-quota-agent v0.7.1 (2026-12-27 릴리스) · 2026-12-28 확인

NFS Quota Agent를 NFS 서버 노드에 배포하고, 실제로 quota가 강제되는지까지 확인하는 절차입니다.

## 1. 사전 조건

- 에이전트는 NFS client가 아니라 **실제 NFS server node**에서 실행되어야 합니다.
- export는 quota를 지원하는 XFS·ext4·Btrfs 위에 있어야 합니다.
- Kubernetes v1.29+: chart가 항상 설치하는 `QuotaPolicy` CRD의 검증 규칙이 CEL `quantity()`를 사용합니다. 저장소의 호환성 기록에서 검증된 버전은 kind 1.32, kind 1.37(XFS만), k3s 1.34~1.36입니다.
- 아키텍처: linux/amd64, linux/arm64가 검증 상태로 기록되어 있습니다.

### 파일시스템 준비

```bash
# 현재 파일시스템과 마운트 옵션 확인
findmnt -T /data -o TARGET,FSTYPE,OPTIONS
```

**XFS** — `prjquota`로 마운트합니다. XFS는 새로 마운트할 때만 quota 옵션을 읽으므로 `mount -o remount,prjquota`는 성공해도 아무것도 바꾸지 않습니다.

```bash
umount /data
mount -o prjquota /dev/sdb1 /data
# /etc/fstab
/dev/sdb1  /data  xfs  defaults,prjquota  0 0
```

**ext4** — project 기능을 켜고 `prjquota`로 마운트합니다(커널 4.5+, e2fsprogs 1.43+).

```bash
umount /data
tune2fs -O project,quota /dev/sdb1
mount -o prjquota /dev/sdb1 /data
```

ext4에서도 `remount,prjquota`는 쓰지 않습니다(마운트 목록에는 보이지만 강제되지 않음). project 기능이 이미 있는데 옵션 없이 마운트됐다면 `quotaon -P /data`로 다음 마운트 전까지 강제를 켤 수 있습니다.

에이전트 Pod은 export를 따로 마운트하고 있으므로, 실행 중에 호스트에서 `umount` 후 다시 마운트하면 성공한 것처럼 보여도 강제가 켜지지 않습니다. 언마운트 전에 릴리스를 제거하거나 노드를 `nodeSelector` 대상에서 빼고, 작업 후 다시 설치합니다. 마운트 옵션 대신 커널에 직접 확인합니다.

```bash
xfs_quota -x -f -c 'state -p' /data   # XFS·ext4: "Enforcement: ON"이어야 함
```

최소 구성 커널에서는 `quota_tree`, `quota_v2` 모듈이 별도 패키지(예: `linux-modules-extra`)에 있을 수 있습니다. ext4 마운트가 실패하면 파일시스템 손상으로 단정하기 전에 `dmesg`와 커널 모듈을 먼저 확인합니다. 또한 ext4 hard limit은 root writer(`CAP_SYS_RESOURCE`)에게 적용되지 않으므로 export에 `root_squash`(기본값)를 유지하고 워크로드를 non-root로 실행합니다.

**Btrfs** — qgroup을 켜고, 각 PV 디렉터리를 subvolume으로 만듭니다. subvolume이 아니면 에이전트가 에러를 반환합니다.

```bash
btrfs quota enable /data
btrfs subvolume show /data/<pv-directory>
```

## 2. Helm 배포

```bash
kubectl label node <nfs-server-node> nfs-server=true

# privileged Pod을 허용하는 전용 네임스페이스
kubectl create namespace nfs-quota-agent
kubectl label namespace nfs-quota-agent pod-security.kubernetes.io/enforce=privileged

helm install nfs-quota-agent ./charts/nfs-quota-agent \
  --namespace nfs-quota-agent \
  --set config.nfsBasePath=/export \
  --set config.nfsServerPath=/data \
  --set nfsExport.hostPath=/data \
  --set config.provisionerName=nfs.csi.k8s.io
```

- 네임스페이스에 `pod-security.kubernetes.io/enforce=privileged` 라벨이 없으면 설치는 성공해도 Pod이 만들어지지 않습니다. 권한 요구와 Kyverno·Gatekeeper 예외는 [보안 및 릴리스 검증](/oss/nfs-quota-agent/security)을 참고하세요.
- 이미지는 `ghcr.io/dasomel/nfs-quota-agent`이며 태그 기본값은 chart의 `appVersion`(0.7.1)입니다.
- v0.7.1부터 chart가 `values.schema.json`으로 값의 타입·형식을 검증합니다(install·upgrade·lint·template). 알 수 없는(오타) 키는 거부하지 않습니다. 게시된 chart는 `oci://ghcr.io/dasomel/charts/nfs-quota-agent`입니다.
- `nodeSelector`(기본 `nfs-server: "true"`)는 비울 수 없습니다. 비우면 렌더 단계에서 실패합니다.
- 컨테이너는 quota 명령 실행을 위해 `privileged: true`로 동작하며, export·`/dev`·`/etc/projects`·`/etc/projid`·상태 디렉터리(`/var/lib/nfs-quota-agent`)를 hostPath로 마운트합니다.
- 이전 Deployment 기반 릴리스에서 올라오는 경우 `helm upgrade`는 Deployment를 지우고 DaemonSet을 새로 만듭니다.

### 주요 values

| Key | 기본값 | 설명 |
|---|---|---|
| `config.nfsBasePath` | `/export` | 컨테이너 안 export 마운트 경로 |
| `config.nfsServerPath` | `/data` | NFS 서버의 export 경로 |
| `nfsExport.hostPath` | `/data` | 호스트의 실제 export 디렉터리 |
| `config.provisionerName` | `nfs.csi.k8s.io` | 처리할 provisioner (바이너리 플래그 기본값은 `cluster.local/nfs-subdir-external-provisioner`) |
| `config.processAllNFS` | `false` | provisioner와 무관하게 모든 NFS PV 처리 (static PV용) |
| `config.syncInterval` | `30s` | 주기 full sync 간격 |
| `config.metricsAddr` | `:9090` | 메트릭·헬스 주소. 비우면 endpoint, probe, 사용량 수집·Event가 모두 꺼짐(v0.7.1) |
| `kubeAPI.qps` / `kubeAPI.burst` | 미설정 | 미설정 시 바이너리 기본값 50/100 사용 |
| `image.digest` | `""` | digest로 이미지 고정(설정 시 `tag` 무시) |
| `webUI.enabled` / `webUI.addr` | `false` / `:8080` | Web UI |
| `webUI.auth.existingSecret` | `""` | Web UI API Bearer 토큰이 든 기존 Secret. 비우면 인증 없음 |
| `audit.enabled` | `false` | 감사 로그 (`/var/log/nfs-quota-agent/audit.log`) |
| `cleanup.enabled` / `cleanup.dryRun` | `false` / `true` | orphan 자동 정리, 기본 dry-run |
| `history.enabled` | `false` | 사용량 이력 (5m 간격, 720h 보존, 오래된 표본은 솎아냄) |
| `policy.enabled` | `false` | Web UI advisory namespace 정책 뷰 |
| `quotaPolicy.enabled` / `quotaPolicy.singleWriter` | `false` / `false` | QuotaPolicy 강제 / status write-back 담당 |
| `events.enabled` | `false` | Kubernetes Events 발행 + RBAC 확장 |
| `ha.activeFile` | `""` | HA active 표시 파일 경로(컨테이너 기준, `state.path` 아래) |
| `metrics.serviceMonitor.enabled` / `metrics.prometheusRule.enabled` | `false` | Prometheus Operator 연동 |
| `dashboard.enabled` | `false` | Grafana 대시보드 ConfigMap |
| `networkPolicy.enabled` | `false` | NetworkPolicy 템플릿 |
| `hostPID` | `false` | 호스트 PID 네임스페이스 공유(기본 끔) |

전체 목록과 각 값이 만드는 인자·리소스는 [Helm 값 레퍼런스](/oss/nfs-quota-agent/helm-values)에 정리되어 있습니다.

### csi-driver-nfs와 함께 쓰기

```yaml
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: nfs-csi
provisioner: nfs.csi.k8s.io
parameters:
  server: nfs-server.example.com
  share: /data
  subDir: ${pvc.metadata.namespace}/${pvc.metadata.name}
reclaimPolicy: Delete
mountOptions:
  - nfsvers=4.1
  - hard
```

이 경우 `/data/default/my-pvc`는 컨테이너 안에서 `/export/default/my-pvc`로 변환되어 quota가 적용됩니다.

## 3. Air-gapped 설치

모든 태그 릴리스는 외부 네트워크가 없는 클러스터용 `nfs-quota-agent-<태그>-offline.tar.gz`(v0.7.1은 `nfs-quota-agent-v0.7.1-offline.tar.gz`)를 함께 배포합니다. 번들에는 멀티아치 이미지 OCI 아카이브, 패키징된 Helm chart, `hack/verify-release.py`, `hack/compatibility-matrix.json`이 들어 있고, release manifest와 번들은 cosign으로 서명됩니다.

```bash
# 번들 안의 검증 스크립트가 아니라 별도로 받은 신뢰 가능한 checkout을 사용
git clone --depth 1 --branch v0.7.1 https://github.com/dasomel/nfs-quota-agent.git /tmp/nqa-verify

python3 /tmp/nqa-verify/hack/verify-release.py \
  --bundle nfs-quota-agent-v0.7.1-offline.tar.gz \
  --manifest release-manifest.json \
  --trusted-root /tmp/nqa-verify/hack/sigstore-trusted-root.json \
  --require-signatures
```

검증 후에는 이미지를 사내 레지스트리로 옮기고(`skopeo copy`), `image.digest`로 chart를 고정해 설치합니다. 상세 절차는 번들의 `BUNDLE-README.md`에 있습니다. 검증 스크립트의 옵션과 릴리스 산출물 목록은 [보안 및 릴리스 검증](/oss/nfs-quota-agent/security)을 참고하세요.

## 4. 첫 적용 검증

DaemonSet이 Running인 것만으로는 성공이 아닙니다. 저장소의 Adoption Guide가 정의하는 첫 성공은 **파일시스템이 한도 초과 쓰기를 실제로 거부하는 것**입니다.

```bash
# 1) 배치 확인 — NFS 서버 노드에만 떠 있어야 함
kubectl -n nfs-quota-agent get daemonset,pods -o wide

# 2) 테스트 PVC 생성 후 PV annotation 확인
kubectl get pv <pv-name> -o jsonpath='{.metadata.annotations.nfs\.io/quota-status}{" "}{.metadata.annotations.nfs\.io/enforced-limit-bytes}{"\n"}'

# 3) 서버 측 quota 리포트
xfs_quota -x -c 'report -p -h' /data     # XFS
repquota -P -s /data                     # ext4
btrfs qgroup show -re /data              # Btrfs

# 4) 한도를 넘겨 써 보기 (10Gi PVC 예)
kubectl exec -it <pod> -- dd if=/dev/zero of=/data/test bs=1M count=15000
```

limit이 강제되지 않으면 v0.7.0부터 에이전트 Pod은 Ready가 되지 않고 PV는 `failed`(`LimitsNotEnforced`)가 됩니다.

`applied` 상태, 양수의 `nfs.io/enforced-limit-bytes`, 일치하는 서버 측 리포트, 그리고 한도 근처에서 실패하는 쓰기까지 확인되어야 합니다.

맞지 않는 부분이 있으면 읽기 전용 `nfs-quota-agent doctor` 명령(v0.7.1)으로 호스트와 설정을 점검합니다. `--nfs-base-path`, `--nfs-server-path`, `--provisioner-name`, `--kubeconfig`는 에이전트와 같게 줍니다.

## 5. 클러스터 밖 NFS 서버

NFS 서버가 Kubernetes 노드가 아니라면 서버에서 바이너리를 직접 실행하거나(systemd 등), 컨테이너로 `--privileged` 실행하거나, 서버를 워커 노드로 join한 뒤 `nodeSelector`로 배치할 수 있습니다. 직접 실행할 때도 kubeconfig, quota 명령, `/etc/projects`·`/etc/projid` 접근, `--state-dir` 경로를 DaemonSet과 같은 수준으로 준비해야 합니다.

GitHub Release의 `nfs-quota-agent-linux-amd64`, `-arm64`, `-armv7` 바이너리를 받아 쓰거나 소스에서 빌드합니다. 호스트에서는 export 경로를 그대로 보므로 보통 `--nfs-base-path`와 `--nfs-server-path`를 같은 값으로 둡니다.

```bash
make build
sudo ./bin/nfs-quota-agent run \
  --kubeconfig=/etc/kubernetes/admin.conf \
  --nfs-base-path=/data --nfs-server-path=/data \
  --provisioner-name=nfs.csi.k8s.io
```

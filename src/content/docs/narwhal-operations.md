---
title: Day-2 운영 & 재해복구
description: Velero·CNPG·OpenBao 백업 스케줄, 복원 명령, Kubernetes 업그레이드 스크립트, 토폴로지, 폐쇄망 번들 스크립트, Harbor 보안 DB 갱신, 재부팅 자동 복구와 알려진 한계.
project: Narwhal
path: narwhal/operations
order: 1107
lastModified: 2026-12-21
---

# Day-2 운영 & 재해복구

> 기준 버전: narwhal v1.6.0 (2026-12-21 릴리스) · 2026-12-21 확인

운영 절차의 기준 문서는 저장소의 `docs/vagrant/operations.md`, `docs/vagrant/disaster-recovery.md`, `docs/common/k8s-upgrade.md`, `docs/runbooks/`입니다. 이 페이지는 v1.6.0 기준 핵심만 요약합니다.

## 1. 백업 스케줄

| 대상 | 방식 | 스케줄 | 보관 |
|---|---|---|---|
| `iam`·`devtools`의 CNPG 라벨 리소스 | Velero `daily-databases` | 매일 01:00 | 14일 |
| 클러스터 전체(`kube-system`·`storage`·`monitoring` 제외) | Velero `daily-full` (Kopia fs-backup) | 매일 02:00 | 7일 |
| PostgreSQL `narwhal-db` | CNPG barman (base + WAL), `07-cnpg.sh`가 만드는 `narwhal-db-backup` | 매일 02:00 UTC | 7일 |
| Gitea (`devtools`) | Velero `daily-gitea` | 매일 03:00 | 14일 |
| Harbor (`devtools`) | Velero `daily-harbor` | 매일 04:00 | 7일 |
| OpenBao raft | 암호화 snapshot CronJob | 매일 04:30 UTC | 최신 7개 |
| `storage` 네임스페이스 | Velero `daily-openbao` | 매일 05:00 | 14일 |

Velero(v1.19.0, AWS 플러그인 v1.15.0) 저장소는 SeaweedFS S3의 `velero` 버킷이며 Velero는 `storage` 네임스페이스에서 돕니다. owner-only 볼륨 다섯 개가 Velero에서 제외되는 이유와 대체 보호는 [스토리지 & 데이터베이스](/oss/narwhal/storage)에 정리했습니다. PostgreSQL 데이터는 Velero가 아니라 CNPG base backup으로만 복구되므로, v1.6.0부터 `CNPGBackupStale`(마지막 base backup이 26시간 초과)과 `CNPGBackupFailed` 경보가 이 경로를 감시합니다(#10).

```bash
vagrant ssh master-1 -c "kubectl get backups.velero.io -n storage"
vagrant ssh master-1 -c "kubectl exec -n storage deployment/velero -- \
  velero restore create --from-backup <backup-name>"
```

`Completed`는 백업 작업이 끝났다는 뜻이지 복원 가능성을 증명하지 않습니다. 네임스페이스를 지우기 전에 Velero가 보호하지 않는 데이터가 있는지 먼저 확인합니다.

## 2. OpenBao 암호화 스냅샷 (#613)

`openbao-snapshot` CronJob이 raft snapshot을 운영자 수신자 인증서로 `openssl cms`(AES-256, RSA-OAEP) 암호화해 PVC `openbao-snapshots`에 쓰고, 이 PVC는 `daily-openbao`로 백업됩니다. 개인키는 클러스터 밖에 두고 GitOps는 수신자 지문(`RECIPIENT_FPR`)을 고정합니다.

- **클러스터마다 활성화**: 수신자 인증서 ConfigMap `storage/openbao-backup-recipient`는 클러스터 내부 상태라 새로 구축할 때마다 다시 적용해야 합니다. 개인키가 VM으로 복사되지 않도록 Phase 2는 이를 자동 적용하지 않고 DEGRADED로 알리며, `verify-backup.sh --section=openbao`는 적용 전까지 FAIL을 냅니다. v1.6.0 신규 설치 리허설의 `verify-backup.sh` FAIL 1건이 바로 이것입니다.
- **`openbao-init` Secret**: unseal 키와 root 토큰이 든 이 Secret은 `velero.io/exclude-from-backup=true` 라벨로 새 Velero 백업에서 제외됩니다. 외부 KMS가 없어 클러스터 안에 남아 있으므로, 재해 복구용 오프라인 사본을 따로 보관해야 합니다. 기존 클러스터는 일회성 라벨 마이그레이션이 필요하고 기존 백업은 TTL 만료까지 남습니다.
- **검증**: CronJob 설정이나 `daily-openbao` 성공만으로 최신 스냅샷과 복원 성공이 입증되지 않으므로 `docs/runbooks/openbao-snapshot-backup.md`에 따라 따로 확인합니다. 복호화와 복구 드릴은 이 런북의 미검증 목록에 있습니다.

## 3. Kubernetes 업그레이드 (`scripts/ops/upgrade-k8s.sh`)

v1.6.0의 기본 설치 버전은 Kubernetes v1.38.0입니다. 기존 클러스터는 운영자 호스트에서 SSH(또는 `--local`)로 실행하는 `upgrade-k8s.sh`로 올립니다. 컨트롤러나 Job은 없고, Portal은 결과 리포트만 읽습니다.

```bash
# 1. 읽기 전용 preflight (기본 모드)
scripts/ops/upgrade-k8s.sh --kubeconfig ~/.kube/config "${NODES[@]}" "${SSH_ARGS[@]}" --target v1.37.4 --preflight --accept-downtime
# 2. 적용 (실패를 고친 뒤에는 --resume)
scripts/ops/upgrade-k8s.sh --kubeconfig ~/.kube/config "${NODES[@]}" "${SSH_ARGS[@]}" --target v1.37.4 --apply --accept-downtime
# 3. 단독 사후 검증 (선택: --with-kube-bench, --with-conformance)
scripts/ops/upgrade-k8s.sh --kubeconfig ~/.kube/config "${NODES[@]}" "${SSH_ARGS[@]}" --verify --target v1.37.4
# 4. 실패 시 출력된 체크포인트 디렉터리로 롤백
scripts/ops/upgrade-k8s.sh --kubeconfig ~/.kube/config "${NODES[@]}" "${SSH_ARGS[@]}" --rollback <BACKUP_DIR>
```

- 한 번 실행에 같은 minor의 패치 또는 정확히 +1 minor만 허용합니다. v1.36.8에서 v1.38.0으로 가려면 v1.37.4를 거쳐 두 번 실행합니다.
- 7일 릴리스 냉각 기간을 `docs/common/compatibility-matrix.json`의 `releaseDates`로 확인합니다. v1.38.0은 소유자 결정으로 기록된 `coolingExceptions` 항목으로만 통과하며, 다른 신규 버전은 여전히 실패합니다.
- control plane이 1대면 `kubeadm upgrade apply` 동안 API가 내려가므로 `--apply`에 `--accept-downtime`이 필요합니다.
- 목표가 v1.37.0 이상이면 preflight가 `kubeadm.k8s.io/v1beta3` 설정을 거부합니다(신규 설치는 이미 `v1beta4`).
- 결과는 `kube-system`의 ConfigMap `narwhal-k8s-upgrade-report`(키 `report.json`)에 기록됩니다.
- 롤백은 매니페스트, 패치, APT 소스, kubeadm 설정, 이전 패키지 버전을 되돌리고, etcd 스냅샷 복원 명령은 출력만 하고 실행하지 않습니다. 끝나지 않은 실행이 있으면 일반 `--apply`는 거부되고 `--resume` 또는 `--rollback`으로 닫아야 합니다.

2026-12-17에 로컬 single 노드 클러스터를 이 스크립트로 v1.36.8 → v1.37.4 → v1.38.0까지 두 번에 올렸습니다(etcd 3.6.8 → 3.7.0 → 3.7.3). 먼저 Velero `daily-full`, CNPG 백업, etcd 스냅샷을 떴고 두 단계 모두 PASS였습니다. 종료 상태는 노드 v1.38.0, etcd 3.7.3-0, CoreDNS v1.15.0, Argo CD 앱 62/62 Synced/Healthy, Certificate 6/6 Ready, `test-sso.sh` 0 FAIL 0 WARN입니다. HA, 폐쇄망, Kakao 경로는 실행하지 않았습니다. 구성 요소별 호환성은 [호환성 행렬 & 업그레이드](/oss/narwhal/upgrade-compatibility)를 참고하세요.

## 4. 로컬 토폴로지

- 기본값은 HA: 컨트롤 플레인 3대(2 vCPU/6GB) + 워커 3대(4 vCPU/8GB)입니다. 저장소 문서는 릴리스와 HA 검증에 HA를 쓰도록 하지만, v1.6.0 릴리스 주기의 라이브 검증은 single 노드에서만 했습니다.
- `NARWHAL_TOPOLOGY=single ./scripts/up.sh`는 10 vCPU/24GB VM 한 대(`NARWHAL_SINGLE_CPUS`, `NARWHAL_SINGLE_MEMORY_MB`로 변경), CNPG 인스턴스 1개, 축소된 레플리카를 쓰며 HA를 제공하지 않습니다.
- 두 프로파일은 IP·VIP·NFS 경로를 공유하므로 동시에 띄우지 않습니다. 전환은 데이터를 백업하고 기존 VM 전체를 파기한 뒤 새로 설치합니다.
- v1.6.0부터 `up.sh`는 모든 노드에 Phase 1 완료 표식(`/var/lib/narwhal/phase1-complete`)이 있을 때만 Phase 2를 시작합니다(#1001). 이 변경 전에 만든 클러스터는 표식이 없어 첫 `up.sh`가 모든 노드에서 Phase 1을 다시 실행합니다.

## 5. 폐쇄망 번들

`scripts/airgap/`이 아키텍처별 번들 디렉터리 `narwhal-airgap-bundle-<arch>`를 만듭니다.

```bash
./scripts/airgap/02-save-images.sh --list scripts/airgap/images.txt
./scripts/airgap/03-save-helm-charts.sh
./scripts/airgap/07-save-binaries.sh
./scripts/airgap/07-save-apt-packages.sh
AIRGAP=1 scripts/up.sh
scripts/test/verify-isolation.sh local
```

v1.6.0 소스의 `images.txt`에는 이미지 106개(아키텍처 공용 목록)가 있고, 차트 탐색 스크립트(`lib/discover-charts.py`)는 Helm 차트 27개를 찾습니다. `09-verify-bundle-completeness.sh`는 이미지 목록, manifest, OCI layout, digest 행이 맞지 않으면 fail-closed로 실패합니다. v1.6.0에서는 Kubernetes v1.38.0 이미지와 30개 이상의 구성 요소 버전이 바뀌었으므로 기존 번들은 다시 만들고 검증해야 합니다. 번들을 같은 자리에서 다시 만들면 예전 차트 `.tgz`가 지워지지 않고, `scripts/common/lib-charts.sh`의 `chart()`가 glob 순서상 첫 파일(보통 가장 오래된 버전)을 고르므로 설치 전에 예전 버전을 지웁니다. v1.6.0 릴리스에서는 번들 빌드와 `AIRGAP=1` 설치를 모두 실행하지 않았습니다.

번들 파이프라인의 스크립트 전체는 다음과 같습니다. 공통 설정은 `00-config.sh`에 있으며 `AIRGAP_REGISTRY`(기본 `registry.airgap.local:5000`), `AIRGAP_ARCH`(기본 `linux/arm64`, 번들 하나에 아키텍처 하나), `AIRGAP_BUNDLE_DIR`(기본 `./narwhal-airgap-bundle-<arch>`), `AIRGAP_BOOTSTRAP_REGISTRY_IMAGE`(기본 `docker.io/library/registry:2`)를 환경 변수로 바꿀 수 있습니다.

| 스크립트 | 역할 |
|---|---|
| `01-generate-image-list.sh [--live [OUT]]` | `images.txt` 생성. `--live`(권장)는 실행 중인 클러스터의 파드 스냅샷에 일시적 Job 이미지와 `kubeadm config images list`를 합칩니다. 인자 없는 정적 스캔은 차트 기본 이미지를 놓칩니다. pause·etcd·coredns 태그는 v1.6.0부터 `lib/kubeadm-images.tsv`의 Kubernetes minor별 행에서 읽으며, 해당 minor 행이 없으면 실패합니다 |
| `02-save-images.sh --list FILE [--out DIR]` | skopeo로 이미지를 OCI layout으로 저장하고 `images.digests.json` 인벤토리를 기록 |
| `03-save-helm-charts.sh [--out DIR]` | Helm 차트 tarball 저장 |
| `04-bootstrap-registry.sh [--addr] [--data] [--bundle]` | Harbor가 뜨기 전까지 이미지를 서빙할 독립 `registry:2` 실행 (레지스트리 이미지는 번들 tar에서 적재) |
| `05-load-images.sh [--bundle] [--registry]` | 번들 이미지를 airgap 레지스트리로 push |
| `06-configure-mirrors.sh [--local-only]` | 업스트림 레지스트리별 containerd `hosts.toml` 미러 설정 |
| `07-save-binaries.sh`, `07-save-apt-packages.sh` | helm·cilium-cli·hubble·yq 바이너리와 원격 매니페스트, OS 패키지 저장 (apt 쪽은 `--docker`, `--ssh`, `--platform`, `--out`) |
| `08-generate-sbom.sh --bundle DIR [--output] [--commit]` | 번들 내용의 CycloneDX SBOM 생성. 이미지별 라이선스는 `lib/component-licenses.tsv`에서 가져옴. v1.6.0부터 `bin/`·`manifests/` 아래 하위 디렉터리, 심볼릭 링크, 특수 파일이 있으면 실패 |
| `09-verify-bundle-completeness.sh [--list] [--bundle] [--digests] [--report]` | 이미지 목록·manifest·OCI layout·digest를 1:1 대조하는 완전성 게이트 |
| `10-verify-image-signatures.sh [--bundle] [--key] [--mode]` | Cosign 서명·SBOM attestation 게이트. `--mode`는 `audit`(기본) 또는 `enforce`, Portal 이미지 공개키는 `keys/cosign.pub` |
| `check-bundle.sh` | 저장소가 요구하는 차트(정확한 버전), 매니페스트, 바이너리가 번들에 있는지 확인. 폐쇄망이 아닌 설치도 차트·바이너리·매니페스트가 든 번들 디렉터리가 필요합니다 |

## 6. Harbor 보안 DB 갱신

`trivy-db-refresh` CronJob(`17 */6 * * *`)이 6시간마다 `trivy-db:2`와 `trivy-java-db:1`을 Harbor `trivy-db` 프로젝트로 복사합니다. v1.6.0에서 이 Job의 skopeo 이미지는 업스트림 재푸시로 digest가 사라진 가변 태그 대신 `quay.io/skopeo/stable:v1.25.1-immutable`에 digest로 고정되었습니다. egress가 없는 Kakao Cloud에서는 렌더링되지 않으며 `scripts/airgap/README.md`의 fetch → promote(`--approved-by`) → push 절차를 씁니다.

새 클러스터는 DB가 Harbor에 들어가기 전까지 `trivy-server`가 CrashLoopBackOff이고 `verify-cluster.sh`가 FAIL 2건을 냅니다. 첫 정기 실행은 설치 후 최대 6시간 뒤이므로 한 번 수동 실행한 뒤 `trivy-server`를 재시작합니다.

```bash
kubectl -n security-system create job --from=cronjob/trivy-db-refresh <이름>
```

## 7. 재부팅 자동 복구와 유령 파드 정리

`06-boot-heal-install.sh`가 프로비저닝 중에 systemd 유닛을 설치하므로, 이후 재부팅 때 별도 조작 없이 동작합니다.

| 유닛 | 대상 | 동작 |
|---|---|---|
| `narwhal-boot-heal.service` | 모든 노드, 부팅 시 1회 | `kubelet.conf`가 없으면(아직 join 전) 즉시 종료. 45초 대기 뒤 kubelet 비활성, `ctr` 응답 없음, 최근 90초 kubelet 로그의 `failed to reserve container name` 2회 이상 중 하나면 containerd → kubelet 재시작, 필요하면 예약된 이름을 쥔 컨테이너를 정리 |
| `narwhal-boot-heal.timer` | 모든 노드, 2분마다 | 같은 스크립트를 `--periodic`(대기 없음)으로 실행해 부팅 뒤 생긴 wedge도 처리 |
| `narwhal-cluster-heal.service` | master-1 | API 서버와 노드 Ready를 최대 300초 기다린 뒤 Unknown·NotReady Cilium 파드와 클러스터 전체의 Unknown 유령 파드를 강제 삭제하고, `platform-system`·`devtools`·`monitoring`·`storage`·`security-system`의 CrashLoopBackOff·CreateContainerError 파드는 graceful 삭제. 조회한 파드가 전부 선택되면 필터 오류로 보고 삭제하지 않음. 최대 450초 수렴을 확인하고 항상 0으로 종료 |

GitOps 쪽에는 `ghost-pod-reaper` CronJob(`kube-system`, 15분마다, 이미지 `alpine/k8s:1.37.4`)이 있습니다. Phase가 `Unknown`인 파드와 Terminating 상태로 `GRACE_MINUTES`(15분)를 넘긴 파드를 강제 삭제하며, `DRY_RUN=true`면 삭제하지 않고 출력만 합니다. 메시 계층을 손으로 복구할 때는 `99-recover-mesh.sh`를 씁니다([운영 도구 레퍼런스](/oss/narwhal/reference)).

## 8. 알려진 한계 (v1.6.0)

v1.6.0 CHANGELOG의 Known limitations를 운영 관점에서 정리했습니다.

- **폐쇄망 설치 미검증**: 번들 빌드와 `AIRGAP=1` 설치를 모두 실행하지 않았습니다. 번들을 같은 자리에서 다시 만들 때 예전 차트를 지워야 하는 문제는 5절에 있습니다.
- **HA(3+3) 미검증**: 라이브 업그레이드 클러스터와 신규 설치 리허설 모두 single 노드였습니다.
- **CNCF 적합성 미실행**: 러너와 고정값은 있지만 v1.38에 대한 conformance 실행이나 제출은 없었습니다([회귀 검증 & 카오스](/oss/narwhal/testing)).
- **운영자가 해야 하는 신규 설치 단계**: Trivy DB 복사(6절)와 클러스터별 OpenBao 스냅샷 수신자 적용(2절).
- **라이브로 끝내지 못한 항목**: Harbor·OpenBao·Keycloak의 PV 소유자와 Trivy 결과(CIS 5.7.3 Lane E2), KSV125 레지스트리 신뢰 결정, APISIX 노드 파일 권한과 신규 설치에서의 노드 파일 권한, 감사 로그 수집량·compactor 삭제·경보 발화, `OSS_UPDATES_UPSTREAM`의 라이브 값, Istio·Keycloak·Cilium 항목의 Trivy 재스캔.

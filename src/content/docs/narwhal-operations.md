---
title: Day-2 운영 & 재해복구
description: Velero·CNPG·OpenBao 백업 스케줄, 복원 명령, 토폴로지, 폐쇄망 번들 스크립트, Harbor 보안 DB 갱신, 재부팅 자동 복구와 알려진 한계.
project: Narwhal
path: narwhal/operations
order: 1107
lastModified: 2026-12-11
---

# Day-2 운영 & 재해복구

> 기준 버전: narwhal v1.5.0 (2026-11-14 릴리스) · 2026-12-11 확인

운영 절차의 기준 문서는 저장소의 `docs/vagrant/operations.md`, `docs/vagrant/disaster-recovery.md`, `docs/runbooks/`입니다. 이 페이지는 v1.5.0 기준 핵심만 요약합니다.

## 1. 백업 스케줄

| 대상 | 방식 | 스케줄 | 보관 |
|---|---|---|---|
| `iam`·`devtools`의 CNPG 라벨 리소스 | Velero `daily-databases` | 매일 01:00 | 14일 |
| 클러스터 전체(`kube-system`·`storage`·`monitoring` 제외) | Velero `daily-full` (Kopia fs-backup) | 매일 02:00 | 7일 |
| PostgreSQL `narwhal-db` | CNPG barman (base + WAL) | 매일 02:00 UTC | 7일 |
| Gitea (`devtools`) | Velero `daily-gitea` | 매일 03:00 | 14일 |
| Harbor (`devtools`) | Velero `daily-harbor` | 매일 04:00 | 7일 |
| OpenBao raft | 암호화 snapshot CronJob | 매일 04:30 UTC | 최신 7개 |
| `storage` 네임스페이스 | Velero `daily-openbao` | 매일 05:00 | 14일 |

Velero 저장소는 SeaweedFS S3의 `velero` 버킷이며 Velero는 `storage` 네임스페이스에서 돕니다. owner-only 볼륨 다섯 개가 Velero에서 제외되는 이유와 대체 보호는 [스토리지 & 데이터베이스](/oss/narwhal/storage)에 정리했습니다.

```bash
vagrant ssh master-1 -c "kubectl get backups.velero.io -n storage"
vagrant ssh master-1 -c "kubectl exec -n storage deployment/velero -- \
  velero restore create --from-backup <backup-name>"
```

`Completed`는 백업 작업이 끝났다는 뜻이지 복원 가능성을 증명하지 않습니다. 네임스페이스를 지우기 전에 Velero가 보호하지 않는 데이터가 있는지 먼저 확인합니다.

## 2. OpenBao 암호화 스냅샷 (#613)

`openbao-snapshot` CronJob이 raft snapshot을 운영자 수신자 인증서로 `openssl cms`(AES-256, RSA-OAEP) 암호화해 PVC `openbao-snapshots`에 쓰고, 이 PVC는 `daily-openbao`로 백업됩니다. 개인키는 클러스터 밖에 두고 GitOps는 수신자 지문(`RECIPIENT_FPR`)을 고정합니다. CronJob 설정이나 `daily-openbao` 성공만으로 최신 스냅샷과 복원 성공이 입증되지 않으므로 `docs/runbooks/openbao-snapshot-backup.md`에 따라 따로 검증합니다. 복원 절차는 아직 드릴로 검증되지 않았고, unseal 키와 root 토큰이 든 `openbao-init` Secret은 여전히 `daily-openbao`에 포함됩니다.

## 3. 로컬 토폴로지 (v1.5.0)

- 기본값은 HA: 컨트롤 플레인 3대(2 vCPU/6GB) + 워커 3대(4 vCPU/8GB)이며 릴리스 검증은 HA로 합니다.
- `NARWHAL_TOPOLOGY=single ./scripts/up.sh`는 10 vCPU/24GB VM 한 대, CNPG 인스턴스 1개, 축소된 레플리카를 쓰며 HA를 제공하지 않습니다.
- 두 프로파일은 IP·VIP·NFS 경로를 공유하므로 동시에 띄우지 않습니다. 전환은 데이터를 백업하고 기존 VM 전체를 파기한 뒤 새로 설치합니다.

## 4. 폐쇄망 번들

`scripts/airgap/`이 아키텍처별 번들 디렉터리 `narwhal-airgap-bundle-<arch>`를 만듭니다.

```bash
./scripts/airgap/02-save-images.sh --list scripts/airgap/images.txt
./scripts/airgap/03-save-helm-charts.sh
./scripts/airgap/07-save-binaries.sh
./scripts/airgap/07-save-apt-packages.sh
AIRGAP=1 scripts/up.sh
scripts/test/verify-isolation.sh local
```

v1.5.0 소스의 `images.txt`에는 이미지 108개(아키텍처 공용 목록)가 있고, 차트 탐색 스크립트(`lib/discover-charts.py`)는 Helm 차트 26개를 찾습니다. `09-verify-bundle-completeness.sh`는 이미지 목록, manifest, OCI layout, digest 행이 맞지 않으면 fail-closed로 실패합니다. v1.5.0에서 busybox·valkey·kong 다이제스트가 바뀌었으므로 기존 번들은 다시 만들고 검증해야 합니다(#611, #663).

번들 파이프라인의 스크립트 전체는 다음과 같습니다. 공통 설정은 `00-config.sh`에 있으며 `AIRGAP_REGISTRY`(기본 `registry.airgap.local:5000`), `AIRGAP_ARCH`(기본 `linux/arm64`, 번들 하나에 아키텍처 하나), `AIRGAP_BUNDLE_DIR`(기본 `./narwhal-airgap-bundle-<arch>`), `AIRGAP_BOOTSTRAP_REGISTRY_IMAGE`(기본 `docker.io/library/registry:2`)를 환경 변수로 바꿀 수 있습니다.

| 스크립트 | 역할 |
|---|---|
| `01-generate-image-list.sh [--live [OUT]]` | `images.txt` 생성. `--live`(권장)는 실행 중인 클러스터의 파드 스냅샷에 일시적 Job 이미지와 `kubeadm config images list`를 합칩니다. 인자 없는 정적 스캔은 차트 기본 이미지를 놓칩니다 |
| `02-save-images.sh --list FILE [--out DIR]` | skopeo로 이미지를 OCI layout으로 저장하고 `images.digests.json` 인벤토리를 기록 |
| `03-save-helm-charts.sh [--out DIR]` | Helm 차트 tarball 저장 |
| `04-bootstrap-registry.sh [--addr] [--data] [--bundle]` | Harbor가 뜨기 전까지 이미지를 서빙할 독립 `registry:2` 실행 (레지스트리 이미지는 번들 tar에서 적재) |
| `05-load-images.sh [--bundle] [--registry]` | 번들 이미지를 airgap 레지스트리로 push |
| `06-configure-mirrors.sh [--local-only]` | 업스트림 레지스트리별 containerd `hosts.toml` 미러 설정 |
| `07-save-binaries.sh`, `07-save-apt-packages.sh` | helm·cilium-cli·hubble·yq 바이너리와 원격 매니페스트, OS 패키지 저장 (apt 쪽은 `--docker`, `--ssh`, `--platform`, `--out`) |
| `08-generate-sbom.sh --bundle DIR [--output] [--commit]` | 번들 내용의 CycloneDX SBOM 생성. 이미지별 라이선스는 `lib/component-licenses.tsv`에서 가져옴 |
| `09-verify-bundle-completeness.sh [--list] [--bundle] [--digests] [--report]` | 이미지 목록·manifest·OCI layout·digest를 1:1 대조하는 완전성 게이트 |
| `10-verify-image-signatures.sh [--bundle] [--key] [--mode]` | Cosign 서명·SBOM attestation 게이트. `--mode`는 `audit`(기본) 또는 `enforce`, Portal 이미지 공개키는 `keys/cosign.pub` |
| `check-bundle.sh` | 저장소가 요구하는 차트(정확한 버전), 매니페스트, 바이너리가 번들에 있는지 확인 |

## 5. Harbor 보안 DB 갱신

`trivy-db-refresh` CronJob이 6시간마다 `trivy-db:2`와 `trivy-java-db:1`을 Harbor `trivy-db` 프로젝트로 복사합니다. egress가 없는 Kakao Cloud에서는 렌더링되지 않으며 `scripts/airgap/README.md`의 fetch → promote(`--approved-by`) → push 절차를 씁니다. 새 클러스터는 첫 실행 전까지 `trivy-server`가 CrashLoopBackOff이므로 한 번 수동 실행합니다.

```bash
kubectl -n security-system create job --from=cronjob/trivy-db-refresh <이름>
```

## 6. 재부팅 자동 복구와 유령 파드 정리

`06-boot-heal-install.sh`가 프로비저닝 중에 systemd 유닛을 설치하므로, 이후 재부팅 때 별도 조작 없이 동작합니다.

| 유닛 | 대상 | 동작 |
|---|---|---|
| `narwhal-boot-heal.service` | 모든 노드, 부팅 시 1회 | `kubelet.conf`가 없으면(아직 join 전) 즉시 종료. 45초 대기 뒤 kubelet 비활성, `ctr` 응답 없음, 최근 90초 kubelet 로그의 `failed to reserve container name` 2회 이상 중 하나면 containerd → kubelet 재시작, 필요하면 예약된 이름을 쥔 컨테이너를 정리 |
| `narwhal-boot-heal.timer` | 모든 노드, 2분마다 | 같은 스크립트를 `--periodic`(대기 없음)으로 실행해 부팅 뒤 생긴 wedge도 처리 |
| `narwhal-cluster-heal.service` | master-1 | API 서버와 노드 Ready를 최대 300초 기다린 뒤 Unknown·NotReady Cilium 파드와 클러스터 전체의 Unknown 유령 파드를 강제 삭제하고, `platform-system`·`devtools`·`monitoring`·`storage`·`security-system`의 CrashLoopBackOff·CreateContainerError 파드는 graceful 삭제. 조회한 파드가 전부 선택되면 필터 오류로 보고 삭제하지 않음. 최대 450초 수렴을 확인하고 항상 0으로 종료 |

GitOps 쪽에는 `ghost-pod-reaper` CronJob(`kube-system`, 15분마다)이 있습니다. Phase가 `Unknown`인 파드와 Terminating 상태로 `GRACE_MINUTES`(15분)를 넘긴 파드를 강제 삭제하며, `DRY_RUN=true`면 삭제하지 않고 출력만 합니다. 메시 계층을 손으로 복구할 때는 `99-recover-mesh.sh`를 씁니다([운영 도구 레퍼런스](/oss/narwhal/reference)).

## 7. 알려진 한계 (v1.5.0)

- **#657**: 전체 백업 성공은 추적 중입니다. `PartiallyFailed`를 실패로 취급하고 전체 백업과 복원 경로를 검증합니다.
- **#656**: API 연결 장애 뒤 Keycloak Operator가 계속 NotReady일 수 있습니다. 호스트 CPU 경합이 로컬 etcd 리더 변경의 원인으로 의심됩니다(#660).
- **#659**: 팀 매핑이 없는 개발자는 developer 역할의 넓은 기본 namespace 범위를 씁니다. 테넌트 격리에는 `roleDefaults`를 좁히고 팀 매핑을 설정해야 합니다.

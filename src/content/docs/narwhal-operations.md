---
title: Day-2 운영 & 재해복구
description: Velero·CNPG·OpenBao 백업 스케줄, 복원 명령, 토폴로지, 폐쇄망 번들 스크립트, Harbor 보안 DB 갱신, 재부팅 자동 복구와 알려진 한계.
project: Narwhal
path: narwhal/operations
order: 1107
lastModified: 2026-12-28
---

# Day-2 운영 & 재해복구

> 기준 버전: narwhal v1.6.0 (2026-12-21 릴리스) · 2026-12-28 확인

운영 절차의 기준 문서는 저장소의 `docs/vagrant/operations.md`, `docs/vagrant/disaster-recovery.md`, `docs/runbooks/`입니다. 이 페이지는 v1.6.0 기준 핵심만 요약합니다.

## 1. 백업 스케줄

| 대상 | 방식 | 스케줄 | 보관 |
|---|---|---|---|
| **실제 백업 대상 없음**(아래 참고) | Velero `daily-databases` | 매일 01:00 | 14일 |
| 클러스터 전체(`kube-system`·`storage`·`monitoring` 제외) | Velero `daily-full` (Kopia fs-backup) | 매일 02:00 | 7일 |
| PostgreSQL `narwhal-db` | CNPG barman (base + WAL) | 매일 02:00 UTC | 7일 |
| Gitea Kubernetes 리소스(**저장소 데이터 제외**, 아래 참고) | Velero `daily-gitea` | 매일 03:00 | 14일 |
| Harbor (`devtools`) | Velero `daily-harbor` | 매일 04:00 | 7일 |
| OpenBao raft | 암호화 snapshot CronJob | 매일 04:30 UTC | 최신 7개 |
| `storage` 네임스페이스 | Velero `daily-openbao` | 매일 05:00 | 14일 |

Velero 저장소는 SeaweedFS S3의 `velero` 버킷이며 Velero는 `storage` 네임스페이스에서 돕니다. owner-only·캐시 볼륨 일부가 Velero에서 제외되는 이유와 대체 보호는 [스토리지 & 데이터베이스](/oss/narwhal/storage)에 정리했습니다.

```bash
vagrant ssh master-1 -c "kubectl get backups.velero.io -n storage"
vagrant ssh master-1 -c "kubectl exec -n storage deployment/velero -- \
  /velero restore create --from-backup <backup-name>"
```

Velero 이미지의 실행 파일은 PATH에 없으므로 `/velero`로 부릅니다. v1.6.0 저장소의 런북에는 `velero`로 적혀 있어 그대로 실행하면 실패합니다(main에서 수정, [PR #1209](https://github.com/dasomel/narwhal/pull/1209)).

**v1.6.0의 `daily-databases`는 `Completed`로 끝나도 항목을 0개 백업합니다.** `iam`·`devtools`에서 CNPG 라벨을 찾지만 `narwhal-db`는 `database` 네임스페이스에 있기 때문입니다. PostgreSQL은 위 표의 CNPG barman 백업(base + WAL)이 보호하므로, DB 복구에는 그쪽을 쓰고 `daily-databases`를 근거로 삼지 마십시오. main에서는 이 스케줄을 제거했습니다([PR #1208](https://github.com/dasomel/narwhal/pull/1208), 미릴리스). 다른 백업도 항목 수가 0이 아닌지 확인합니다.

```bash
vagrant ssh master-1 -c "kubectl get backups.velero.io -n storage \
  -o custom-columns=NAME:.metadata.name,PHASE:.status.phase,ITEMS:.status.progress.itemsBackedUp"
```

**v1.6.0에는 Gitea 저장소 데이터의 자동 백업이 없습니다.** Git 저장소가 든 `data` 볼륨은 owner-only라 Velero 파일 백업에서 제외되고 대체 백업도 없습니다([보호 범위](/oss/narwhal/storage)). DB만 CNPG 백업에 들어갑니다. GitOps 원본을 포함한 중요한 저장소는 클러스터 밖에 따로 mirror나 clone을 두십시오. main에는 매일 암호화해 백업하는 CronJob이 추가됐습니다([PR #1211](https://github.com/dasomel/narwhal/pull/1211), 미릴리스).

`Completed`는 백업 작업이 끝났다는 뜻이지 복원 가능성을 증명하지 않습니다. 네임스페이스를 지우기 전에 Velero가 보호하지 않는 데이터가 있는지 먼저 확인합니다.

## 2. OpenBao 암호화 스냅샷 (#613)

`openbao-snapshot` CronJob이 raft snapshot을 운영자 수신자 인증서로 `openssl cms`(AES-256, RSA-OAEP) 암호화해 PVC `openbao-snapshots`에 쓰고, 이 PVC는 `daily-openbao`로 백업됩니다. 개인키는 클러스터 밖에 두고 GitOps는 수신자 지문(`RECIPIENT_FPR`)을 고정합니다. CronJob 설정이나 `daily-openbao` 성공만으로 최신 스냅샷과 복원 성공이 입증되지 않으므로 `docs/runbooks/openbao-snapshot-backup.md`에 따라 따로 검증합니다. 복원 절차는 아직 드릴로 검증되지 않았습니다. unseal 키와 root 토큰이 든 `openbao-init` Secret은 `velero.io/exclude-from-backup` 라벨로 새 백업에서 제외됩니다(기존 클러스터는 일회성 마이그레이션이 필요하고, 옛 백업에는 TTL 만료까지 남습니다). 수신자 인증서는 클러스터마다 직접 활성화해야 하며, 누락·불일치·신선도 초과는 `verify-cluster.sh`·`verify-backup.sh`와 `OpenBaoSnapshotBackupStale` 경보가 알려 줍니다.

## 3. 로컬 토폴로지

- 기본값은 HA: 컨트롤 플레인 3대(2 vCPU/6GB) + 워커 3대(4 vCPU/8GB)입니다. 다만 v1.6.0 릴리스 검증은 single에서만 했습니다.
- `NARWHAL_TOPOLOGY=single ./scripts/up.sh`는 10 vCPU/24GB VM 한 대, CNPG 인스턴스 1개, 축소된 레플리카를 쓰며 HA를 제공하지 않습니다.
- 두 프로파일은 IP·VIP·NFS 경로를 공유하므로 동시에 띄우지 않습니다. 전환은 데이터를 백업하고 기존 VM 전체를 파기한 뒤 새로 설치합니다.

## 4. 폐쇄망 번들

`scripts/airgap/`이 아키텍처별 번들 디렉터리 `narwhal-airgap-bundle-<arch>`를 만듭니다.

```bash
./scripts/airgap/02-save-images.sh --list scripts/airgap/images.txt
./scripts/airgap/03-save-helm-charts.sh
./scripts/airgap/07-save-binaries.sh
./scripts/airgap/07-save-apt-packages.sh
# AIRGAP=1 설치 전에 게스트가 닿는 미러 레지스트리(Vagrantfile 기본 192.168.56.1:5001)를 띄우고 채움
./scripts/airgap/04-bootstrap-registry.sh --addr 192.168.56.1:5001 --data "$HOME/narwhal-airgap-registry"
./scripts/airgap/05-load-images.sh --registry 192.168.56.1:5001
AIRGAP=1 scripts/up.sh
scripts/test/verify-isolation.sh local
```

v1.6.0 소스의 `images.txt`에는 이미지 106개(아키텍처 공용 목록)가 있고, 차트 탐색 스크립트(`lib/discover-charts.py`)는 차트 27개(Helm 저장소 26, git 1)를 찾습니다. `09-verify-bundle-completeness.sh`는 이미지 목록, manifest, OCI layout, digest 행이 맞지 않으면 fail-closed로 실패합니다. v1.6.0은 컴포넌트 30개 이상을 올렸으므로 기존 번들은 다시 만들고 검증해야 합니다. 번들을 제자리에서 다시 만들면 옛 차트 `.tgz`가 남으므로 지우고 만듭니다. v1.6.0에서는 번들 빌드와 `AIRGAP=1` 설치를 모두 검증하지 않았습니다.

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
| `08-generate-sbom.sh --bundle DIR [--output] [--spdx-output] [--evidence-output] [--commit]` | 번들 내용의 CycloneDX·SPDX SBOM과 증적 파일 생성. 라이선스 판정은 `configs/license-policy.json`, 이미지별 라이선스는 `lib/component-licenses.tsv` |
| `09-verify-bundle-completeness.sh [--list] [--bundle] [--digests] [--report]` 등 | 이미지 목록·manifest·OCI layout·digest를 1:1 대조하는 완전성 게이트. `--policy`, `--sbom-cdx`, `--sbom-spdx`, `--evidence`, `--vuln-report`도 받음 |
| `10-verify-image-signatures.sh [--bundle] [--key] [--mode]` | Cosign 서명·SBOM attestation 게이트. `--mode`는 `audit`(기본) 또는 `enforce`, Portal 이미지 공개키는 `keys/cosign.pub` |
| `check-bundle.sh` | 저장소가 요구하는 차트(정확한 버전), 매니페스트, 바이너리가 번들에 있는지 확인 |

## 5. Harbor 보안 DB 갱신

`trivy-db-refresh` CronJob이 6시간마다 `trivy-db:2`와 `trivy-java-db:1`을 Harbor `trivy-db` 프로젝트로 복사합니다. egress가 없는 Kakao Cloud에서는 렌더링되지 않으며 `scripts/airgap/README.md`의 fetch → promote(`--approved-by`) → push 절차를 씁니다. v1.6.0의 promote는 스키마·호환성·완전성·신선도·digest를 복사 전후로 확인하며, 옛 manifest v1 번들은 다시 fetch해야 합니다. 새 클러스터는 첫 실행 전까지 `trivy-server`가 CrashLoopBackOff이므로 한 번 수동 실행합니다.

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

## 7. 알려진 한계 (v1.6.0)

- 폐쇄망 번들 빌드와 `AIRGAP=1` 설치, HA(3+3) 토폴로지, CNCF conformance(1.38)는 이번 릴리스에서 실행하지 않았습니다.
- 새로 설치한 클러스터에는 운영자 작업이 두 가지 남습니다. Trivy DB 복사(5절)와 클러스터별 OpenBao 스냅샷 수신자 등록(2절)입니다.
- 일부 라이브 검증이 남아 있습니다. Harbor·OpenBao·Keycloak의 PV 소유권과 Trivy 결과, 감사 로그 수집량·삭제·경보 발화 등입니다.
- v1.5.0에서 열려 있던 문제 중 #656(Keycloak Operator NotReady)은 liveness probe 변경으로, #659(팀 매핑 없는 개발자의 넓은 조회 범위)는 빈 범위 부여로 해결됐습니다. #657(전체 백업 PartiallyFailed)은 수동 전체 백업이 `Completed`로 끝나 닫혔고 이후 첫 예약 백업도 `Completed`였지만, 복원은 검증되지 않았습니다.

---
title: 운영 도구 레퍼런스
description: Make 타깃, 운영·유지보수 스크립트, 키 회전, 단일 목적 검증 스크립트와 narwhalctl 이벤트 계약 검증기.
project: Narwhal
path: narwhal/reference
order: 1111
lastModified: 2026-12-28
---

# 운영 도구 레퍼런스

> 기준 버전: narwhal v1.6.0 (2026-12-21 릴리스) · 2026-12-28 확인

설치 스크립트(`scripts/cluster/`의 번호 붙은 단계)와 회귀 스위트 외에, 저장소에는 운영자가 직접 실행하는 도구가 있습니다. 이 페이지는 그 도구들의 용도와 인자를 정리합니다. 설치 순서는 [설치 & 구성](/oss/narwhal/installation), 검증 스위트는 [회귀 검증 & 카오스](/oss/narwhal/testing)를 참고하세요.

## 1. Make 타깃

`Makefile`의 타깃은 실제로 있는 검사·스크립트를 감싸거나, 아직 구현되지 않은 것은 그렇다고 출력만 합니다.

| 타깃 | 동작 |
|---|---|
| `make lint` | `scripts/` 전체 shellcheck(`--severity=warning`)와 `gitops/apps`, `gitops/resources` yamllint |
| `make validate` | `ruby -c Vagrantfile`, GitOps YAML을 `yq`로 파싱 |
| `make test` | `regression-check-kakao.sh --static`을 JSON 리포트와 함께 실행하고 라이브 클러스터 검증 명령을 안내 |
| `make e2e` | `regression-check-kakao.sh` 전체(정적 + 런타임, 클러스터 필요) |
| `make security` | `scripts/`, `gitops/`에서 하드코딩된 `password:` 값과 개인키 블록만 찾는 좁은 grep (시크릿 스캐너 대체 아님) |
| `make license-offline` / `make license` | `license-offline`은 라이선스 정책과 SBOM 인벤토리 완전성을 네트워크 없이 검사. `license`는 여기에 `component-licenses.tsv`의 업스트림 재확인(`--check`)을 더함 |
| `make versions` | `versions/*.yaml`에서 `VERSIONS.md` 표와 Portal의 OSS 버전 JSON을 다시 생성 |
| `make sbom BUNDLE=<dir>` | 조립된 폐쇄망 번들의 CycloneDX SBOM 생성 |
| `make clean` | 로컬 `narwhal-airgap-bundle-*` 삭제 (실행 중인 VM은 건드리지 않음) |
| `make build` / `package` / `release` / `attest` / `fmt` | 단일 빌드 산출물, 자동 태그 푸시, 서명·provenance, 포매터가 없다는 안내만 출력 |
| `make research-check` | 리서치 증거 기록 검사 |

릴리스는 `v*` 태그를 푸시하면 워크플로가 CHANGELOG의 해당 절을 릴리스 노트로 쓰며, 절이 비어 있으면 실패합니다. v1.6.0 릴리스에는 `sbom.cdx.json`, `sbom.spdx.json`, `release-evidence.json`과 각 `.sha256`이 첨부돼 있습니다. `make attest`가 안내하듯 서명과 빌드 provenance attestation은 없습니다.

## 2. 호스트·노드 점검

| 스크립트 | 용도 |
|---|---|
| `scripts/ops/check-vm-disk.sh [--strict]` | VM 디스크(sparse linked clone)가 게스트 사용량보다 크게 불었거나 호스트 여유가 부족하면 `[WARN]`. 기본은 항상 0으로 끝나고 `--strict`는 경고 시 1. 임계값 `VM_DISK_WARN_GAP_GB`(30), `VM_DISK_WARN_ABS_GB`(120), `VM_DISK_MIN_FREE_GB`(40) |
| `scripts/test/preflight-host.sh` | macOS 호스트에서 kind 클러스터 실행 여부, 1분 부하(`PREFLIGHT_MAX_LOAD`, 기본 10), 메모리 여유율(`PREFLIGHT_MIN_MEMFREE`, 기본 20%), `kubectl get nodes` 확인. k6·카오스 러너가 먼저 호출 |
| `scripts/cluster/patch-apiserver-memory.sh` | kube-apiserver static pod에 소프트 한도 `GOMEMLIMIT`(기본 `2GiB`, `GOMEMLIMIT_VALUE`)와 메모리 request(기본 `1Gi`, `MEMORY_REQUEST`)를 넣음. 컨테이너 memory limit은 일부러 걸지 않음. 클러스터 init·control plane join 때 호출되며 이미 있으면 아무것도 하지 않음 |
| `scripts/cluster/harden-node-files.sh` | CIS 노드 파일 권한(1.1.9 CNI 설정, 1.1.12 etcd 디렉터리, 1.1.19~21 PKI 디렉터리·인증서·키, 4.1.1 kubelet 서비스, 4.1.7 CA, 4.1.9 kubelet 설정)을 600, `root:root`, `etcd:etcd`로 조정. 멱등, 항목별 실패는 치명적이지 않음 |

## 3. 복구·정렬

| 스크립트 | 용도 |
|---|---|
| `scripts/cluster/99-recover-mesh.sh` | 워커 손실, istiod 장애, ztunnel·istio-cni DaemonSet 문제, 멈춘 Terminating 파드, ServiceAccount 토큰 인증이 깨진 파드를 정리하는 멱등 복구. `WAIT_TIMEOUT`(180s), `GHOST_GRACE_MINUTES`(10) |
| `scripts/cluster/nfs-root-squash-align.sh [--apply]` | master-1에서 root로 실행. `root_squash` export에 맞게 각 nfs-csi PV 디렉터리의 root 소유 항목을 워크로드 UID로 바꿈. 기본은 계획만 출력하는 dry run, `/etc/exports`는 건드리지 않음. 종료 코드 0 정상, 1 오류, 3 건너뛴 PV, 4 읽을 수 없는 PV |

재부팅 뒤 자동으로 도는 복구 유닛(boot-heal, cluster-heal)은 [Day-2 운영 & 재해복구](/oss/narwhal/operations)에 정리했습니다.

### 업그레이드와 하드닝 (v1.6.0)

기존 클러스터를 설치 스크립트의 상태에 맞추는 도구입니다. 대부분 dry run이 기본이며 적용 전에 각 런북을 확인합니다.

| 스크립트 (`scripts/ops/`) | 용도 |
|---|---|
| `upgrade-k8s.sh` | 게이트가 있는 Kubernetes 업그레이드. 절차는 [호환성 행렬 & 업그레이드](/oss/narwhal/upgrade-compatibility) |
| `reconcile-cilium-hardening.sh` | 기존 클러스터의 Cilium 하드닝·라우팅 값 정렬. minor 업그레이드는 preflight 확인 인자가 필요 |
| `apply-control-plane-security-context.sh`, `apply-control-plane-flags.sh`, `apply-apiserver-admission.sh` | 컨트롤 플레인 static Pod 보안 설정, 플래그, admission 설정 적용 |
| `apply-kubelet-kernel-defaults.sh`, `apply-kubelet-serving-tls.sh` | kubelet `protectKernelDefaults`, CA 서명 서빙 인증서를 단계별 적용 |
| `apisix-etcd-tls-rollout.sh` | `apisix-etcd` mTLS 전환 (fail-closed, 백업·롤백 포함) |
| `migrate-pv-ownership.sh` | 워크로드 UID 변경에 맞춰 NFS PV 소유권 이전 |
| `move-system-addons.sh` | `metrics-server`와 `kubelet-csr-approver`를 `platform-system`으로 이동 |
| `render-cis-benchmark.py`, `cis-benchmark-recorder.sh` | kube-bench 결과 기록 CronJob 생성·실행 |

`scripts/test/conformance/run-conformance.sh`는 CNCF conformance 실행기이지만 v1.38.0에 대해 실행하거나 제출한 적은 없습니다.

## 4. 키와 자격 증명 회전

| 스크립트 | 용도 |
|---|---|
| `scripts/cluster/rotate-apisix-admin-key.sh` | APISIX Admin API의 admin·viewer 키를 새 난수로 교체. Secret `apisix-admin-key` → APISIX 설정 → APISIX 재시작 → ingress controller 재시작 → Portal Secret 재동기화 순서로 진행하고, 옛 키 401 · 새 키 200을 확인. 중간 실패 시 이전 키로 되돌림. 키 값은 argv나 터미널에 나오지 않음 |
| `scripts/ops/rotate-etcd-encryption-key.sh [--dry-run] <master-ip>...` | master-1에서 sudo로 실행. etcd Secret 암호화 키(`/etc/kubernetes/enc/encryption-config.yaml`)를 단계별로 회전하며, 완료 단계와 새 키 이름만 `/var/lib/narwhal/etcd-encryption-rotation.state`에 기록해 재실행 시 이어서 진행. `PROVIDER=kakao`면 SSH 사용자 `ubuntu` |
| `scripts/ops/openbao-backup-keygen.sh [--no-passphrase] <key-path> [cert-path]` | OpenBao 스냅샷 암호화용 RSA-4096 자체 서명 인증서와 개인키를 로컬에서 만들고 인증서만 ConfigMap `storage/openbao-backup-recipient`로 적용. 개인키는 지정 경로에만 쓰이며 기본으로 passphrase를 묻습니다. 유효기간 `DAYS`(기본 3650일), 만료된 인증서는 백업 Job이 거부 |

## 5. 설정 검증과 생성기

| 스크립트 | 용도 |
|---|---|
| `scripts/cluster/validate-keycloak-clients.sh [realm]` | 예상 밖의 ROPC(`directAccessGrantsEnabled`) 클라이언트와 와일드카드·상대 `webOrigins` 클라이언트가 0개인지 확인. `--input <json>`으로 오프라인 검사 |
| `scripts/cluster/preflight-keycloak-oidc-tls.sh [--live]` | Argo CD와 APISIX의 Keycloak OIDC TLS 검증·CA 신뢰 체인 전제를 매니페스트에서 확인 |
| `scripts/cluster/preflight-cert-manager-upgrade.sh` | cert-manager 업그레이드 전 GitOps 선언(원하는 상태)만 검사. 라이브 상태는 따로 확인해야 함 |
| `scripts/cluster/capture-cert-manager-upgrade-checkpoint.sh --output <dir>` | cert-manager 차트를 바꾸기 전 GitOps 롤백 입력을 새 디렉터리(이미 있으면 거부)에 저장. 자동 롤백은 하지 않음 |
| `scripts/ops/gen-velero-rbac.py <snapshot> [-o out] [--check]` | `kubectl api-resources --verbs=list -o wide` 결과에서 Velero 서버 RBAC를 생성. events, leases, token·access review 같은 리소스는 이유와 함께 제외 목록에 있음 |
| `scripts/gitops/apply-topology.sh` | GitOps 사본(또는 CNPG 부트스트랩 매니페스트)에 single 프로파일의 축소 레플리카를 적용. HA에서는 바이트 단위로 변화 없음 |

## 6. 단일 목적 검증 (`scripts/verify/`)

| 스크립트 | 확인 내용 |
|---|---|
| `etcd-encryption-check.sh [--strict]` | EncryptionConfiguration의 첫 provider가 `identity`가 아닌지, 키 파일 상태, etcd에 저장된 Secret 원본 값이 `k8s:enc:` 접두어로 암호화됐는지 |
| `kubelet-authz-check.sh` | control plane 노드에서 sudo. 익명 요청이 401인지, `NodeRestriction` admission이 켜졌는지 (`--self-test` 제공) |
| `ambient-netpol-check.sh` | `CiliumClusterwideNetworkPolicy allow-ambient-kubelet-probes`가 `169.254.7.127/32` 프로브를 허용하는지 |
| `pod-cidr-consistency-check.sh` | `POD_NETWORK_CIDR`(기본 `10.244.0.0/16`)가 kubeadm `podSubnet`, CiliumNode 할당과 일치하는지 |
| `nfs-nonroot-write-check.sh` | 비root(UID 26) 파드가 nfs-csi PVC에 쓸 수 있는지와 공유 루트 모드 |
| `nfs-client-statd-check.sh` | 각 노드의 NFS 클라이언트 statd 상태 (`NODE_DEBUG_IMAGE`, 기본 `ubuntu:24.04`) |
| `static-pod-manifest-check.sh --expected FILE` | kubelet static pod 입력 파일을 SHA-256 인벤토리와 대조 |
| `s3-client-check.py` | SeaweedFS S3 클라이언트별 put·multipart(11MiB)·get·delete, 다른 버킷 쓰기와 익명 list 거부 |
| `security-db-bundle-check.sh --root DIR` | 오프라인 보안 DB 번들과 provenance 매니페스트 |
| `tempo-block-version-audit.py` | Tempo 3.x 전환 전에 `tempo` 버킷의 블록 형식(vParquet2 등) 읽기 전용 점검 |
| `upgrade-bundle-check.py --root DIR` | 업그레이드 번들 내용, 의존성, `docs/common/compatibility-matrix.json`의 지원 버전 |

## 7. narwhalctl (이벤트 계약 검증기)

`scripts/narwhalctl.py`는 오프라인 CLI로, 현재 명령은 하나입니다. 이벤트를 어디로도 보내지 않고 JSON Schema Draft 2020-12로 검증만 합니다. Python `jsonschema` 패키지가 필요합니다.

```bash
python3 scripts/narwhalctl.py events emit --file examples/event-envelope.operation.started.json
python3 scripts/narwhalctl.py events emit --file my-event.json --schema schemas/event-envelope-1.0.schema.json
```

기본 스키마는 `schemas/event-envelope-1.0.schema.json`(Narwhal canonical event envelope)이며 `event_id`, `event_type`, `occurred_at`, `correlation_id`, `actor`, `resource`, `idempotency_key`, `data` 등 21개 필드를 요구합니다. 성공하면 `VALID:`를 출력하고 0, 검증 실패는 첫 오류의 JSON 경로와 함께 1, 파일·스키마 오류는 2로 끝납니다. 같은 디렉터리에는 SBOM 상관관계(`sbom-correlation-1.0`)와 업그레이드 번들(`upgrade-bundle-1.0`) 스키마도 있습니다.

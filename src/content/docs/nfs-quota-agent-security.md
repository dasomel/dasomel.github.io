---
title: 보안 및 릴리스 검증
description: nfs-quota-agent가 요구하는 권한과 호스트 마운트, Pod Security 설정, 입력 검증 범위, 릴리스 산출물과 서명 검증 도구 정리.
project: NFS Quota Agent
path: nfs-quota-agent/security
order: 1309
lastModified: 2026-12-28
---

# 보안 및 릴리스 검증

> 기준 버전: nfs-quota-agent v0.7.1 (2026-12-27 릴리스) · 2026-12-28 확인

에이전트는 NFS 서버의 로컬 파일시스템 quota를 직접 바꾸기 때문에 권한이 큰 워크로드입니다. 이 문서는 어떤 권한이 왜 필요한지, 클러스터에 넣을 때 무엇을 열어 줘야 하는지, 그리고 받은 릴리스를 어떻게 검증하는지를 저장소의 chart·코드·`docs/security.md` 기준으로 정리합니다. RBAC 규칙 표는 [Helm 값 레퍼런스](/oss/nfs-quota-agent/helm-values)에 있습니다.

## 권한과 호스트 마운트

| 항목 | 용도 | 없을 때 |
|---|---|---|
| `privileged: true` | `xfs_quota`, `setquota`, `chattr`, `btrfs`가 quota ioctl을 실행 | quota 명령이 `EPERM`/`EACCES`로 실패 |
| export hostPath(`nfsExport.hostPath`) | PV 디렉터리 확인, ext4 project 속성 설정, 사용량 계산 | quota 적용 불가 |
| `/dev` hostPath | quota 도구가 마운트 경로를 backing 블록 디바이스로 해석 | 도구가 디바이스를 찾지 못함 |
| `/etc/projects`, `/etc/projid` hostPath | XFS/ext4 project 매핑 읽기·쓰기 | project ID 할당·매핑 실패 |
| state hostPath(`/var/lib/nfs-quota-agent`) | project 파일 재작성 전 `.bak` 백업, 사용량 이력 | 재작성 중 장애 시 복구 근거가 사라짐 |
| 감사 로그 hostPath(`audit.enabled`일 때) | 감사 로그 보존 | 재시작 시 로그 유실 |

- `hostPID`는 기본 `false`입니다. 코드가 호스트 프로세스를 보지 않으므로 켤 이유가 없습니다.
- 컨테이너 이미지는 Alpine 3.24 기반(digest 고정)이며 `xfsprogs-extra`, `quota-tools`, `e2fsprogs`, `util-linux`, `btrfs-progs`를 포함합니다.
- 저장소 문서는 `privileged` 대신 `SYS_ADMIN`·`DAC_OVERRIDE`·`FOWNER`·`SYS_RESOURCE` capability 조합을 후보로 검토하지만, 실제 호스트에서 검증되지 않은 상태로 기록하고 있습니다. v0.7.1 chart의 기본값은 `privileged: true`입니다.

## Pod Security Admission

hostPath 볼륨과 privileged 컨테이너 때문에 Pod은 `baseline`, `restricted` 수준을 통과할 수 없습니다. 에이전트 전용 네임스페이스에 `privileged` 수준을 지정합니다.

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: nfs-quota-agent
  labels:
    pod-security.kubernetes.io/enforce: privileged
    pod-security.kubernetes.io/audit: privileged
    pod-security.kubernetes.io/warn: privileged
```

```bash
kubectl label namespace nfs-quota-agent pod-security.kubernetes.io/enforce=privileged
```

- 라벨이 없으면 `helm install`은 성공하지만 DaemonSet이 Pod을 하나도 만들지 못합니다. 원인은 Pod이 아니라 DaemonSet 이벤트(`reason=FailedCreate`)에 남습니다.
- Kyverno, OPA Gatekeeper 같은 정책 엔진은 PSA 라벨과 별개로 판단하므로, 쓰고 있다면 그쪽에도 예외를 추가해야 합니다.
- 공유 네임스페이스의 수준을 낮추기보다 전용 네임스페이스를 쓰는 것이 저장소의 권장입니다.

## 배치 격리

- chart는 비어 있는 `nodeSelector`를 거부합니다. privileged Pod이 NFS 서버가 아닌 노드에 뜨지 않게 하는 경계입니다.
- 에이전트에는 리더 선출이나 파일 잠금이 없습니다. 노드당 하나의 인스턴스만 `/etc/projects`·`/etc/projid`를 쓰는 전제를 DaemonSet과 `maxSurge` 거부로 지킵니다. 호스트에서 바이너리를 직접 실행할 때도 같은 노드에 두 개를 띄우지 않습니다.
- 저장소는 NFS 서버 노드에 taint(예: `nfs-server=true:NoSchedule`)를 두고 일반 워크로드가 같이 뜨지 않게 할 것을 권장합니다. 이 경우 chart의 `tolerations`에 해당 toleration을 추가합니다.

## 입력 검증 범위

PV는 사용자가 영향을 줄 수 있는 입력이므로, 에이전트가 무엇을 검증하고 무엇을 검증하지 않는지 알아 두는 것이 좋습니다.

- **명령 인자**: quota 도구는 모두 셸 없이 `exec.Command(이름, 인자...)`로 실행합니다. 이름·경로 인자는 비어 있거나 공백, 따옴표, 제어 문자가 있으면 거부됩니다.
- **project 이름**(`nfs.io/project-name`): 위 조건에 더해 `:`를 포함하거나, `Project`와 같거나, `#` 또는 `-`로 시작하면 거부됩니다.
- **경로 범위**: v0.7.0까지 있던 reconcile 경로의 확인 공백은 v0.7.1에서 해결됐습니다. 디렉터리가 노드에 있으면 quota 명령이나 매핑 파일 쓰기 전에 다음 PV를 `failed`(`UnsafePath`)로 거부합니다: NFS 경로나 CSI `share`/`subDir`에 `..`가 있는 경우, 로컬 경로가 export 자체이거나 밖인 경우, export 아래 심볼릭 링크가 있는 경우(볼륨 디렉터리 자체가 링크인 경우 포함), 디렉터리가 아닌 경우. 서버 경로 `config.nfsServerPath`는 이제 경로 구성 요소 단위로만 일치시키며, 문자열 접두사만 같은 경로는 마지막 요소로 매핑합니다.
- **겹치는 볼륨**: 다른 PV의 디렉터리를 포함하는 PV, 또는 마지막 요소 매핑이 다른 PV가 직접 가리키는 디렉터리 위나 그 자리에 놓이는 PV는 `failed`(`PathOverlap`)로 거부합니다. 이전에 건 limit과 매핑 줄은 남으므로 직접 정리합니다.
- **남는 한계**: 저장소는 검사와 적용 사이의 짧은 경합 구간이 완전히 닫히지 않는다고 기록합니다. 릴리스 노트에 따르면 경로 가드와 겹침 검사는 ext4·btrfs 호스트에서는 실행해 보지 않았습니다. CLI `cleanup`과 Web UI의 파일 조회 API도 기준 디렉터리를 벗어나는 경로를 거부합니다.
- **기타 입력**: `-`로 시작하는 상대 `--nfs-base-path`는 거부합니다.
- **PV 생성 권한**: 일반 사용자가 PV를 직접 만들거나 수정하지 못하게 하고, PV 생성은 CSI provisioner에 맡기는 것이 저장소의 권장입니다.

## 정리 작업의 안전장치

- `cleanup`(v0.7.1)은 에이전트가 만든 project(`pv_` 이름, 유도된 ID)만 지우고, 애매하면 남깁니다. limit을 먼저 해제하고 읽어 확인한 뒤에만 매핑 줄을 지우며, 확인할 수 없으면 줄을 남기고 0이 아닌 코드로 끝납니다. PV 목록이 이 export의 것으로 보이지 않으면 전체를 거부합니다. 상세는 [CLI 레퍼런스](/oss/nfs-quota-agent/cli-reference).
- 대시보드는 나열한 orphan 디렉터리만 삭제하고 부분·알 수 없는 결과를 알려 줍니다. 삭제는 감사 로그에 `CLEANUP`/`DELETE`로 남습니다.
- 열린 항목: 일부 부분 quota 리포트가 `no quota`로 읽힐 수 있고(#340), `cleanup` 후속 작업이 남아 있습니다(#316).

## Web UI와 로그

- Web UI API는 기본적으로 인증이 없으며 에이전트가 시작 시 경고를 남깁니다. v0.7.0부터 `NFS_QUOTA_UI_AUTH_TOKEN`(Helm `webUI.auth.existingSecret`)을 설정하면 `/api/*`에 Bearer 토큰을 요구합니다(상수 시간 비교, 거부 로그는 10초당 한 줄). 토큰 설정과 무관하게 다른 origin의 브라우저 쓰기 요청은 403이고 페이지는 프레임에 넣을 수 없습니다. UI는 평문 HTTP이고 디렉터리를 삭제하는 API가 있으므로, 토큰을 설정하고 NetworkPolicy로 접근을 좁히며 신뢰할 수 없는 네트워크에서는 앞단에 TLS를 둡니다. 엔드포인트별 동작은 [웹 UI](/oss/nfs-quota-agent/web-ui)를 참고하세요.
- v0.7.1부터 `Accept-Encoding: gzip`을 보낸 `GET` 응답을 압축합니다. 쿠키로 로그인시키는 reverse proxy를 앞에 두면 proxy에서 `Accept-Encoding`을 제거합니다.
- UI·메트릭 HTTP 서버에는 읽기 10초, 헤더 읽기 5초, 쓰기 30초, idle 120초 타임아웃이 걸려 있습니다.
- 감사 로그 디렉터리는 `0750`, 로그 파일은 `0640`으로 만들어 다른 사용자가 읽지 못하게 합니다.
- 저장소는 호스트 `auditd`로 `/etc/projects`·`/etc/projid`의 외부 수정을 감시할 것을 권장합니다.

## NFS 호스트 노출 점검 (`nfs-quota-security-check`)

v0.7.0부터 소스에는 Linux 커널 NFS 서버(nfsd)의 NFS2ROOT(CVE-2026-99362) 노출 지표를 보는 읽기 전용 명령이 추가되었습니다. quota 컨트롤러의 결함은 아니며, 설정을 바꾸거나 커널을 패치하지 않습니다. 이 릴리스에는 바이너리·이미지가 없어 소스에서 빌드해 NFS 서버 호스트에서 실행합니다.

```bash
go build -o nfs-quota-security-check ./cmd/nfs-quota-security-check
sudo ./nfs-quota-security-check          # --json, 컨테이너에서는 --proc-root
```

NFSv4.1/4.2 활성화와 TCP/2049 리슨 여부 등을 보고합니다. 종료 코드는 발견 사항을 반영하지 않고, `NO_INDICATOR`도 패치 검증이 아닙니다. 패치 여부는 배포판 advisory로 확인합니다. 자세한 내용은 저장소의 `docs/nfs2root-security-ko.md`를 참고하세요.

## 릴리스 산출물

태그 릴리스마다 GitHub Release에 다음이 올라갑니다.

| 산출물 | 비고 |
|---|---|
| `nfs-quota-agent-linux-amd64`, `-arm64`, `-armv7` | 정적 바이너리 (버전 주입) |
| `checksums.txt`, `checksums.txt.bundle` | 바이너리 sha256과 그 cosign 서명 |
| `sbom.spdx.json` | 바이너리 SBOM |
| `nfs-quota-agent-<버전>.tgz` (+`.sha256`, `.bundle`) | Helm chart와 서명 |
| `release-manifest.json`, `release-manifest.json.bundle` | 모든 산출물의 digest·빌드 입력 provenance와 서명 |
| `compatibility-matrix.json` | 검증 상태 기록 |
| `nfs-quota-agent-<태그>-offline.tar.gz` (+`.sha256`, `.bundle`) | air-gapped 설치 번들과 서명 |

컨테이너 이미지 `ghcr.io/dasomel/nfs-quota-agent`는 linux/amd64, linux/arm64, linux/arm/v7 멀티아치로 빌드되고, cosign keyless 서명과 buildx의 SBOM·provenance attestation이 붙습니다. offline 번들 파일 이름에는 태그가 그대로 들어가므로 v0.7.1은 `nfs-quota-agent-v0.7.1-offline.tar.gz`입니다.

### verify-release.py

`hack/verify-release.py`는 표준 라이브러리만 쓰는 오프라인 검증 스크립트입니다. sha256 비교는 네트워크 없이 하고, cosign 서명 검증은 `cosign` CLI와 저장소에 고정된 Sigstore trust root(`hack/sigstore-trusted-root.json`)를 사용합니다.

| 옵션 | 설명 |
|---|---|
| `release_dir` (위치 인자) | 내려받은 릴리스 산출물 디렉터리(기본 현재 디렉터리) |
| `--bundle PATH` | 디렉터리 대신 offline 번들 `.tar.gz`를 검증 |
| `--manifest PATH` | `--bundle`과 대조할 `release-manifest.json`. 생략하면 번들 옆의 파일을 찾고, 없으면 실행을 거부 |
| `--trusted-root PATH` | Sigstore trust root 경로 |
| `--source DIR` | 릴리스 태그의 소스 checkout. manifest의 `go.sum`/`go.mod` 해시와 커밋·트리 해시까지 대조 |
| `--require-signatures` | cosign이 없거나 서명이 없어 건너뛴 검사를 실패로 처리 |

```bash
git clone --depth 1 --branch v0.7.1 https://github.com/dasomel/nfs-quota-agent.git /tmp/nqa-verify

# 릴리스 디렉터리 검증 (Makefile 래퍼: make verify-release RELEASE_DIR=...)
python3 /tmp/nqa-verify/hack/verify-release.py ./downloaded-release --require-signatures

# 소스 provenance까지 대조
python3 /tmp/nqa-verify/hack/verify-release.py ./downloaded-release --source /tmp/nqa-verify
```

- 기본 모드에서는 실행할 수 없는 서명 검사를 `SKIP`으로 표시하고 종료 코드에 반영하지 않습니다. 진위까지 보장해야 하면 `--require-signatures`를 씁니다.
- 이미지 자체는 레지스트리 접근이 필요하므로 이 스크립트는 확인 명령만 안내합니다. 레지스트리에 올라간 digest와 manifest를 대조하려면 네트워크가 되는 곳에서 `make verify-published-digests TAG=v0.7.1`(GitHub CLI 필요)을 실행합니다.
- 번들 검증은 번들 안에 든 스크립트가 아니라 별도로 받은 checkout의 스크립트로 해야 합니다. 번들을 바꿔치기할 수 있는 사람은 그 안의 검증 스크립트도 바꿀 수 있기 때문입니다.

## 호환성 기록

`hack/compatibility-matrix.json`은 "동작해야 한다"가 아니라 "실제로 관찰했다"를 기록합니다. 상태 값은 `verified`(실제 클러스터·호스트에서 확인, 근거 링크 포함), `build-verified`(빌드와 stub 단위 테스트만), `unverified`, `known-gap`입니다.

| 영역 | v0.7.1 태그의 기록(v0.7.0 이후 변경 없음) |
|---|---|
| 파일시스템 | XFS, ext4, Btrfs: `verified` |
| 아키텍처 | linux/amd64, linux/arm64: `verified` / linux/arm/v7: `build-verified` |
| Kubernetes | kind 1.32, kind 1.37(XFS만), k3s 1.34, 1.35, 1.36(v1.36.3+k3s1): `verified` |
| 알려진 한계 | DaemonSet 기반 PDB가 Eviction API를 모두 막는 문제(k3s v1.36.3) |

## 의존성

v0.7.0 이후 `go.mod`와 `Dockerfile`은 바뀌지 않았습니다. 컨테이너 이미지의 Go builder는 1.27.5, `golang.org/x/net`은 0.64.0입니다. 릴리스 바이너리의 toolchain은 provenance에 따로 기록됩니다.

## 운영자용 make 타겟

저장소 checkout에서 쓸 수 있는 타겟 중 빌드·배포·검증에 관련된 것입니다(`make help`로 전체 목록 확인).

| 타겟 | 용도 |
|---|---|
| `build`, `build-linux` | 현재 플랫폼 / linux amd64·arm64·armv7 바이너리 빌드(버전 미주입) |
| `docker-build`, `docker-buildx`, `docker-buildx-local` | 이미지 빌드(`PLATFORMS` 기본 amd64·arm64·arm/v7) |
| `helm-lint`, `helm-package`, `helm-install`, `helm-uninstall` | chart 검사·패키징·설치·삭제 |
| `helm-rbac-check` | 렌더 결과에 StorageClass RBAC가 없는지 확인 |
| `helm-auth-check` | 대시보드 토큰 env가 조건에 맞게 `secretKeyRef`로만 렌더링되는지 확인 |
| `helm-alerts-check`, `helm-schema-test`, `helm-rules-test` | 알림 임계값 유도, `values.schema.json`의 수용·거부, 알림 규칙 `promtool` 단위 테스트(`promtool`이 없으면 건너뜀) |
| `update-chart-digest` | values의 `image.digest` 고정 (`DIGEST=` 또는 `IMAGE=`) |
| `sbom` | trivy로 SPDX·CycloneDX SBOM 생성(`sbom/`) |
| `compat-matrix`, `compat-matrix-validate` | 호환성 기록의 스키마 검사 |
| `verify-release`, `verify-published-digests` | 릴리스 오프라인 검증 / 레지스트리 digest 대조 |
| `release-bundle` | 이미 빌드된 이미지·chart로 offline 번들 생성(`IMAGE_REF`, `CHART_TGZ` 필수, skopeo 필요) |
| `release-manifest-local` | 로컬 작업 트리로 schemaVersion 4 manifest를 만들어 형식 확인(서명 없음) |
| `verify` | `fmt-check` + `vet` + `test` + `ci-selftest` |

`release-bundle`은 고정된 파일 순서, `SOURCE_DATE_EPOCH`(기본 마지막 커밋 시각) mtime, 0으로 맞춘 소유자로 tar를 만들기 때문에, 같은 입력과 `SOURCE_DATE_EPOCH`면 바이트 단위로 같은 번들이 나옵니다.

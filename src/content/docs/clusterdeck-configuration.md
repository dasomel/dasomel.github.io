---
title: ClusterDeck Profile 설정 레퍼런스
description: profiles.yaml 필드와 기본값, 검증 규칙, kubeconfig 후보 경로, 생성되는 SSH alias, 환경 변수, Profile 삭제 시 정리 범위와 다운그레이드 주의점.
project: ClusterDeck
path: clusterdeck/configuration
order: 1456
lastModified: 2026-12-27
---

# ClusterDeck Profile 설정 레퍼런스

> 기준 버전: ClusterDeck v1.0.1 (2026-12-27 릴리스) · 2026-12-27 확인

Profile은 보통 Clusters 화면의 편집기나 Infrastructure의 Set up cluster로 만들지만, 실제 저장소는 `~/.clusterdeck/profiles.yaml` 한 파일입니다. 이 페이지는 그 파일의 필드, 앱이 적용하는 기본값과 검증 규칙, 그리고 Profile 설정이 닿는 주변 파일을 코드 기준으로 정리합니다.

## 파일 형태

`profiles:` 아래에 **Profile id를 키로 하는 map**을 둡니다. 키가 곧 id이므로 본문에는 `id`가 없습니다.

```yaml
profiles:
  cka-lab:
    name: CKA Lab
    hosts:
      - name: cka-m1
        address: 192.0.2.10
        port: 22
        user: root
        identity_file: ~/.ssh/cka
        auth: key
    bastion: null
    bootstrap:
      enabled: false
      retries: 3
      retry_delay_secs: 5
    kubeconfig:
      remote_path: /etc/kubernetes/admin.conf
      control_plane: cka-m1
      local_path: ~/.clusterdeck/kubeconfigs/cka-lab.yaml
      context: cka-lab
    manage_hosts_file: false
    host_mapping: local_dns
    trusted_cas: []
```

주소는 문서용 예시 대역입니다.

- 예전 형식인 `profiles:` **list**는 읽기만 하고, 그 상태에서는 어떤 저장도 거부합니다("map keyed by profile id로 바꾸라"는 오류).
- 저장할 때는 편집한 Profile의 알려진 키만 바꾸고, 모르는 키와 다른 Profile 항목은 원래 값 그대로 다시 씁니다. 다만 주석과 서식은 보존되지 않습니다(`profile_document.rs`의 명시된 제약).
- 검증에 실패한 항목은 목록에서 빠질 뿐 파일에서 지워지지 않습니다.

## 필드

### Profile

| 키 | 타입 | 기본값 | 설명 |
|---|---|---|---|
| `name` | 문자열 | (필수) | 화면에 보이는 이름 |
| `hosts` | 목록 | `[]` | 노드 host. 편집기는 최소 1개를 요구 |
| `bastion` | 객체 또는 `null` | `null` | 점프 host. 있으면 모든 host가 이를 경유 |
| `bootstrap` | 객체 | `enabled: false`, `retries: 3`, `retry_delay_secs: 5` | 일회성 비밀번호로 public key 배포. `retries`·`retry_delay_secs`는 Connect의 host별 SSH probe 총 시도 횟수(최소 1)와 간격으로도 쓰임(Test connection은 1회) |
| `kubeconfig` | 객체 또는 `null` | `null` | 가져올 remote kubeconfig 정의 |
| `host_mapping` | `off` / `hosts` / `local_dns` | `off` | 이름 해석 방식([이름 해석과 로컬 DNS](/oss/clusterdeck/local-dns)) |
| `manage_hosts_file` | bool | `false` | 예전 키. `host_mapping`이 없을 때만 읽고, 저장 시 `host_mapping == hosts`이면 `true`로 함께 씀 |
| `approved_dns_zones` | 문자열 목록 | 비어 있으면 생략 | 승인한 로컬 DNS ingress zone |
| `trusted_cas` | 목록 | `[]` | 로그인 키체인에 신뢰한 CA 기록 |
| `gateway_address` | IP | 없으면 생략 | 발견된 모든 엔드포인트가 매핑될 IP |
| `sso_username_template` | 문자열 | 없으면 생략(`{key}`로 동작) | Keycloak realm 사용자 이름 변환 |
| `local_runtime` | 객체 | 없으면 생략 | Colima/Lima/Vagrant에서 만든 Profile의 출처 |

### `hosts[]`와 `bastion`

| 키 | 기본값 | 설명 |
|---|---|---|
| `name` | (필수) | host 이름. SSH alias와 노드 alias에 쓰임 |
| `address` | (필수) | IP 또는 호스트 이름 |
| `port` | `22` | SSH 포트 |
| `user` | (필수) | SSH 사용자 |
| `identity_file` | 없음 | 개인 키 경로. 비우면 OpenSSH 기본 동작 |
| `auth` | `key` | host 전용. `key` 또는 `password`. bastion이 있는 Profile에서는 `password`가 거부됨 |

`bastion`은 `auth`가 없는 같은 구조입니다.

### `kubeconfig`

| 키 | 설명 |
|---|---|
| `remote_path` | 먼저 시도할 remote 경로. 편집기에서는 필수, 파일에서 빈 문자열이면 아래 후보 목록만 시도 |
| `control_plane` | kubeconfig를 읽을 host의 `name` |
| `local_path` | 편집기가 `~/.clusterdeck/kubeconfigs/<id>.yaml`로 채우는 자동 관리 값 |
| `context` | normalize 후 쓸 context 이름. 편집기의 **Import from local kubeconfig → Load contexts**로 로컬 kubeconfig의 context 이름을 골라 채울 수 있음 |

`remote_path`를 먼저 시도하고, 실패하면 다음 후보를 순서대로 읽습니다.

```text
/etc/rancher/k3s/k3s.yaml
/etc/rancher/rke2/rke2.yaml
/etc/kubernetes/admin.conf
/var/lib/k0s/pki/admin.conf
~/.kube/config
/var/lib/microk8s/credentials/client.config
```

### `trusted_cas[]`

ClusterDeck이 신뢰를 추가할 때 기록하는 값으로, 직접 편집할 필드는 아닙니다: `secret_ref`, `fingerprint_sha256`, `fingerprint_sha1`, `subject_cn`, `not_after`, `trusted_at`. 이 지문으로 CA의 `New` / `Trusted` / `Rotated` 상태를 계산합니다([엔드포인트, CA 신뢰, 서비스 로그인](/oss/clusterdeck/endpoints)).

### `local_runtime`

`provider`(`colima`, `lima`, `vagrant`)와 `instance`입니다. `instance`는 Colima/Lima는 인스턴스 이름, Vagrant는 프로젝트 디렉터리의 절대 경로입니다. 이 값이 있으면 Connect·Test 전마다 해당 VM의 현재 SSH 주소·포트를 다시 확인합니다(Vagrant는 `Vagrantfile`과 `.vagrant/machines/`가 있을 때만 `vagrant ssh-config` 실행). 편집기의 **Detect local VM**으로 Colima/Lima/Vagrant host를 채우거나 Set up cluster로 만들면 함께 기록됩니다. 여러 Vagrant 프로젝트의 host를 섞으면 바인딩하지 않습니다.

## 편집기 섹션과 필드

v1.0.1의 편집기는 Clusters 화면에서 시트로 열리며, 섹션별 입력이 다음 필드가 됩니다.

| 섹션 | 입력 | 필드 |
|---|---|---|
| Profile Identity | Profile name, Profile ID(생성 후 변경 불가) | `name`, map 키 |
| Hosts | Name, Address, Port, User, Identity file(Password 인증이면 비활성), Auth | `hosts[]` |
| Bastion | **Use a bastion host** | `bastion` |
| Bootstrap | **Enable password bootstrap**, Retries, Retry delay (seconds) | `bootstrap` |
| Kubeconfig | **Fetch kubeconfig from this profile**, Remote path(기본 `/etc/kubernetes/admin.conf`), Control plane host, Context name | `kubeconfig` |
| Networking | Host name mapping(Off / Manage /etc/hosts file entries / Local DNS), Gateway public address | `host_mapping`, `gateway_address` |
| Single sign-on | SSO username template | `sso_username_template` |

저장하지 않은 변경이 있는 채로 닫으면 버릴지 확인합니다. 저장은 core가 다시 검증하며 그 오류 문구를 그대로 보여줍니다.

## 검증 규칙

저장(그리고 파일을 읽을 때) 다음 규칙을 적용합니다.

| 대상 | 규칙 |
|---|---|
| Profile id | 영문자·숫자·`-`·`_`, 최대 64자. 새로 만들 때 편집기는 소문자만 허용 |
| host·bastion의 `name`, `user`, `address`, `identity_file` | 비어 있지 않고 `-`로 시작하지 않으며 개행 없음 |
| `gateway_address` | IP여야 하며 `0.0.0.0`, `::` 같은 미지정 주소는 거부 |
| `sso_username_template` | `{key}`가 정확히 한 번, 나머지는 영문자·숫자·`.` `_` `@` `-`, 최대 64바이트 |
| `local_runtime.instance` | Colima/Lima: 영문자·숫자로 시작, 영문자·숫자·`.` `_` `-`, 최대 64자. Vagrant: 절대 경로, `..`·제어 문자 없음, 존재하면 canonical 경로와 같아야 함(symlink 불가) |
| `kubeconfig.remote_path` | 빈 값 허용. 아니면 `/` 또는 `~/`로 시작, `'` `\` `!`·제어 문자·`..` 세그먼트 금지, 최대 4096자. 저장 시점에만 거부하고, 예전에 저장된 값 때문에 Profile이 목록에서 사라지지는 않음 |
| 로컬 DNS zone | 소문자, 레이블 3개 이상, 사설 TLD로 끝남([이름 해석과 로컬 DNS](/oss/clusterdeck/local-dns)) |

편집기는 이 밖에 host마다 이름·주소·사용자, bastion 사용 시 같은 세 값, kubeconfig 사용 시 remote path·control plane·context를 필수로 요구합니다. 포트와 bootstrap 숫자 칸이 비면 각각 22, 3, 5로 저장합니다.

## 생성되는 SSH 설정

Connect와 SSH 세션 열기 때, 그리고 `local_runtime` Profile의 SSH 주소·포트가 바뀐 것을 감지했을 때 `~/.clusterdeck/ssh/<id>.conf`를 다시 씁니다.

| alias | 대상 |
|---|---|
| `<id>-<host name>` | 각 host. bastion이 있으면 `ProxyCommand`로 경유 |
| `<id>-bastion` | bastion |

모든 블록에 `StrictHostKeyChecking accept-new`가 들어갑니다. 그래서 터미널에서 `ssh cka-lab-cka-m1`처럼 바로 쓸 수 있습니다. Nodes 탭의 SSH 버튼은 이 alias로 Settings에서 고른 터미널에 `ssh <alias>`를 엽니다(터미널을 고르지 않았으면 `ssh://<alias>`를 시스템 기본 처리기로 엶). 열기 전에 host key를 한 번 확인해, 재생성된 VM의 낡은 known_hosts 항목을 정리합니다.

## 환경 변수

ClusterDeck 자체 설정용 환경 변수는 없고, 다음 표준 변수를 읽습니다(빌드 스크립트용 `CLUSTERDECK_SIGN_IDENTITY`는 [시작하기](/oss/clusterdeck/getting-started) 참고). Finder·Dock에서 실행한 앱은 셸 환경을 물려받지 않는다는 점에 주의합니다.

| 변수 | 쓰는 곳 |
|---|---|
| `KUBECONFIG` | Infrastructure의 Kubernetes 감지는 `:`로 나눈 모든 경로의 server를 비교. 편집기의 Load contexts는 첫 번째 경로만 읽음. 없으면 `~/.kube/config` |
| `COLIMA_HOME` | Colima 데이터 디스크 정보 위치 |
| `VAGRANT_HOME` | Vagrant 삭제 시 identity 확인에 쓰는 machine index 위치(기본 `~/.vagrant.d`) |

Kubeconfig 화면과 Merge는 `KUBECONFIG`와 관계없이 항상 `~/.kube/config`를 대상으로 합니다.

## Profile 삭제 시 정리 범위

Clusters 화면에서 Profile을 삭제하면 다음을 함께 정리합니다.

- `/etc/hosts`의 이 Profile 마커 블록(있을 때)
- `~/.clusterdeck/ssh/<id>.conf`, `~/.clusterdeck/kubeconfigs/<id>.yaml`
- 실행 중인 SSH API 터널, `state.json`의 검증 결과
- 엔드포인트 캐시의 이 Profile 항목
- `local_dns` Profile이었다면 로컬 DNS를 다시 적용해 이 Profile의 zone을 내림

`~/.kube/config`에 병합해 둔 context와 로그인 키체인에 신뢰한 CA는 지우지 않습니다. 필요하면 Kubeconfig 화면의 Contexts·Trusted CAs 탭에서 따로 정리합니다.

## 업그레이드·다운그레이드

`docs/COMPATIBILITY.md` 기준으로 업그레이드는 `~/.clusterdeck/`를 지우지 않고, 새 필드는 기본값을 가져 예전 파일을 그대로 읽습니다. v0.10.0의 SwiftUI 전환은 디스크의 Profile·상태 형식을 바꾸지 않았고, v1.0.1은 상태에 재생성 알림용 선택 필드를 더합니다(이전 빌드는 무시하고 다음 저장 때 버림).

- **0.5.0 미만으로 되돌릴 때**: 이전 버전은 `host_mapping`을 모릅니다. ClusterDeck이 `manage_hosts_file`을 계속 함께 쓰므로 Hosts 모드 Profile은 그대로 동작하지만, Local DNS 모드는 Off로 취급됩니다. 0.5.0 마이그레이션 때 남긴 `~/.clusterdeck/profiles.yaml.pre-local-dns.bak`을 복원할 수 있습니다.
- **0.4.0 미만으로 되돌릴 때**: 격리 kubeconfig(`~/.clusterdeck/kubeconfigs/`)를 쓰지 않으므로 Connect를 다시 눌러 kubeconfig를 가져와야 할 수 있습니다.
- **0.6.0 미만으로 되돌릴 때**: 노드 alias가 다시 `*.clusterdeck.local`로 만들어집니다.
- **Vagrant를 지원하지 않는 빌드로 되돌릴 때**: `provider: vagrant` Profile은 invalid로 취급되어 숨겨지고 데이터는 `profiles.yaml`에 남습니다. 남아 있는 동안 그 빌드는 resolver 보호 모드를 유지하고 환경에서 Profile 만들기를 거부합니다. 다시 업그레이드하거나 해당 Profile의 `local_runtime` 블록을 지웁니다.

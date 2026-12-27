---
title: ClusterDeck 아키텍처
description: SwiftUI 셸, Rust core, OpenSSH, kubeconfig, 로컬 DNS·키체인 신뢰 경계가 나뉘는 로컬 시스템 도구 아키텍처.
project: ClusterDeck
path: clusterdeck/architecture
order: 1451
lastModified: 2026-12-27
---

# ClusterDeck 아키텍처

> 기준 버전: ClusterDeck v1.0.1 (2026-12-27 릴리스) · 2026-12-27 확인

ClusterDeck은 local systems tool의 보안 민감 작업(프로세스 실행, 파일 쓰기, 네트워크 호출)을 전부 Rust core에 두고, SwiftUI 셸은 Profile과 상태를 표시하는 구조입니다. v0.10.0에서 Tauri 2 + React 셸을 네이티브 SwiftUI 셸로 바꿨습니다([ADR-0016](https://github.com/dasomel/clusterdeck/blob/v0.10.0/docs/adr/0016-rust-core-swiftui-native-shell.md)). WebView와 Node 도구 체인은 더 이상 없고, 당시 연결 흐름·특권 작업·디스크의 Profile/상태 형식은 그대로였습니다. v1.0.1도 macOS 14 이상이 필요합니다.

| 계층 | 위치 | 역할 |
|---|---|---|
| SwiftUI 셸 (Swift 6) | `macos/ClusterDeckApp` | 메인 창과 메뉴 막대(`MenuBarExtra`), 화면 표시 |
| FFI | `crates/clusterdeck-ffi` | UniFFI 바인딩. 비동기 `invoke(command, args_json)` 하나와 `startup()` / `shutdown()` |
| Core | `crates/clusterdeck-core` | 모든 서비스와 command orchestration. UI 프레임워크 의존 없음 |

명령 이름과 인자 키는 문자열이고, Swift의 `ClusterDeckAPI` wrapper가 유일한 타입 계층입니다. 앱 시작 시 `startup()`이 고아 터널 정리·터널 복원·로컬 DNS 점검을 하고, 종료 시 `shutdown()`이 터널을 멈춥니다. command 안의 panic은 앱을 종료시키지 않고 오류로 돌려줍니다.

v1.0.1은 `get_connect_progress`와 `diagnose_profile` 명령을 더했습니다([ADR-0017](https://github.com/dasomel/clusterdeck/blob/v1.0.1/docs/adr/0017-connect-progress-and-doctor.md)). 진행 상황은 push가 아니라 polling으로 읽으며, core는 Profile별 메모리 로그(최대 200건)만 둡니다. Connect·Test·Verify·kubeconfig fetch가 시작할 때마다 로그를 초기화합니다. Doctor는 진단만 하고 `profiles.yaml`·SSH 설정·hosts·resolver·상태를 쓰거나 API 터널을 띄우지 않습니다. 메시지에는 password·key·token·kubeconfig 내용을 담지 않습니다.

<Mermaid chart={`flowchart TB
  UI["SwiftUI shell (Swift 6)<br/>Overview · Infrastructure · Clusters · Kubeconfig · Settings"]
  UI -->|UniFFI: invoke command, JSON| CORE
  subgraph CORE["Rust application core"]
    PROF["Profile store (lossless YAML)"]
    CONN["Connection: SSH · bootstrap · bastion · progress · doctor"]
    KUBE["Kubeconfig fetch · normalize · merge"]
    TUN["SSH API tunnel"]
    EP["Endpoint discovery · CA trust · service login"]
    DNS["Hosts block · local DNS"]
    INV["VM inventory · local runtime lifecycle"]
    UPD["Update check · app settings"]
  end
  CORE --> RUN["CommandRunner (bounded process execution)"]
  RUN --> TOOLS["ssh · kubectl · curl · security · osascript · colima · limactl · vagrant · VBoxManage · vmrun"]
  CORE --> FS["~/.clusterdeck/ and opt-in system files"]
`} />

## 서비스 구성

`crates/clusterdeck-core/src/services/` 아래 주요 모듈입니다.

| 영역 | 모듈 | 역할 |
|---|---|---|
| Profile | `store`, `profile_document`, `config` | `profiles.yaml` 읽기·쓰기, 스키마 마이그레이션 |
| 연결 | `ssh`, `ssh_config`, `discovery`, `verify`, `progress`, `recreate`, `doctor` | SSH probe·bootstrap, alias 생성, `kubectl` 검증, 진행 로그, 재생성 감지, 진단 |
| kubeconfig | `kubeconfig`, `kube_import` | fetch·normalize, `~/.kube/config` 병합·백업, 기존 context 읽기 |
| 터널 | `tunnel` | bastion 뒤 API server용 SSH 로컬 포워딩 |
| 엔드포인트 | `k8s_endpoints`, `endpoint_cache`, `ca_trust`, `service_login` | 엔드포인트 발견, CA 신뢰, 로그인 정보 Reveal |
| 이름 해석 | `hosts_file`, `resolver_files`, `local_dns` | `/etc/hosts` 블록, `/etc/resolver`, DNS 응답기 |
| 인프라 | `inventory`, `local_runtime*` | VM 인벤토리, Colima/Lima 수명주기, Vagrant 프로젝트 시작, 삭제 계획 |
| 기타 | `update_check`, `app_settings`, `clipboard`, `validate`, `process` | 업데이트 확인, 브라우저·터미널 설정, 입력 검증, 프로세스 실행 |

## 프로세스 실행 경계

모든 외부 명령은 `CommandRunner`를 거칩니다. shell 문자열을 만들지 않고 argv로 실행합니다. provider CLI 같은 탐색 명령은 `run_bounded`로 묶여 10초 timeout, stdout/stderr 각 2 MiB 상한, `LC_ALL=C`, stdin null, `kill_on_drop`이 적용됩니다. 파일 경로에 들어가는 이름은 `is_safe_path_segment`로 `/`, `..`, 선행 `-`, NUL, 개행을 거릅니다. v1.0.1은 SSH 프로세스에도 상한(key 인증 직접 15초, bastion 경유 30초)과 keepalive(`ServerAliveInterval=5`, `ServerAliveCountMax=2`, `ConnectionAttempts=1`)를 적용해 응답 없는 VM에서 멈추지 않게 합니다.

Finder·Dock에서 실행된 앱은 셸 `PATH`를 물려받지 않으므로, ClusterDeck은 고정 디렉터리와 `$PATH`의 절대 경로를 순서대로 찾아 CLI를 해석합니다.

## SSH 경계

자체 SSH client를 다시 구현하지 않고 native OpenSSH를 사용합니다. `~/.ssh/config` 전체를 재작성하지 않고 Include 한 줄만 추가한 뒤, ClusterDeck 소유 파일만 관리합니다.

```text
~/.ssh/config
  Include ~/.clusterdeck/ssh/*.conf
```

- **bastion**: v0.5.0부터 생성 config는 `ProxyJump` 대신 명시적 `ProxyCommand`를 씁니다. Terminal의 `ssh://` 실행 경로에서 OpenSSH 10.3이 암묵적 ProxyJump 명령을 깨뜨리는 문제 때문입니다. bastion hop에도 bastion 전용 키(`-i`, `IdentitiesOnly=yes`)를 실어 보냅니다.
- **인증 모드**: host별 `key`(기본) 또는 `password`. password 모드는 `sshpass -e`와 `SSHPASS` 환경변수로만 전달하며 argv·config·로그·YAML에 남기지 않고, 30초 timeout이 걸립니다. bastion이 있는 Profile에서는 password 모드를 거부합니다.
- **known_hosts**: 재생성된 VM의 host key가 바뀌면 `ssh-keygen -R`로 정리하는데, 동시 실행이 서로의 삭제를 덮어쓰지 않도록 프로세스 전역으로 직렬화합니다(v0.6.0).

## Local runtime 재해석

`local_runtime`이 있는 Profile은 SSH 전에 현재 endpoint를 다시 확인합니다. Colima/Lima는 provider 목록을 읽고, Vagrant는 `vagrant ssh-config`(`VAGRANT_CWD`)를 실행합니다. `Vagrantfile`은 Ruby 코드이므로, 절대 경로·`..` 없음·canonical 디렉터리에 `Vagrantfile`과 `.vagrant/machines/`가 모두 있을 때만 실행하고 아니면 저장된 endpoint를 그대로 씁니다. 이 gate는 파일 내용까지 검증하지는 않습니다. Connect가 고친 바뀐 host key·endpoint·cluster CA/API server는 상태의 `recreated`에 host 이름·주소·포트만 기록합니다(CA와 server는 메모리의 해시로만 비교). 알림은 최대 7일 유지됩니다.

## kubeconfig 경계

remote control-plane host에서 SSH exec(`sudo -n cat`, 실패 시 `cat`)로 kubeconfig를 읽고, parse·validation 후 endpoint와 cluster/user/context 이름을 Profile 기준으로 normalize합니다. Profile의 `remote_path`를 먼저 읽고, 실패하면 k3s·RKE2·kubeadm·k0s·`~/.kube/config`·MicroK8s의 기본 위치를 차례로 시도합니다(목록은 [Profile 설정 레퍼런스](/oss/clusterdeck/configuration)). 인증 정보가 없거나 context 참조가 깨진 후보 파일은 건너뜁니다. 결과는 `~/.clusterdeck/kubeconfigs/<id>.yaml`(0600)에 둡니다.

`~/.kube/config`에는 자동으로 쓰지 않습니다. 사용자가 클러스터 화면에서 명시적으로 병합을 누르면 먼저 `~/.kube/bak/`에 백업을 만들고, 해당 Profile 항목만 이름 기준으로 upsert합니다. 이미 병합된 Profile은 이후 Connect나 터널 복원 시 그 Profile 항목만 다시 갱신합니다. Kubeconfig 화면에서 context 전환·삭제, 백업 복원·삭제를 할 수 있습니다.

## bastion API 터널

control plane이 bastion 뒤 사설 주소에만 있으면 가져온 kubeconfig의 server를 Mac에서 쓸 수 없습니다. ClusterDeck은 생성된 Profile SSH config로 `ssh -N -L 127.0.0.1:<port>:<host>:<port>` 백그라운드 터널을 띄우고, 저장 kubeconfig의 server를 loopback으로 바꾸되 `tls-server-name`은 원래 호스트로 유지합니다.

- 로컬 포트는 Profile id의 FNV-1a 해시로 16443부터 1000개 범위에서 정해지고, 충돌 시 대체 포트를 씁니다.
- loopback 트래픽 보호를 위해 inline CA 인증서가 고정된 kubeconfig에서만 터널을 씁니다.
- 터널 메타데이터는 `~/.clusterdeck/tunnels/`에 남고, 앱 시작 시 고아 터널을 PID 재사용 검사와 함께 정리한 뒤 이전에 연결된 bastion Profile의 터널을 백그라운드로 복원합니다. 터널은 앱이 실행 중일 때만 살아 있습니다.

## 신뢰 경계 (`~/.clusterdeck/` 밖)

| 대상 | 조건 | 방식 |
|---|---|---|
| 로그인 키체인 | CA별 opt-in | System이 아닌 로그인 키체인에 SSL/TLS 정책 범위로만 신뢰 추가, macOS 인증 프롬프트 |
| `/etc/hosts` | `host_mapping: hosts` | `# >>> ClusterDeck BEGIN (profile: <id>) >>>` 마커 블록만 admin 프롬프트로 씀 |
| `/etc/resolver/<zone>` | `host_mapping: local_dns` | `# managed by ClusterDeck (profile: <id>)` 마커 파일만 씀 |
| `~/Library/LaunchAgents/com.clusterdeck.dns.plist` | 로컬 DNS 사용 시 | 사용자 LaunchAgent, `127.0.0.1:15353` loopback 응답기 |
| `~/.ssh/config` | 항상 | Include 한 줄 |
| `~/.kube/config` | 명시적 병합 시 | 백업 후 해당 Profile 항목만 upsert |

외부 네트워크는 실행 시 업데이트 확인 한 번뿐입니다. GitHub Releases API에 인증 없는 GET을 보내며 `User-Agent: ClusterDeck/<version>` 외의 식별 정보는 없습니다. 새 버전이 있으면 릴리스 페이지를 브라우저로 열 뿐 설치하지 않습니다.

## 로컬 상태

```text
~/.clusterdeck/
├── profiles.yaml      # Profile 저장소 (모르는 키·깨진 Profile도 보존)
├── state.json         # 검증 결과 캐시(재생성 알림 포함), 터널 대상
├── settings.json      # 브라우저·터미널 선택 (0600)
├── ssh/<id>.conf      # Profile별 SSH 설정
├── kubeconfigs/<id>.yaml
├── tunnels/<id>.json
├── bin/clusterdeck-dns
└── dns/               # zones.json, status.json, generation, endpoints.json
```

`profiles.yaml`은 임시 파일 후 rename으로 원자적으로 쓰고, 저장 시 fingerprint로 동시 편집 덮어쓰기를 막습니다. 알 수 없는 필드와 validation에 실패한 Profile을 저장·삭제 과정에서 지우지 않으며, 이런 Profile이 있으면 resolver 일괄 정리를 막는 보호 모드로 동작합니다.

## 검증

Clusters 화면의 레일은 다섯 단계를 구분해 보여줍니다.

```text
Discover → Bootstrap → SSH → Kubeconfig → Verify
```

Kubernetes 검증은 `kubectl`이 실패하면(예: macOS Local Network Privacy가 Homebrew `kubectl`을 막는 경우) `/usr/bin/curl`로 한 번 더 시도합니다. 이 경로는 `--cacert`로 TLS를 검증하고 `-k`를 쓰지 않으며, `~/.curlrc`를 무시(`-q`)하고 bearer token은 argv가 아닌 소유자 전용 헤더 파일로 넘깁니다. v0.9.1부터 Test connection은 SSH 단계만 갱신하고, 마지막으로 저장된 Kubeconfig/Verify 결과를 덮어쓰지 않습니다. 다만 v1.0.1에서는 VM이 중지·무응답이거나 확인한 모든 host가 닿지 않으면 저장 상태를 down으로 바꿔, 이전의 정상 표시가 남지 않게 합니다.

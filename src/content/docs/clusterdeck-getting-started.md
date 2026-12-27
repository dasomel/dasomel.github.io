---
title: ClusterDeck 시작하기
description: v0.10.0 설치(.dmg 또는 소스 실행)와 Profile 기반 SSH·kubeconfig 연결 흐름.
project: ClusterDeck
path: clusterdeck/getting-started
order: 1452
lastModified: 2026-12-23
---

# ClusterDeck 시작하기

> 기준 버전: ClusterDeck v0.10.0 (2026-12-22 릴리스) · 2026-12-23 확인

현재 범위는 macOS 중심입니다. **macOS 14 이상**이 필요합니다. 앱은 Rust core와 SwiftUI 네이티브 셸(UniFFI)로 만듭니다.

## 설치

### 릴리스 .dmg

[v0.10.0 릴리스](https://github.com/dasomel/clusterdeck/releases/tag/v0.10.0)에서 Apple Silicon(`aarch64`) 또는 Intel(`x64`)용 `.dmg`를 내려받습니다. 두 빌드 모두 Apple Silicon CI 러너에서 만들어지며(x64는 크로스 컴파일), Intel 하드웨어에서는 실행 검증되지 않았습니다.

빌드는 ad-hoc 서명(`scripts/build-app.sh`의 `codesign --sign -`)이고 Apple Developer ID 서명·공증이 없습니다. 첫 실행 시 "확인되지 않은 개발자" 경고가 뜹니다. macOS 15 이상에서는 앱을 한 번 열어 본 뒤 시스템 설정 → 개인정보 보호 및 보안에서 **그래도 열기**를 누르고, macOS 14에서는 앱을 우클릭해 열기를 선택합니다. 저장소의 `docs/COMPATIBILITY.md`는 `/Applications`로 복사한 뒤 quarantine 속성을 지우는 방법을 안내합니다.

```bash
xattr -d com.apple.quarantine /Applications/ClusterDeck.app
```

업데이트 후 Documents 같은 파일 접근 권한을 다시 허용해야 할 수 있습니다. 새 버전은 실행 시 확인되고 앱 메뉴나 메뉴 막대 항목의 **Check for Updates…**로도 확인할 수 있지만, 내려받기와 교체는 직접 합니다.

v0.10.0 번들의 `Info.plist`는 최소 시스템 버전 14.0과 `NSAppleEventsUsageDescription`(Terminal 열기, `/etc/hosts`·`/etc/resolver` 변경을 위한 관리자 승인)을 선언합니다.

0.9.2에서 올릴 때는 디스크의 Profile·상태 형식이 같아 기존 `~/.clusterdeck/`를 그대로 씁니다.

### 소스 실행

macOS 14 이상, Xcode(Swift 6), Rust 툴체인이 필요합니다.

```bash
make dev        # ClusterDeck.app을 빌드해 실행
make release    # ad-hoc 서명한 .app과 .dmg를 dist-app/에 생성
```

검증 관문은 `make verify`이며 `cargo fmt --check`, `cargo clippy -D warnings`, `cargo test`, `swift test`, 앱 빌드를 차례로 실행합니다(CI도 같은 단계).

`Makefile` 타깃(`make help`로도 볼 수 있음):

| 타깃 | 실행 내용 |
|---|---|
| `dev` | `build` 후 `dist-app/ClusterDeck.app` 실행 |
| `build` | `scripts/build-app.sh --no-dmg` (release, ad-hoc 서명 `.app`) |
| `release` / `dmg` | `scripts/build-app.sh --dmg` (현재 아키텍처의 `.app`·`.dmg`) |
| `bindings` | FFI 정적 라이브러리를 빌드하고 UniFFI Swift 바인딩 재생성 |
| `swift-test` | `bindings` 후 SwiftUI 앱의 `swift test` |
| `swift-test-ci` | CI와 같은 Xcode 16.4로 `swift-test` (`CI_XCODE`로 경로 지정) |
| `verify` | `format` → `lint` → `test` → `swift-test` → `build` |
| `format` / `fmt` | `cargo fmt --all -- --check` / 포맷 적용 |
| `lint` | workspace 전체 `cargo clippy --all-targets --all-features -D warnings` |
| `test` | workspace 전체 `cargo test --all-targets --all-features` |
| `clean` | `cargo clean`, SwiftPM `.build`, `dist-app/` 삭제 |
| `evidence` | verify 단계를 돌리며 단계별 소요 시간·결과만 `research/evidence/<YYYY-MM>.jsonl`에 기록(출력 내용은 남기지 않음) |
| `research-check` | `research/evidence` 기록을 스키마로 검증 |

연결 흐름(SSH·bastion·kubeconfig·검증)을 고치는 기여자를 위한 Agent Skill이 `.agents/skills/clusterdeck-connection-workflow/`에 있습니다. `CommandRunner` 경유, 입력 검증, 사용자 설정 파일 소유 범위, 실제 SSH/kubectl 증거를 지키는 작업 절차를 담고 있습니다.

## 클러스터 추가

Profile을 만드는 길은 세 가지입니다.

1. **Clusters → Add cluster** (`⌘N`)에서 직접 입력합니다. 편집기의 **Detect local VM**은 Colima·Lima·Vagrant를 찾아 host 칸을 미리 채우며, 저장하기 전까지는 아무것도 기록하지 않습니다.
2. **Infrastructure → Set up cluster**는 관찰된 로컬 VM 환경에서 Profile을 바로 저장하고 선택합니다. 자세한 내용은 [인프라와 로컬 VM](/oss/clusterdeck/infrastructure)을 봅니다.
3. **Overview**의 빈 화면에서도 Detect local VMs / Add cluster manually로 시작할 수 있습니다.

편집기 각 칸이 `profiles.yaml`의 어느 필드가 되는지, 기본값과 검증 규칙은 [Profile 설정 레퍼런스](/oss/clusterdeck/configuration)에 정리했습니다.

v0.9.2부터 Vagrant VM의 사설 IP를 알 수 없을 때 휘발성 `127.0.0.1:<forwarded port>`를 host로 채우지 않고, VM 시작·`private_network` 추가·Set up cluster·직접 입력 중 하나를 하라는 안내를 보여줍니다.

## 연결 흐름

Clusters 화면에서 **Connect / Sync** (`⌘Enter`)를 누르면 다음이 이어서 실행되고, 레일이 `Discover → Bootstrap → SSH → Kubeconfig → Verify` 상태를 보여줍니다.

1. Profile의 host마다 SSH connectivity를 확인합니다(Colima/Lima에서 만든 Profile은 매번 현재 SSH 주소·포트를 다시 확인).
2. 필요하면 일회성 비밀번호로 public key를 배포합니다(key 인증 host만).
3. `~/.clusterdeck/ssh/<id>.conf`에 alias(`<id>-<host name>`, `<id>-bastion`)와 bastion `ProxyCommand`를 씁니다.
4. control-plane host에서 kubeconfig를 가져와 Profile 기준으로 normalize합니다. bastion 뒤 API면 SSH API 터널을 띄웁니다.
5. local Profile kubeconfig로 Kubernetes API를 검증합니다.
6. 엔드포인트를 발견하고, `host_mapping`에 따라 `/etc/hosts` 블록이나 로컬 DNS를 갱신합니다.

**Test connection**은 SSH 단계만 확인하며 마지막 Kubeconfig/Verify 결과는 그대로 둡니다. `kubectl`에서 바로 쓰고 싶다면 Kubeconfig 탭의 **Merge to ~/.kube/config**를 누릅니다. 병합 전에 `~/.kube/bak/`에 백업이 생깁니다.

개발 중 수동 교차 확인:

```bash
ssh <profile-host> true
kubectl --kubeconfig ~/.clusterdeck/kubeconfigs/<id>.yaml get nodes
```

## 설정

Settings(`⌘,`)에서 URL을 열 브라우저와 SSH 세션·VM shell을 열 터미널을 고릅니다. 설치된 앱만 후보로 나오고, 선택은 `~/.clusterdeck/settings.json`(0600)에 번들 id로 저장됩니다.

- 브라우저: Safari, Chrome, Firefox, Edge, Brave, Arc, Vivaldi, Opera, Whale, Orion, Zen
- 터미널: Terminal, iTerm2, Ghostty, WezTerm, kitty, Alacritty, Tabby

선택한 앱이 삭제되면 시스템 기본값으로 열고 안내를 표시합니다. 단축키와 화면별 동작은 [화면과 단축키 레퍼런스](/oss/clusterdeck/ui-reference)를 봅니다.

## 보안 주의

실제 IP, password, private key, kubeconfig, bearer token, certificate를 공개 문서·이슈·스크린샷에 포함하지 않습니다. bootstrap·password 인증용 비밀번호는 UI의 메모리 상태에만 잠시 두고 저장·로그 출력을 하지 않습니다.

ClusterDeck이 추가한 것을 모두 지우려면 키체인에서 신뢰한 CA를 해지하고(Keychain Access 또는 ClusterDeck의 Trusted CAs), opt-in했다면 `/etc/hosts`의 마커 블록과 `/etc/resolver/`의 마커 파일을 지운 뒤, `~/.ssh/config`의 Include 줄과 `~/.clusterdeck/`를 삭제합니다. 로컬 DNS를 썼다면 LaunchAgent 제거 절차는 [이름 해석과 로컬 DNS](/oss/clusterdeck/local-dns)를 봅니다.

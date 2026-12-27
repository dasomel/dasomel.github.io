---
title: "ClusterDeck"
description: "변하는 VM·Kubernetes 환경을 Profile 중심으로 발견하고 SSH·kubeconfig 연결, 로컬 VM 인벤토리, 로컬 DNS까지 묶는 macOS 데스크톱 도구"
github: "https://github.com/dasomel/clusterdeck"
tags: ["macOS", "SwiftUI", "Swift", "Rust", "UniFFI", "SSH", "Kubernetes", "kubeconfig", "ProxyJump", "Local DNS", "Colima", "Vagrant"]
order: 5
type: "own"
featured: true
problem: "로컬 VM과 Kubernetes 실습·개발 환경을 자주 생성·삭제하면 IP가 바뀌고 SSH alias, Bastion/ProxyJump, 원격 kubeconfig, context 이름, 브라우저용 호스트 이름을 매번 수동으로 다시 연결해야 함"
solution: "사용자가 IP 대신 안정적인 Profile 이름을 유지하도록 하고 host discovery → SSH bootstrap → alias/bastion → kubeconfig fetch/normalize → Kubernetes connectivity check 흐름을 하나의 macOS 데스크톱 UX로 묶음. 로컬 VM 인벤토리에서 바로 Profile을 만들고, 로컬 DNS로 Safari까지 클러스터 호스트를 해석"
---

## 프로젝트 소개

> 기준 버전: ClusterDeck v1.0.1 (2026-12-27 릴리스) · 2026-12-27 확인

**ClusterDeck**은 자주 재생성되는 VM 및 Kubernetes 환경에 대한 로컬 접속 경로를 안정적으로 유지하기 위한 macOS 중심 데스크톱 도구입니다.

일반적인 Kubernetes 관리자 콘솔이 아니라, **원격 환경을 발견하고 접속 가능한 상태로 만드는 workstation access layer**에 집중합니다. 사용자는 매번 달라지는 IP를 기억하는 대신 Profile 이름을 유지하고, ClusterDeck이 SSH와 kubeconfig 경계를 정리합니다. v0.5.0에서 InfraDeck을 흡수해 로컬 VM 인벤토리 관찰까지 범위가 넓어졌습니다.

```text
IP / Host Discovery
      ↓
SSH Connectivity
      ↓
SSH Bootstrap (optional)
      ↓
SSH Alias / Bastion
      ↓
Remote kubeconfig Fetch
      ↓
kubeconfig Normalization
      ↓
Local Profile
      ↓
Kubernetes Connectivity Check
```

## 핵심 설계

- **Rust 코어**: SSH orchestration, filesystem, process execution, kubeconfig 처리 등 로컬 시스템 작업의 보안 경계를 UI와 분리된 `clusterdeck-core`에 둡니다. 외부 명령은 `CommandRunner`로 argv 실행하고, 탐색 명령은 timeout과 출력 상한을 둡니다.
- **SwiftUI 셸**: Overview, Infrastructure, Clusters, Kubeconfig, Settings 다섯 화면과 메뉴 막대를 제공합니다. 화면 표시만 맡고, 코어는 UniFFI로 호출합니다. v0.9.2까지는 Tauri 2 + React였습니다([ADR-0016](https://github.com/dasomel/clusterdeck/blob/main/docs/adr/0016-rust-core-swiftui-native-shell.md)).
- **Native OpenSSH 우선**: 자체 SSH stack을 다시 구현하지 않습니다. bastion은 생성 config에서 명시적 `ProxyCommand`로 연결하고, bastion 뒤 API server는 앱 관리 SSH 터널로 닿습니다.
- **Profile 중심 모델**: IP 주소보다 사람에게 안정적인 environment identity를 유지합니다.
- **ClusterDeck-owned config**: 사용자 전체 `~/.ssh/config`나 `~/.kube/config`를 덮어쓰지 않고 `~/.clusterdeck/` 아래의 생성 파일만 소유합니다.

## 주요 기능 (v1.0.1)

- **연결**: host별 key/password 인증, 선택적 key bootstrap, bastion, kubeconfig fetch·normalize, `kubectl` 검증, 원할 때만 `~/.kube/config` 병합(백업 후). 메뉴 막대·Overview의 원클릭 Connect, 중지·무응답 VM에서 빠른 실패
- **진단과 복구**: Connect 실시간 진행과 Activity 로그, VM·SSH·kubeconfig·API·DNS를 점검하는 읽기 전용 Connection Doctor, 재생성된 VM·클러스터를 고쳤을 때의 알림
- **로컬 VM 인벤토리**: Colima·VirtualBox·VMware Fusion·Vagrant 관찰, 리소스 합계, 증거 기반 Kubernetes 감지(Profile 감지는 Lima 포함 guest의 kubeconfig 파일 확인), 원클릭 Set up cluster, Colima/Lima Start/Stop/Restart·shell, Profile에 연결된 Vagrant VM 시작과 Connect 때 SSH endpoint 재확인, 두 단계 확인 삭제, Demo 모드
- **이름 해석**: `/etc/hosts` 마커 블록, 또는 `/etc/resolver` + loopback 응답기로 Safari까지 동작하는 로컬 DNS
- **엔드포인트**: APISIX·Ingress·Istio·Gateway API·Service 발견, 사설 CA 신뢰, Argo CD·Grafana·Harbor·Gitea·Superset·Keycloak 초기 로그인 Reveal(사용자 RBAC 범위)
- **앱**: `⌘K` 명령 팔레트, 메뉴 막대의 클러스터 상태·빠른 동작과 **Connect all failing**, 실행 시 업데이트 확인(설치는 수동), 브라우저·터미널 선택, WCAG AA 대비·VoiceOver·Reduce Motion

## 보안 경계

초기 비밀번호는 bootstrap·password 인증용으로만 쓰고 저장하거나 로그에 남기지 않습니다. 생성 kubeconfig는 0600 권한을 쓰고, 사용자 관리 SSH/Kubernetes 설정을 파괴적으로 덮어쓰지 않습니다.

ClusterDeck이 `~/.clusterdeck/` 바깥에서 건드리는 것은 다음뿐이며, 전부 opt-in이거나 자기 소유 블록·파일만 씁니다.

- **로그인 키체인** — 클러스터 내부 CA를 신뢰하도록 선택하면(엔드포인트별, 또는 Kubeconfig → Trusted CAs) System이 아닌 **로그인 키체인**에 SSL/TLS 신뢰 정책 범위로만 추가합니다. Keychain Access.app이나 ClusterDeck에서 해지할 수 있습니다.
- **`/etc/hosts`** — 기본 off, Profile별 opt-in(`host_mapping: hosts`). `# >>> ClusterDeck BEGIN (profile: <id>) >>>` 마커로 감싼 자기 블록만 admin 권한 프롬프트로 씁니다.
- **로컬 DNS** — Profile별 opt-in(`host_mapping: local_dns`). `# managed by ClusterDeck (profile: <id>)` 마커가 붙은 `/etc/resolver/<zone>` 파일만 admin 권한 프롬프트로 쓰고, 사용자 LaunchAgent `com.clusterdeck.dns`가 `127.0.0.1:15353`에서 loopback 전용 응답기를 실행합니다. v0.6.0부터 노드 alias는 `*.clusterdeck.internal`을 씁니다.
- **`~/.ssh/config`** — `Include ~/.clusterdeck/ssh/*.conf` 한 줄만 추가합니다.
- **`~/.kube/config`** — 사용자가 Merge를 눌렀을 때만, `~/.kube/bak/`에 백업한 뒤 해당 Profile 항목만 갱신합니다.

외부 네트워크 호출은 실행 시 GitHub Releases API에 보내는 인증 없는 업데이트 확인 한 번이며, 앱 이름·버전 외 식별 정보는 보내지 않습니다.

## 다운로드

최신 릴리스 [v1.0.1](https://github.com/dasomel/clusterdeck/releases/tag/v1.0.1)(2026-12-27)은 첫 안정 릴리스이며 1.0.0-rc.1의 모든 변경을 포함합니다(별도의 1.0.0 빌드는 없음). macOS Apple Silicon용 `ClusterDeck_1.0.1_aarch64.dmg`와 Intel용 `ClusterDeck_1.0.1_x64.dmg`로 배포됩니다. **macOS 14 이상**이 필요합니다. 두 빌드 모두 Apple Silicon CI 러너에서 만들어지며, Intel 빌드는 Intel 하드웨어에서 실행 검증되지 않았습니다. 서명되지 않은 ad-hoc 빌드여서 최초 실행이 차단됩니다. macOS 15 이상에서는 한 번 실행을 시도한 뒤 시스템 설정 → 개인정보 보호 및 보안에서 **그래도 열기**를 누르고, macOS 14에서는 앱을 우클릭해 **열기**를 선택합니다. 자세한 내용은 [첫 실행(Gatekeeper) 안내](https://github.com/dasomel/clusterdeck/blob/v1.0.1/docs/COMPATIBILITY.md#32-first-launch-gatekeeper)에 있습니다. SSH 키가 `~/Documents` 같은 보호 폴더에 있으면 macOS의 Files & Folders 권한 허용이 필요할 수 있습니다. Vagrant를 지원하지 않는 이전 빌드로 내리면 `provider: vagrant` Profile이 숨겨집니다(데이터는 `profiles.yaml`에 남음).

v0.5.0 이후 주요 변화:

| 버전 | 날짜 | 변화 |
|---|---|---|
| v0.6.0 | 2026-11-04 | 노드 alias·zone을 `.clusterdeck.local` → `.clusterdeck.internal`로 이동(BREAKING), VMware Vagrant 주소·host key 처리 수정 |
| v0.6.1 | 2026-11-05 | DNS 응답기 교체 전 self-test, EKU 없는 leaf 인증서 오경고 제거 |
| v0.7.0 | 2026-11-15 | 업데이트 확인과 Check for Updates… 메뉴, 패널 카드 접기, 재부팅 후 로컬 DNS 유지 |
| v0.7.1 | 2026-11-16 | 앱 업데이트 후 DNS 응답기 갱신 실패 수정 |
| v0.8.0 | 2026-11-16 | 서비스 초기 로그인 Reveal, curl 경로 강화, Profile 이름 `<name> (<Provider>)` |
| v0.8.1–0.8.2 | 2026-11-16, 11-18 | Grafana·Gitea Secret 해석, Colima 안 k3s 감지, Keycloak 영구 admin·realm 사용자 |
| v0.8.3 | 2026-11-22 | 브라우저·터미널 선택 Settings, Colima/Lima 재시작 후 SSH 엔드포인트 갱신 |
| v0.9.0 | 2026-11-23 | 로컬 런타임·인벤토리 머신·환경 그룹 삭제 |
| v0.9.1–0.9.2 | 2026-11-25 | Test connection이 검증 결과를 덮어쓰지 않음, Vagrant 루프백 주소 자동 입력 방지 |
| v0.10.0 | 2026-12-22 | UI를 Tauri + React에서 SwiftUI로 교체, macOS 14 이상 필요, 메뉴 막대, 새 앱 아이콘 |
| v1.0.1 | 2026-12-27 | 첫 안정 릴리스. 원클릭 Connect, Connection Doctor, `⌘K` 명령 팔레트, Vagrant VM 시작, 접근성 개선, Files & Folders 권한 안내 |

## 개발

```bash
make dev        # ClusterDeck.app 빌드 후 실행
make release    # dist-app/에 .app과 .dmg 생성
make verify     # cargo fmt/clippy/test, swift test, 앱 빌드
```

소스에서 빌드하려면 macOS 14 이상, Xcode(Swift 6), Rust 툴체인이 필요합니다. 로컬 재빌드에서 macOS 개인정보 권한을 유지하려면 `CLUSTERDECK_SIGN_IDENTITY`에 고정 서명 identity를 지정합니다.

## 상세 문서

| 주제 | 문서 | 내용 |
|---|---|---|
| Overview | [개요](/oss/clusterdeck/overview) | 문제 정의, 화면 구성, 현재 범위 |
| Architecture | [아키텍처](/oss/clusterdeck/architecture) | Rust 서비스, SSH·kubeconfig·터널, 신뢰 경계 |
| Getting Started | [시작하기](/oss/clusterdeck/getting-started) | 설치, 클러스터 추가, 연결 흐름, 설정 |
| Infrastructure | [인프라와 로컬 VM](/oss/clusterdeck/infrastructure) | VM 인벤토리, Set up cluster, 수명주기·삭제 |
| Local DNS | [이름 해석과 로컬 DNS](/oss/clusterdeck/local-dns) | `host_mapping`, `/etc/hosts`, 로컬 DNS 응답기 |
| Endpoints | [엔드포인트, CA 신뢰, 서비스 로그인](/oss/clusterdeck/endpoints) | 엔드포인트 발견, 사설 CA, 로그인 Reveal |

## 프로젝트 관계

```text
Local VM / Kubernetes labs
        ↓
    ClusterDeck
        ↓
SSH / Bastion / kubeconfig access
        ↓
Narwhal · Beluga · test clusters
```

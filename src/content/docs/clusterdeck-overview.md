---
title: ClusterDeck 개요
description: 변하는 VM·Kubernetes 환경을 Profile 중심으로 연결하고, 로컬 VM 인벤토리·로컬 DNS·엔드포인트 접근까지 묶는 macOS workstation access layer.
project: ClusterDeck
path: clusterdeck/overview
order: 1450
lastModified: 2026-12-27
---

# ClusterDeck 개요

> 기준 버전: ClusterDeck v1.0.1 (2026-12-27 릴리스) · 2026-12-27 확인

ClusterDeck은 자주 재생성되는 VM과 Kubernetes 환경의 **접속 경로를 안정화**하는 macOS 중심 데스크톱 도구입니다. v1.0.1(2026-12-27)은 첫 안정 릴리스이며 1.0.0-rc.1의 모든 변경을 포함합니다(별도의 1.0.0 빌드는 없음).

핵심 사용 단위는 IP가 아니라 **Profile**입니다. Profile은 환경의 이름, host 집합, SSH 접근 경로, bastion 여부, remote kubeconfig 위치와 local context, 그리고 이름 해석 방식(`host_mapping`)을 묶습니다.

```text
Environment Profile
  ├─ Hosts (key / password auth)
  ├─ SSH alias / Bastion
  ├─ Remote kubeconfig
  ├─ Name resolution (off / hosts / local_dns)
  └─ Kubernetes verification
```

ClusterDeck은 Kubernetes 리소스 관리 콘솔이 아닙니다. 사용자가 `kubectl`, 기존 운영 UI, 개발 도구를 사용할 수 있도록 **연결 가능한 상태까지 만드는 것**이 제품 경계입니다. v0.5.0에서 InfraDeck을 흡수하면서 경계가 한 축 넓어졌는데, 로컬 VM 인벤토리를 "환경의 출처"로 **관찰**하는 것까지입니다.

## 첫 검증된 성공(First Verified Success)

데스크톱 앱이 뜨는 것만으로는 완료가 아닙니다. 한 Profile이 다음 세 계층을 모두 실제로 통과해야 "첫 검증된 성공"입니다.

1. **SSH** — bastion을 거치든 직접이든 대상 host에 실제로 닿는다.
2. **kubeconfig** — remote kubeconfig를 가져와 credential을 로그·문서에 노출하지 않고 local Profile로 normalize한다.
3. **Kubernetes API** — normalize된 context로 `kubectl get nodes` 같은 실제 API 호출이 된다.

SSH만 성공하고 Kubernetes API가 실패하면 부분 연결일 뿐 성공한 Profile로 보지 않습니다. 앱의 Clusters 화면은 이 흐름을 `Discover → Bootstrap → SSH → Kubeconfig → Verify` 다섯 단계 레일로 보여줍니다.

## 화면 구성

v1.0.1 UI는 네이티브 SwiftUI 앱이며, 왼쪽 내비게이션 레일의 다섯 화면으로 나뉩니다. 별도로 macOS 메뉴 막대 항목에서 클러스터별 상태 확인과 원클릭 Connect를 할 수 있고, `⌘K` 명령 팔레트로 클러스터와 동작을 검색합니다.

| 화면 | 단축키 | 하는 일 |
|---|---|---|
| Overview | `⌘1` | 클러스터 목록 요약, 주의가 필요한 항목, 인프라 한눈에 보기 |
| Infrastructure | `⌘2` | 로컬 VM 인벤토리(Colima·VirtualBox·VMware Fusion·Vagrant), Local Runtime 패널, Set up cluster, 삭제 |
| Clusters | `⌘3` | Profile별 Connect / Sync, Nodes·Endpoints·Trust·Kubeconfig 탭 |
| Kubeconfig | `⌘4` | `~/.kube/config` context·백업, ClusterDeck 관리 kubeconfig, Trusted CAs |
| Settings | `⌘,` | URL을 열 브라우저, SSH 세션·VM shell을 열 터미널 선택 |

## 현재 범위 (v1.0.1)

연결 흐름(초기 MVP 범위):

- Profile CRUD, host discovery 및 SSH connectivity probe
- 선택적 public-key bootstrap, host별 `key` / `password` 인증 모드
- SSH alias와 bastion 경로 (생성 config는 `ProxyJump` 대신 명시적 `ProxyCommand` 사용)
- bastion 뒤에만 있는 API server를 위한 앱 관리 SSH API 터널
- remote kubeconfig fetch·normalize, Profile별 local kubeconfig, `kubectl get nodes` 기반 검증
- 원할 때만 `~/.kube/config`에 병합(병합 전 백업)

이후 추가된 영역:

- **로컬 VM 인벤토리** — 네 provider 관찰, 리소스 합계, 증거 기반 Kubernetes 감지, 원클릭 Set up cluster, Colima/Lima 수명주기(Start/Stop/Restart·shell), 확인 절차를 거친 삭제. → [인프라와 로컬 VM](/oss/clusterdeck/infrastructure)
- **이름 해석** — `/etc/hosts` 관리 블록, 또는 Safari·URLSession까지 동작하는 내장 로컬 DNS(`host_mapping: local_dns`). → [이름 해석과 로컬 DNS](/oss/clusterdeck/local-dns)
- **엔드포인트 접근** — APISIX·Ingress·Istio·Gateway API·Service 엔드포인트 발견, 사설 CA를 로그인 키체인에 신뢰, 알려진 서비스의 초기 로그인 정보 Reveal. → [엔드포인트, CA 신뢰, 서비스 로그인](/oss/clusterdeck/endpoints)
- **연결 진단** — 메뉴 막대·Overview의 원클릭 Connect, 실시간 진행 상황과 Activity 로그, 읽기 전용 Connection Doctor(VM·SSH·kubeconfig·API·DNS 점검), 재생성된 VM·클러스터를 고쳤을 때의 알림.
- **앱 편의** — 실행 시 업데이트 확인과 앱 메뉴·메뉴 막대의 **Check for Updates…**(설치는 수동), `⌘K` 명령 팔레트, 브라우저·터미널 선택, 패널 카드 접기/펼치기, 라이트/다크 테마 전환, Overview의 주의 항목과 내비게이션 배지, WCAG AA 대비·VoiceOver 라벨·Reduce Motion 지원.

레퍼런스: [Profile 설정 레퍼런스](/oss/clusterdeck/configuration)(`profiles.yaml` 필드·검증 규칙·환경 변수), [화면과 단축키 레퍼런스](/oss/clusterdeck/ui-reference)(단축키·탭별 동작·kubeconfig 백업 규칙).

## v0.10.0의 네이티브 전환과 v1.0.1

v0.10.0에서 셸이 Tauri 2 + React에서 Rust core + SwiftUI로 바뀌었고 macOS 14 이상이 필요합니다. 연결 흐름과 디스크의 Profile/상태 형식은 같으므로 기존 Profile을 그대로 씁니다. 릴리스 노트에 따르면 같은 Apple Silicon Mac에서 각 6회 측정한 A/B 실행의 중앙값이 0.9.2 대비 실행 10초 후 메모리 66 MB(기존 135 MB), 최대 99 MB(기존 228 MB), 유휴 CPU 0.06%(기존 0.34%)였습니다. 측정 방법과 주의점은 저장소의 `docs/benchmarks/2026-12-17-tauri-vs-swiftui/`에 있습니다. 구조는 [아키텍처](/oss/clusterdeck/architecture)를 봅니다.

v1.0.1(1.0.0-rc.1 포함)은 요구 사항이 그대로 macOS 14 이상이며, 원클릭 Connect·Connection Doctor·명령 팔레트와 Vagrant VM 시작이 추가되었습니다. Vagrant Profile을 지원하지 않는 이전 빌드로 내리면 해당 Profile이 숨겨집니다([설정 레퍼런스](/oss/clusterdeck/configuration)).

## 범위 밖

- 일반 Kubernetes 관리 콘솔, 대규모 fleet 관리
- VirtualBox·VMware Fusion VM의 수명주기 조작 (관찰만 함)
- 자동 업데이트 설치
- macOS 이외 플랫폼 (Rust core가 이식 가능하다고 해서 지원한다고 보지 않음)

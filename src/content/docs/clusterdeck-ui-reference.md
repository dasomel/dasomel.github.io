---
title: ClusterDeck 화면과 단축키 레퍼런스
description: 키보드 단축키, 명령 팔레트, Overview 주의 항목 규칙, Clusters·Kubeconfig 화면의 탭과 동작, kubeconfig 백업 규칙, 테마·Demo 전환, 메뉴 막대 항목.
project: ClusterDeck
path: clusterdeck/ui-reference
order: 1457
lastModified: 2026-12-27
---

# ClusterDeck 화면과 단축키 레퍼런스

> 기준 버전: ClusterDeck v1.0.1 (2026-12-27 릴리스) · 2026-12-27 확인

화면별 동작의 배경은 다른 페이지에 있고, 이 페이지는 "어디서 무엇을 누르면 무엇이 바뀌는가"를 빠르게 찾기 위한 레퍼런스입니다. Infrastructure 화면은 [인프라와 로컬 VM](/oss/clusterdeck/infrastructure), Endpoints·Trust 탭은 [엔드포인트, CA 신뢰, 서비스 로그인](/oss/clusterdeck/endpoints)을 함께 봅니다.

## 키보드 단축키

v1.0.1 SwiftUI 앱의 단축키는 `⌘` 기준입니다. 화면 전환, 새로고침, 명령 팔레트는 메뉴 막대의 **Go** 메뉴에, **New Cluster**는 **File** 메뉴에 있습니다.

| 단축키 | 범위 | 동작 |
|---|---|---|
| `⌘1` / `⌘2` / `⌘3` / `⌘4` | 전역 | Overview / Infrastructure / Clusters / Kubeconfig 화면 |
| `⌘,` | 전역 | Settings |
| `⌘K` | 전역 | Go → Command Palette…: 명령 팔레트 열기·닫기(시트가 열려 있으면 동작하지 않음) |
| `⌘R` | 전역 | Go → Refresh: 상태 메시지를 지우고 **지금 보이는 화면만** 다시 읽음 |
| `⌘N` | Clusters | File → New Cluster: 새 Profile 편집기 열기(Clusters 화면이 아니면 메뉴 비활성, 편집기·삭제 확인이 열려 있으면 동작하지 않음) |
| `↑` `↓` `Enter` `Esc` | 명령 팔레트 | 선택 이동, 실행, 닫기 |
| `⌘Enter` | Clusters 상세 | Connect / Sync |
| `Esc` | 시트·대화상자 | 취소(저장하지 않은 편집기는 버릴지 확인) |
| `/` | Infrastructure | 머신 필터 입력칸으로 이동 |
| `↑` `↓` `Home` `End` | Clusters Profile 목록 | 항목 이동 |
| `Enter` | 이름 입력 확인 대화상자 | 입력이 일치하면 확인 |
| `⌘Q` | 메뉴 막대 항목 | 앱 종료 |

## 내비게이션 레일

- 다섯 화면과 현재 버전(`v1.0.1`)이 표시됩니다. 마지막으로 본 화면을 기억합니다.
- Infrastructure·Clusters 항목에는 주의 항목 수가 배지로 붙습니다. 배지는 Overview의 Needs attention과 같은 규칙으로 셉니다.
- 해·달 아이콘으로 라이트/다크 테마를 바꿉니다. 고르지 않았으면 시스템 설정을 따릅니다.
- 패널 카드의 접힘 상태와 테마 선택은 앱 설정(UserDefaults)에 남습니다.

## 메뉴 막대 항목

메뉴 막대 아이콘은 전체 클러스터 중 가장 나쁜 상태(연결 불가 > 주의 > 미검증 > 정상)를 나타냅니다. 누르면 상태 요약과 클러스터별 행이 나옵니다.

| 요소 | 동작 |
|---|---|
| 상태 점·이름 | 이름을 누르면 메인 창의 Clusters에서 열기 |
| **Connect** (실패 후 **Retry**) | key 인증이고 bootstrap이 꺼져 있으면 그 자리에서 Connect하고 결과 아이콘을 표시. 비밀번호가 필요하면 메인 창을 열어 비밀번호 칸에 포커스 |
| 둘째 줄 | 진행 중 단계, 마지막 결과, 또는 상태와 마지막 검증 시점 |
| 마우스를 올리거나 포커스 시 아이콘 | SSH 터미널(host가 여럿이면 메뉴), Diagnose, `kubectl --context <id>` 명령 복사. 우클릭 메뉴에는 context 이름 복사도 있음 |
| **Connect all failing (N)** | 연결 불가인 key 인증 클러스터를 하나씩 Connect(첫 실패에서 중단, **Cancel**은 진행 중인 것까지만) |

아래에는 **Open ClusterDeck**, **Check for Updates…**(새 버전이 있으면 **Update Available**), **Settings**, **Quit**이 있습니다. service login Reveal은 메뉴 막대와 명령 팔레트에 없습니다. 메인 창을 닫아도 앱은 종료되지 않습니다.

## 명령 팔레트

`⌘K`로 여는 검색 오버레이입니다. 입력이 없으면 클러스터, 선택한 클러스터의 주요 동작, 화면 이동, New Cluster, Refresh를 보여줍니다.

| 분류 | 항목 |
|---|---|
| 클러스터 | 열기 |
| 동작 | Connect, Test connection, Diagnose, host별 SSH 터미널, 이번 세션에서 발견한 엔드포인트를 브라우저로 열기, context 이름 복사, kubectl 명령 복사 |
| 이동 | 다섯 화면 |
| 앱 | New Cluster, Refresh |

## Overview

| 영역 | 내용 |
|---|---|
| Clusters | Profile마다 host 수, `bastion`/`direct`, 검증된 Kubernetes 버전, 단계 레일 축소판. 이름을 누르면 Clusters에서 열고, **Connect / Sync**는 key 인증·bootstrap 꺼짐이면 그 자리에서 실행(결과 아이콘과 **Retry** 표시), 아니면 Clusters로 이동해 비밀번호 칸에 포커스를 둠. **Add**로 새 Profile |
| Needs attention | 아래 규칙으로 계산한 경고·실패 목록(메뉴 막대 상태와 같은 판정). 항목마다 Open cluster / Open infrastructure |
| Infrastructure | 실행 중 VM 수 / 전체 VM 수, 할당 CPU·메모리 대 호스트 용량 막대. **Open**으로 Infrastructure 이동 |

Profile이 없으면 빈 화면에 **Detect local VMs**와 **Add cluster manually**가 나옵니다.

Needs attention 규칙(`Support/Attention.swift`):

| 대상 | 조건 | 심각도 |
|---|---|---|
| Profile | host가 하나도 없음 | 경고 |
| Profile | 모든 host가 닿지 않음(이번 세션 probe, 없으면 마지막 검증의 SSH 실패) | 실패 |
| Profile | 이번 세션의 Connect가 실패 | 실패 |
| Profile | 이번 세션 probe에서 일부 host만 닿지 않음 | 경고 |
| Profile | SSH는 성공했으나 kubeconfig가 설정된 Profile의 Kubernetes API 검증 실패 | 경고 |
| VM | Vagrant 항목이 `stale` | 경고 |
| 호스트 | 실행 중 VM의 할당 메모리 합이 호스트 메모리 초과 | 경고 |
| 호스트 | 할당 CPU 합이 호스트 코어 수 초과 | 경고 |
| Provider | 탐색 상태가 `error` | 실패 |

## Infrastructure

화면 상단의 **Live / Demo** 전환으로 실제 탐색과 합성 Demo 인벤토리를 오갑니다. 선택은 앱 설정(UserDefaults)에 남습니다. 필터 칸은 이름·환경·IP로 거르며 `/`로 바로 이동합니다. 나머지 동작은 [인프라와 로컬 VM](/oss/clusterdeck/infrastructure)을 봅니다.

## Clusters

### 헤더

| 버튼 | 동작 |
|---|---|
| **Diagnose** | Connection Doctor 시트 열기([시작하기](/oss/clusterdeck/getting-started)) |
| **Test connection** | 모든 host의 SSH 도달 여부만 확인(재시도 없이 1회) |
| **Connect / Sync** (`⌘Enter`) | SSH 부트스트랩, kubeconfig 가져오기, 검증, 엔드포인트 동기화 |
| Edit | Profile 편집기 |
| Delete | 확인 후 Profile 삭제(정리 범위는 [Profile 설정 레퍼런스](/oss/clusterdeck/configuration)) |

`auth: password` host가 있으면 헤더에 **SSH Password** 칸이, `bootstrap.enabled`이면 **Bootstrap Password** 칸이 나타납니다. 둘 다 저장하지 않고 시도할 때마다 지웁니다. 화면을 벗어나거나 창을 닫아도 지워집니다. **Connect all failing**이 도는 동안에는 Connect 버튼이 비활성입니다.

헤더 아래에는 재생성 알림(닫기 가능), 단계 레일, 진행 중 메시지와 경과 시간, 접을 수 있는 **Activity** 로그(**Copy all**)가 순서대로 나타납니다. 선택한 탭은 클러스터를 바꿔 다녀도 유지됩니다.

### 탭

| 탭 | 내용 |
|---|---|
| Nodes | host별 주소·포트와 SSH 도달 상태, 주소 복사, **SSH 세션 열기**(Settings의 터미널), bastion 주소 복사 |
| Endpoints | **Scan Endpoints**, **Sync to /etc/hosts** 또는 **Sync to local DNS**, **Clear /etc/hosts** 또는 **Remove from local DNS**, 노드 alias(`*.<id>.clusterdeck.internal`)와 bastion FQDN 복사·열기, 엔드포인트별 복사·브라우저 열기, zone 승인, Reveal login |
| Trust | 발견한 CA의 CA Untrusted / CA Trusted / CA Changed 상태와 경고, **Trust CA**(CA Changed면 **Update Trust**: 해지 후 신뢰), **Remove**로 신뢰 해지. CA가 없으면 **Scan endpoints** 버튼 |
| Kubeconfig | 이 Profile의 관리 kubeconfig 경로 Finder에서 보기, **Merge to ~/.kube/config**(백업 후 병합하고 current-context를 이 Profile로 바꿈), **Manage ~/.kube/config**로 Kubeconfig 화면 이동. kubeconfig 정의가 없으면 **Edit cluster** 버튼 |

`host_mapping: off`인 Profile에서는 Sync 버튼이 비활성이며 "Hosts 또는 Local DNS를 먼저 고르라"는 안내가 뜹니다.

로컬 DNS 모드에서 이름이 제공되지 않으면 Endpoints 탭이 이유를 표시합니다.

| 표시 | 이유 |
|---|---|
| Not served (outside approved zones) | 승인된 zone 밖의 이름. Suggested zones로 승인 가능 |
| Served by another profile | 같은 이름을 다른 Profile의 zone이 제공 중 |
| Not served (invalid DNS name) | DNS 이름으로 쓸 수 없는 호스트 |
| Not served (invalid IPv4 address) | 매핑할 IPv4가 유효하지 않음 |

## Kubeconfig 화면

`~/.kube/config`(`KUBECONFIG`와 무관)와 ClusterDeck 관리 파일을 다루는 화면입니다. 헤더에서 `~/.kube/config`를 Finder로 열 수 있습니다.

| 탭 | 동작 |
|---|---|
| Contexts | context 이름, cluster server, user, current 표시. **Show raw kubeconfig** 스위치로 파일 원문 보기(v0.10.0). 전환 버튼은 `current-context`만 바꿈. **Delete**는 확인 후 백업을 만들고 context 항목만 지움(삭제한 것이 current면 남은 첫 context로, 없으면 `current-context` 제거). cluster·user 항목은 남음 |
| Backups | `~/.kube/bak/`의 백업 목록(파일명·수정 시각·크기). **Move current config to ~/.kube/bak**은 현재 파일을 백업 폴더로 *이동*하므로 `~/.kube/config`가 비게 됨. Restore는 현재 파일을 먼저 백업한 뒤 덮어씀. Delete, 백업 폴더 Finder 열기 |
| Managed | Profile마다 `~/.clusterdeck/kubeconfigs/<id>.yaml` 존재 여부, server, 크기. Finder에서 보기 |
| Trusted CAs | 모든 Profile에서 신뢰한 CA(CN, Profile, 만료일, 신뢰한 날짜)와 해지 |

백업 파일 이름은 `config.<YYYYMMDD_HHMMSS>`(로컬 시각)이고, 같은 초에 겹치면 뒤에 나노초를 붙입니다. 복원 전에는 백업 파일이 kubeconfig YAML로 읽히는지 먼저 확인합니다. Merge, context 삭제, 복원이 모두 쓰기 전에 백업을 만들고, 파일은 임시 파일 후 rename으로 씁니다.

## Settings

브라우저와 SSH용 터미널을 고르는 두 칸이 있고, 각 칸 첫 항목은 브라우저가 **System default**, 터미널이 **Terminal (default)**입니다. 설치 여부는 번들 id로 Spotlight(`mdfind`)를 먼저 조회하고, 찾지 못하면 `/Applications`, `/System/Applications/Utilities`, `~/Applications` 등 고정 위치를 확인해 판단합니다. 앱을 새로 설치했다면 **Rescan installed applications**로 다시 찾습니다. 지원 앱 목록은 [시작하기](/oss/clusterdeck/getting-started)를 봅니다.

## 접근성

v1.0.1은 WCAG AA 대비를 맞추도록 색을 조정했고(라이트 모드의 accent·warning 색이 눈에 띄게 달라짐), hover 상태와 focus ring, 상태 색 옆의 glyph, VoiceOver 라벨, Reduce Motion 설정을 지원합니다.

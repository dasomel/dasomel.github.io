---
title: ClusterDeck 이름 해석과 로컬 DNS
description: host_mapping 세 가지 모드, /etc/hosts 관리 블록, Safari까지 동작하는 내장 로컬 DNS 응답기.
project: ClusterDeck
path: clusterdeck/local-dns
order: 1454
lastModified: 2026-12-27
---

# ClusterDeck 이름 해석과 로컬 DNS

> 기준 버전: ClusterDeck v1.0.1 (2026-12-27 릴리스) · 2026-12-27 확인

클러스터 노드와 ingress 호스트 이름을 Mac에서 해석하는 방법은 Profile의 `host_mapping`으로 고릅니다. v0.5.0에서 예전 `manage_hosts_file: bool`을 대체했으며, 기존 파일은 자동 마이그레이션되고 `~/.clusterdeck/profiles.yaml.pre-local-dns.bak` 백업이 한 번 남습니다.

| 모드 | `host_mapping` | 방식 | admin 프롬프트 | Safari·URLSession |
|---|---|---|---|---|
| Off | `off` | 이름 매핑 없음 | 없음 | 해당 없음 |
| Hosts | `hosts` | `/etc/hosts`의 Profile별 마커 블록 | IP·엔드포인트가 바뀔 때마다 | macOS 환경에 따라 다름 |
| Local DNS | `local_dns` | 사용자 LaunchAgent 응답기 + `/etc/resolver/<zone>` | zone 집합이 바뀔 때만 | 동작 |

## 왜 로컬 DNS가 생겼나

macOS의 이름 해석은 두 갈래입니다. 터미널 도구, `curl`, `kubectl`, Chrome 등이 쓰는 libinfo(`getaddrinfo`)는 `/etc/hosts`를 따르지만, Safari·`URLSession`이 쓰는 Network.framework 경로는 일부 설정에서 `/etc/hosts`를 무시합니다. 그래서 터미널에서는 되는데 Safari에서는 ingress 호스트가 열리지 않는 일이 생깁니다. 두 경로 모두 `/etc/resolver/<zone>`은 따르므로, ClusterDeck은 이 파일로 zone을 loopback 응답기에 위임합니다(ADR-0011).

## Hosts 모드

- 노드·bastion은 `<host>.<profile-id>.clusterdeck.internal` 이름을 받습니다.
- 쓰기 범위는 `# >>> ClusterDeck BEGIN (profile: <id>) >>>` … `END` 블록뿐이며, Connect 한 번에 admin 프롬프트도 한 번입니다. 프롬프트를 취소하면 그 단계만 실패로 기록하고 나머지 파이프라인은 계속됩니다.
- 쓰기 직후 같은 권한 단계 안에서 `dscacheutil -flushcache`와 `mDNSResponder` HUP으로 DNS 캐시를 비웁니다.
- 두 Profile이 같은 ingress 호스트를 매핑하면 Endpoints 탭이 어느 블록이 이기고 지는지 보여주고, **Resolve…**로 가려진 블록을 정리할 수 있습니다.
- 엔드포인트는 클러스터 LoadBalancer IP(없으면 control-plane 주소)로 매핑됩니다. 외부 LB 뒤 사설 노드처럼 그 주소가 맞지 않으면 Profile에 `gateway_address`(IP만)를 지정해 모든 발견 엔드포인트를 그 IP로 보냅니다. ingress VIP가 Mac에서 라우팅되지 않는 로컬 런타임이면 `127.0.0.1`로 host 쪽 리스너를 가리킬 수 있습니다(ADR-0010).

## Local DNS 모드

### Zone

- **노드 alias zone**: `local_dns` Profile은 자동으로 `<label>.clusterdeck.internal` zone을 받습니다(label은 Profile id에서 유도). 별도 승인이 필요 없습니다.
- **ingress zone**: 발견된 엔드포인트의 도메인은 승인해야 제공됩니다. Endpoints 탭의 Suggested zones 줄과 각 엔드포인트 행에 zone별 Approve 버튼이 있고, 사전 Sync 없이 바로 누를 수 있습니다. 승인 시 `/etc/resolver/<zone>` 설치를 위해 admin 프롬프트가 한 번 뜹니다.
- **사설 TLD 규칙**: zone은 소문자 ASCII, 레이블 3개 이상이어야 하고 `.internal`, `.test`, `.example`, `.local`, `.home.arpa`, `.localhost`, `.invalid` 중 하나로 끝나야 합니다. 공개 도메인(예: ingress에 `github.com`)을 가로채지 않기 위해서입니다. `clusterdeck.internal`과 예전 `clusterdeck.local`은 예약되어 승인할 수 없습니다.
- **zone당 소유 Profile 하나**: 여러 Profile이 같은 zone을 주장하면 충돌 상태가 되어 제공되지 않습니다.

### 설치되는 것

```text
~/Library/LaunchAgents/com.clusterdeck.dns.plist   # RunAtLoad, KeepAlive, 사용자 권한
~/.clusterdeck/bin/clusterdeck-dns                 # 응답기 바이너리
~/.clusterdeck/dns/zones.json                      # zone과 A 레코드
~/.clusterdeck/dns/status.json, generation, endpoints.json
/etc/resolver/<zone>                               # 마커 + nameserver 127.0.0.1 + port 15353
```

응답기는 `127.0.0.1:15353`에서 승인된 zone에 대해서만 authoritative로 답하며 재귀 질의를 하지 않습니다. 레코드는 사용자 소유 `zones.json`에 있으므로 IP나 엔드포인트가 바뀌어도 admin 프롬프트가 필요 없습니다.

### 안전장치

- **마커 소유**: `# managed by ClusterDeck (profile: <id>)`가 없는 resolver 파일은 절대 수정하지 않습니다. 같은 이름의 외부 파일이 있으면 경고만 표시합니다.
- **make-before-break**: resolver 쓰기와 hosts 추가를 제거보다 먼저 하나의 권한 스크립트로 실행해, 중간에 실패해도 동작하는 매핑이 남습니다. 각 파일은 root로 원자적으로 씁니다.
- **ownership gate**: LaunchAgent PID가 실제 loopback 리스너와 일치할 때만 resolver 파일을 쓰거나 유지합니다. 응답기가 죽은 채 resolver만 남으면 조회가 약 30초씩 멈추기 때문입니다. 응답기가 없거나 포트를 다른 프로세스가 잡으면(D-DEAD) 남은 resolver 파일을 지우는 프롬프트를 띄웁니다.
- **권한 없는 복구 먼저(v1.0.1)**: 앱 시작 때 `local_dns` Profile과 ClusterDeck resolver 파일이 있으면, resolver 파일을 지우기 전에 self-test를 거쳐 바이너리·plist를 설치하고 LaunchAgent를 권한 없이 다시 올립니다. 그래도 응답기가 포트를 소유하지 못할 때만 D-DEAD 정리를 합니다. 다른 프로세스가 포트를 점유한 것이 확인되면 바로 정리합니다. Connect도 죽은 agent를 같은 방식으로 한 번 복구를 시도하며, 프롬프트를 띄우거나 파일을 지우지 않습니다.
- **시작 대기**: 로그인·재부팅 직후 앱이 LaunchAgent보다 먼저 뜰 수 있어, 앱은 최대 30초간 응답기 준비를 기다린 뒤에야 죽은 것으로 판단합니다(v0.7.0).
- **바이너리 교체 자기검사**: 응답기 후보는 부작용 없는 `--dns-responder-selftest`(5초 제한)를 통과해야 설치된 바이너리를 대체합니다(v0.6.1, v0.7.1에서 비교 버그 수정).
- **범위 제한**: 저장·Sync·삭제 시 `/etc/resolver` 변경은 그 Profile에 한정되고, 잘못된 Profile이 있으면 전역 정리를 막는 보호 모드로 동작합니다.
- **부분 발견 보존**: 엔드포인트 발견이 실패하거나 일부만 성공하면 종류별로 마지막 레코드를 유지하고 경고를 띄웁니다.

### `.local`에서 `.internal`로 (v0.6.0, BREAKING)

macOS는 mDNS `.local` 아래 부정 응답(NXDOMAIN)마다 약 5초를 기다립니다(측정 5003–5043 ms, `.internal`은 1–2 ms). 그래서 노드 alias와 Profile zone을 `*.clusterdeck.local`에서 `*.clusterdeck.internal`로 옮겼습니다. 다음 apply에서 ClusterDeck 소유의 예전 resolver 파일과 hosts 줄을 지우며(admin 프롬프트 한 번), 북마크·SSH 설정·스크립트의 예전 이름은 직접 바꿔야 합니다.

## 문제 확인

```bash
launchctl print gui/$(id -u)/com.clusterdeck.dns
cat ~/.clusterdeck/dns/status.json
dig @127.0.0.1 -p 15353 <host>.<zone>
cat ~/.clusterdeck/dns/agent.err.log
```

Endpoints 탭은 이름 해석 모드, 응답기 실행 여부와 PID·generation, zone별 상태(served, not served, 다른 Profile 소유, 충돌)를 보여줍니다.

## 수동 제거

응답기를 멈추기 전에 resolver 파일부터 지워야 조회 지연이 생기지 않습니다.

```bash
for f in /etc/resolver/*; do
  if [ -f "$f" ] && [ ! -L "$f" ] && head -n 1 "$f" | grep -q "^# managed by ClusterDeck (profile: "; then
    sudo rm "$f"
  fi
done
sudo dscacheutil -flushcache
sudo killall -HUP mDNSResponder
launchctl bootout gui/$(id -u)/com.clusterdeck.dns 2>/dev/null || true
rm -f ~/Library/LaunchAgents/com.clusterdeck.dns.plist ~/.clusterdeck/bin/clusterdeck-dns
rm -rf ~/.clusterdeck/dns
```

## 응답기 바이너리와 실행 인자

`~/.clusterdeck/bin/clusterdeck-dns`는 별도 프로그램이 아니라 ClusterDeck 앱 실행 파일(SwiftUI 바이너리)의 복사본입니다. UI를 만들기 전에 아래 인자를 먼저 처리합니다. SHA-256이 달라졌을 때만 다시 복사하며, 같은 실행 파일이 다음 인자를 받으면 GUI 대신 응답기로 동작합니다.

| 인자 | 기본값 | 설명 |
|---|---|---|
| `--dns-responder` | - | 응답기 모드 |
| `--zones <path>` | (필수) | zone·A 레코드 파일(`zones.json`) |
| `--status <path>` | zones 파일과 같은 디렉터리의 `status.json` | 상태 기록 위치 |
| `--port <port>` | `15353` | loopback 리스닝 포트 |
| `--dns-responder-selftest` | - | 단독으로만 사용. 아무것도 바꾸지 않고 `clusterdeck-dns-responder-ok v1`을 출력한 뒤 종료 |

LaunchAgent plist는 이 바이너리를 `--dns-responder --zones ~/.clusterdeck/dns/zones.json --status ~/.clusterdeck/dns/status.json --port 15353`으로 실행하고, 표준 오류를 `~/.clusterdeck/dns/agent.err.log`에 남깁니다.

## 실제 Mac 검증 스크립트

CHANGELOG 기준으로 일부 로컬 DNS 수명주기 경로(로그아웃·로그인 후 agent 유지, 포트 점유 정리, admin 프롬프트 취소, 마지막 로컬 DNS Profile 제거)는 단위 테스트로만 확인되었고 실제 Mac 검증이 남아 있습니다(#95). 저장소의 `scripts/`에 이를 위한 스크립트가 있습니다. 모두 `sudo`를 쓰지 않고 `/etc`, `~/.clusterdeck`, `~/Library`에 쓰지 않습니다.

| 스크립트 | 용도 |
|---|---|
| `test-real-mac-local-dns.sh [--teardown] [--expect-failure <host>]... [<host>[=<ipv4>]]...` | 읽기 전용 점검. LaunchAgent 실행, `status.json`, 15353 포트 소유, 관리 resolver 파일, `dig`, Safari 경로 probe를 차례로 확인. `--teardown`은 **Remove from local DNS** 이후 agent·포트·resolver 파일이 모두 사라졌는지 확인. `CLUSTERDECK_DNS_DIR`로 dns 디렉터리를 바꿀 수 있음 |
| `verify-local-dns-lifecycle.sh <command>` | #95 항목을 안내형으로 수행. `snapshot`, `restore-check <dir>`, `item1-before` / `item1-after <dir>`(로그아웃·로그인), `item3`(포트 점유, 명시적으로 `y`를 입력하면 agent를 bootout하고 임시 점유 프로세스를 띄움), `item4`(프롬프트 취소), `item5`(마지막 Profile 제거), `safari`. 특권 변경은 UI에서만 하도록 안내 |
| `verify-safari-resolution.swift <hostname> [--expect-ip <ipv4>] [--expect-failure]` | Network.framework·URLSession 경로로 이름 해석을 확인. 종료 코드 0 통과, 2 resolver 지연, 3 잘못된 IP, 4 예상 밖 결과, 5 URLSession probe 실패 |

```bash
scripts/test-real-mac-local-dns.sh argocd.lab.example.internal=192.0.2.20
swift scripts/verify-safari-resolution.swift argocd.lab.example.internal --expect-ip 192.0.2.20
```

snapshot 결과에는 사설 인프라 정보가 들어가므로 로컬에만 둡니다.

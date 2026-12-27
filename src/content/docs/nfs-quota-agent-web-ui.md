---
title: "웹 UI"
description: "NFS Quota Agent에 내장된 대시보드의 활성화 방법, 탭 구성, 편의 기능과 REST API"
project: "NFS Quota Agent"
path: nfs-quota-agent/web-ui
order: 1306
lastModified: 2026-12-27
---

# 웹 UI

> 기준 버전: nfs-quota-agent v0.7.0 (2026-12-23 릴리스) · 2026-12-27 확인

에이전트 바이너리에는 단일 HTML 대시보드와 이를 받치는 `/api/*` 엔드포인트가 들어 있습니다. 별도 프런트엔드 배포 없이 에이전트와 같은 프로세스에서 동작합니다.

## 활성화

- **에이전트와 함께**: `nfs-quota-agent run --enable-ui --ui-addr=:8080`
- **Helm**: `webUI.enabled=true`, `webUI.addr=":8080"` — Service에 UI 포트가 추가됩니다
- **단독 실행**: `nfs-quota-agent ui --path=/data --addr=:8080` — Kubernetes 연결 없이 디스크·quota·감사 로그만 보여줍니다. 감사 로그 경로(`--audit-log`)가 항상 설정되므로 Audit Logs 탭이 켜지고, Orphans·Trends·Policies·Quota Policies는 꺼집니다

CLI로 띄운 경우 `http://<host>:8080`을 엽니다. chart는 `hostNetwork`·`hostPort`를 쓰지 않고 `ClusterIP` Service로만 노출하므로 port-forward 후 `http://localhost:8080`을 엽니다.

```bash
kubectl -n <namespace> port-forward svc/nfs-quota-agent 8080:8080
```

## 인증

기본적으로 `/api/*`는 인증이 없으며 에이전트가 시작 시 경고를 남깁니다. 토큰을 설정하면 모든 `/api/` 요청에 `Authorization: Bearer <token>`이 필요합니다(페이지 `/`는 공개). 토큰은 환경 변수 `NFS_QUOTA_UI_AUTH_TOKEN`에서만 읽고 플래그는 없으며 출력 가능한 ASCII를 씁니다.

```bash
openssl rand -hex 32 | tr -d '\n' > token
kubectl -n <namespace> create secret generic nfs-quota-agent-ui --from-file=token=token
rm token

helm upgrade --install nfs-quota-agent ./charts/nfs-quota-agent -n <namespace> \
  --set webUI.enabled=true \
  --set webUI.auth.existingSecret=nfs-quota-agent-ui
```

- Secret이나 키(`webUI.auth.secretKey`, 기본 `token`)가 없으면 컨테이너가 시작되지 않습니다. 변수를 설정했는데 비어 있으면 프로세스가 에러로 종료하며, `run --enable-ui`라면 quota 강제를 포함한 에이전트 전체가 멈춥니다.
- 토큰은 시작 시 읽으므로 바꾼 뒤에는 DaemonSet을 재시작합니다.
- `401`을 받으면 페이지가 내용을 숨기고 토큰 입력 폼을 띄웁니다. 로그인 후 대기 중인 읽기는 반복하지만 삭제·정리 같은 작업은 다시 실행해야 합니다. 토큰은 해당 탭의 `sessionStorage`에만 저장합니다.
- 토큰 유무와 관계없이 다른 origin의 브라우저 쓰기 요청(`GET`·`HEAD`·`OPTIONS` 외)은 403입니다. `Origin`·`Sec-Fetch-Site` 헤더가 없는 `curl` 등은 영향이 없습니다. reverse proxy는 `Host` 헤더를 유지해야 하며, 페이지는 프레임에 넣을 수 없습니다.
- UI는 평문 HTTP입니다. Live 모드에서는 orphan 디렉터리 삭제까지 가능하므로 `networkPolicy.enabled`나 port-forward로 접근을 좁히고, 신뢰할 수 없는 네트워크에서는 앞단에 TLS를 둡니다.

## 화면 구성

상단 요약 카드(디스크 전체·사용량·남은 용량, quota가 설정된 디렉터리 수)와 함께 네임스페이스별 사용량 패널이 표시됩니다. 디스크 사용 도넛 차트와 사용량 상위 8개 디렉터리 막대 차트(나머지는 "Other")가 있고, 막대를 누르면 해당 디렉터리로 검색이 걸립니다.

탭은 켜진 기능에 따라 나타납니다.

| 탭 | 필요한 설정 | 내용 |
|---|---|---|
| Quotas | 항상 | 디렉터리별 PV/PVC, 사용량, quota, 남은 용량, 적용 상태(`Applied`·`Pending`·`Failed`), 사용 상태 |
| Orphans | `--enable-auto-cleanup` | orphan 목록, 유예 기간 상태(Can Delete / In Grace Period), Scan Now, Clean Up |
| Trends | `--enable-history` | 사용량 추이 차트(24h·7d·30d·사용자 지정 범위), 24h/7d/30d 변화량 |
| Policies | `--enable-policy` | advisory namespace 정책(LimitRange·annotation·ResourceQuota)과 위반 목록 |
| Quota Policies | `--enable-quota-policy` | `QuotaPolicy` 목록: priority, default/min/max, enforceMax, matched/applied/shadowed, conditions (읽기 전용) |
| Audit Logs | `--enable-audit` | 감사 로그, action·실패만 보기 필터, CSV 내보내기 |

### Quotas 탭

- 컬럼 헤더 클릭 정렬(새로고침 후에도 유지), 디렉터리 이름·경로 검색
- 행을 펼치면 하위 디렉터리와 파일 크기를 보여주는 파일 브라우저
- **Export CSV**로 현재 목록을 브라우저에서 CSV로 저장

### Orphans 탭

- **Scan Now**: 즉시 orphan 스캔
- **Clean Up**: dry-run 결과(검사 수·orphan 수)를 먼저 보여준 뒤 확인을 받아 일괄 정리. 버튼은 모드와 관계없이 탭에 표시되지만, 실제 삭제는 정리가 꺼져 있거나 dry-run이면 403이고 유예 기간 안의 orphan은 건너뜁니다
- **Delete Selected**: Live 모드(`--cleanup-dry-run=false`)에서만 체크박스와 함께 표시되며, 선택한 디렉터리를 확인 후 삭제. 유예 기간 안의 orphan은 체크박스가 비활성이며 서버도 403으로 거부합니다
- 삭제 요청은 HA standby 인스턴스에서 409로 거부됩니다

> **업그레이드 주의**: v0.6.0까지의 **Clean Up**은 dry-run과 유예 기간을 무시하고 일부 레이아웃에서 사용 중인 데이터를 목록에 올릴 수 있었습니다. v0.6.0에서는 이 버튼을 쓰지 말고 업그레이드합니다. orphan 보호 규칙과 한계는 [부가 기능 가이드](/oss/nfs-quota-agent/features)를 참고하세요.

## 편의 기능

- **언어 전환**: 헤더의 버튼으로 English/한국어를 전환하며 선택은 `localStorage`에 저장
- **다크 모드**: 달 아이콘으로 테마 전환
- **자동 새로고침**: 일시정지/재개 버튼과 5s·10s(기본)·30s·60s 간격 선택, 현재 탭에 필요한 API만 다시 조회
- **HA standby 배지**: 인스턴스가 standby이면 헤더에 "quota 변경이 거부됩니다" 배지 표시
- **단축키**: `R` 새로고침, `/` 검색창 포커스, `1`~`5` 탭 이동(Quotas·Orphans·Trends·Policies·Audit 순, Quota Policies 탭은 번호 없음). 입력창에 포커스가 있으면 동작하지 않습니다

## REST API

| Endpoint | Method | 설명 |
|---|---|---|
| `/api/status` | GET | 디스크·quota 요약 |
| `/api/quotas` | GET | PV/PVC 정보를 포함한 quota 목록 |
| `/api/config` | GET | 켜진 기능 플래그 |
| `/api/files?path=...` | GET | 디렉터리 내용 |
| `/api/audit` | GET | 감사 로그(`limit`, `action`, `fails_only`, `pv`, `namespace`, `path`, `start_time`, `end_time` 필터) |
| `/api/orphans` | GET | orphan 목록과 정리 설정 |
| `/api/orphans/scan` | POST | 즉시 스캔 |
| `/api/orphans/cleanup` | POST | 일괄 정리(`dryRun` 지정, 기본 dry-run) |
| `/api/orphans/delete` | POST | 단일 orphan 삭제(Live 모드 전용) |
| `/api/history?path=...` | GET | 경로별 사용량 이력 |
| `/api/history/stats` | GET | 이력 저장소 통계 |
| `/api/trends` | GET | 사용량 추이 |
| `/api/policies` | GET | advisory namespace 정책 |
| `/api/violations` | GET | 정책 위반 |
| `/api/quota-policies` | GET | `QuotaPolicy` 목록(읽기 전용) |

```bash
curl http://localhost:8080/api/status
curl "http://localhost:8080/api/audit?limit=100&action=CREATE"
curl http://localhost:8080/api/quota-policies
# 토큰을 설정했다면 각 명령에 -H "Authorization: Bearer $TOKEN" 추가
```

## 엔드포인트 동작 세부

v0.7.0 `internal/ui/server.go` 기준입니다. 응답은 모두 JSON이며, 오류는 `{"error": "..."}` 형태입니다.

| Endpoint | 동작 |
|---|---|
| `/api/files` | `path` 필수(없으면 400). 경로와 심볼릭 링크를 해석한 실제 경로가 모두 export 기준 디렉터리 안이어야 하며, 벗어나면 403. 하위 디렉터리 크기는 재귀 합산하고, 디렉터리를 먼저·이름순으로 정렬 |
| `/api/audit` | `limit` 기본 100, 최대 1000. 조건에 맞는 항목 중 가장 최근 것부터 자름. 시각은 RFC3339 |
| `/api/history` | `path` 필수. `period=24h`(기본)·`7d`·`30d` 또는 RFC3339 `start`와 `end`를 함께 지정(둘 중 하나만 있거나 `start`가 `end`보다 늦으면 400) |
| `/api/history/stats` | 경로 없이 항목 수, 경로 수, 가장 오래된·최신 스냅샷 시각 |
| `/api/config` | `auditEnabled`, `cleanupEnabled`, `historyEnabled`, `policyEnabled`, `quotaPolicyEnabled` |
| `/api/orphans/scan` | POST만 허용(그 밖은 405). 즉시 스캔한 목록과 개수 |
| `/api/orphans/cleanup` | POST만 허용. 본문 `{"dryRun": true}`(또는 `dry_run`), 생략 시 dry-run. 응답은 `scanned`, `orphaned`, `eligible`, `skipped`, `cleaned`. 유예 기간 안의 orphan은 `skipped`. `dryRun: false`는 자동 정리가 꺼져 있거나 dry-run이면 403, standby면 409 |
| `/api/orphans/delete` | POST만 허용. 본문 `{"path": "..."}`. 자동 정리가 꺼져 있거나 dry-run이거나 유예 기간 안이면 403, standby면 409, 현재 orphan 목록에 없는 경로면 404 |

- UI에서 수행한 orphan 삭제는 감사 로그가 켜져 있으면 `CLEANUP` 항목으로 남습니다.
- 모든 `/api/*` 경로는 인증 미들웨어를 거칩니다. 토큰이 설정되어 있으면 `Bearer ` 형식이 아니거나 값이 다를 때 `401`(`WWW-Authenticate: Bearer`)이고, 없으면 그대로 통과합니다.
- UI 서버는 읽기 10초, 헤더 읽기 5초, 쓰기 30초, idle 120초 타임아웃을 씁니다.

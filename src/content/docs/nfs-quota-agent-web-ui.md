---
title: "웹 UI"
description: "NFS Quota Agent에 내장된 대시보드의 활성화 방법, 탭 구성, 편의 기능과 REST API"
project: "NFS Quota Agent"
path: nfs-quota-agent/web-ui
order: 1306
lastModified: 2026-12-28
---

# 웹 UI

> 기준 버전: nfs-quota-agent v0.7.1 (2026-12-27 릴리스) · 2026-12-28 확인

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

v0.7.1의 Quotas 첫 화면은 문제가 있는 볼륨부터 보여줍니다.

1. 디스크 한 줄 요약: 전체, 사용량, 남은 용량, quota가 있는 디렉터리 수.
2. 상태 칩과 개수: **Failed**, **Exceeded**(100% 이상), **Warning**(90% 이상), **OK**, **No quota**. 누르면 표를 거르고 다시 누르면 해제합니다. limit을 읽지 못하면 **Limit unknown** 칩이 생깁니다.
3. **Needs attention**: 실패, 초과, 경고 순의 볼륨과 사유 한 문장, 다음 조치, PV 이름 복사 버튼.

디스크 도넛, 네임스페이스별 사용량, 사용량 상위 8개 디렉터리 차트(나머지는 "Other", 막대를 누르면 검색 적용)는 표 아래 **Charts**에 접혀 있습니다.

탭은 켜진 기능에 따라 나타납니다.

| 탭 | 필요한 설정 | 내용 |
|---|---|---|
| Quotas | 항상 | 디렉터리별 PV/PVC, 사용량, quota, 남은 용량, 상태 배지(Failed·Exceeded·Warning·OK·No quota) |
| Orphans | `--enable-auto-cleanup` | orphan 목록, 유예 기간 상태(Can Delete / In Grace Period), Scan Now, Clean Up, Delete Selected |
| Trends | `--enable-history` | 사용량 추이 차트(24h·7d·30d·사용자 지정 범위), 24h/7d/30d 변화량 |
| Policies | `--enable-policy` | advisory namespace 정책(LimitRange·annotation·ResourceQuota)과 위반 목록 |
| Quota Policies | `--enable-quota-policy` | `QuotaPolicy` 목록: priority, default/min/max, enforceMax, matched/applied/shadowed, conditions (읽기 전용) |
| Audit Logs | `--enable-audit` | 감사 로그, action·실패만 보기 필터, CSV 내보내기 |

### Quotas 탭

- 어떤 디렉터리가 행인지: export 아래 두 단계까지의 project가 있는 디렉터리는 한 행이고 그 안은 보지 않습니다(`status`·`top`·`report`·메트릭·이력과 동일).
- limit을 읽지 못하면 **No quota**가 아니라 **Limit unknown**으로 표시하고 사유를 알려 줍니다. PV 목록을 읽지 못하면 PV 정보는 마지막으로 읽은 시각 표시와 함께 남기거나 **PV unknown**으로 표시합니다.
- 기본 정렬은 심각도 순입니다. 컬럼 헤더 정렬, 디렉터리·경로·PV·PVC·네임스페이스·실패 사유 검색, 상태 필터는 새로고침 후에도 유지됩니다.
- 행의 ▶ 버튼(또는 행)으로 파일 브라우저를 펼치고, **Export CSV**는 페이지·검색·필터와 무관하게 전체 볼륨을 저장합니다.

### Orphans 탭

- **Scan Now**: 즉시 orphan 스캔
- **Clean Up**: 유예 기간이 지난 orphan을 경로·크기·나이까지 나열한 확인 패널을 띄우고, 확인하면 **그 목록만** 한 번의 요청으로 삭제합니다. 패널이 열린 동안 새로 삭제 가능해진 디렉터리는 삭제하지 않습니다(v0.7.0까지는 요청 시점에 가능한 것을 모두 삭제)
- **Delete Selected**: Live 모드(`--cleanup-dry-run=false`)에서만. 선택은 새로고침·페이지 이동에도 유지되고, 유예 기간 안의 orphan은 선택할 수 없습니다
- 삭제 결과는 부분 실패·알 수 없음(네트워크 오류 등)까지 알려 주며, 알 수 없는 경우 목록을 다시 읽습니다. 서버 스캔이 실패하면(`scan_failed`) 아무것도 지우지 않습니다. 이름이 올바른 UTF-8이 아니거나 U+FFFD를 담은 디렉터리는 대시보드에서 지울 수 없습니다
- 삭제 요청은 HA standby 인스턴스에서 409로 거부됩니다

> **업그레이드 주의**: v0.6.0까지의 **Clean Up**은 dry-run과 유예 기간을 무시하고 일부 레이아웃에서 사용 중인 데이터를 목록에 올릴 수 있었습니다. v0.6.0에서는 이 버튼을 쓰지 말고 업그레이드합니다. orphan 보호 규칙과 한계는 [부가 기능 가이드](/oss/nfs-quota-agent/features)를 참고하세요.

### Audit 탭

- 기본은 최신 순입니다. 선택한 개수(50·100·200·500·1000)까지만 읽고 페이지를 나누지 않으며, 현재 로그 파일만 읽습니다(100MB에서 회전).
- action 필터는 CREATE·UPDATE·DELETE·CLEANUP과 실패만 보기입니다. 파싱할 수 없는 줄이 있으면 개수를 알려 줍니다.

## 편의 기능

- **언어 전환**: 헤더의 버튼으로 English/한국어를 전환하며 선택은 `localStorage`에 저장
- **다크 모드**: 달 아이콘으로 테마 전환
- **자동 새로고침**: 일시정지/재개 버튼과 5s·10s·30s·60s 간격 선택. 상태·볼륨 목록·열린 탭을 다시 읽고, 페이지가 숨겨지면 멈춥니다. 펼친 행, 스크롤, 포커스, 입력, 선택, 검색·정렬이 유지됩니다
- **페이지네이션**: 25행을 넘는 목록은 페이지로 나누며 **Rows per page**는 25·50(기본)·100·200(`localStorage`에 저장). 검색·필터·정렬을 적용한 뒤 나누므로 모든 페이지에서 검색되고, 서버는 여전히 전체를 읽습니다
- **로드 오류**: 소스마다 무엇이 실패했는지(HTTP 상태 또는 `no answer`)와 화면 데이터의 시각을 보여주고 **Retry**를 제공합니다. 읽지 못한 데이터를 `0`이나 빈 목록으로 표시하지 않습니다
- **HA standby 배지**: 인스턴스가 standby이면 헤더에 "quota 변경이 거부됩니다" 배지 표시
- **링크**: 열린 탭은 URL fragment(`#orphans`, `#trends`, `#audit` 등)에 유지됩니다

### 단축키

| 키 | 동작 |
|---|---|
| `R` | 새로고침 |
| `1`~`6` | 보이는 탭 순서대로 이동(전부 켜면 Quotas·Orphans·Trends·Policies·Quota Policies·Audit). v0.7.0까지는 `5`가 Audit이고 Quota Policies는 번호가 없었습니다 |
| `/` | Quotas는 검색창, Audit는 action 필터에 포커스 |
| `?` | 단축키 목록 |
| `Esc` | 목록 닫기, 삭제 확인·미리보기 취소 |
| `←` `→`, `Home`, `End` | 탭 바에서 이동 |

헤더의 **Single-key shortcuts**를 끄면 단일 키 단축키가 꺼집니다. 입력 중, 로그인·삭제 확인이 열려 있을 때는 동작하지 않습니다.

### 접근성

- 본문 바로가기 링크, 화살표로 움직이는 탭, 정렬 가능한 헤더, 확장 행 버튼, 포커스 가능한 파일 목록을 지원합니다. 새로고침은 포커스를 옮기지 않고, 삭제 확인 버튼에는 포커스를 자동으로 주지 않습니다.
- 스크린 리더용 이름·상태·오류 알림, 텍스트로 함께 표시하는 상태, `prefers-reduced-motion` 대응이 있습니다.
- 알려진 한계(적합성 주장 없음): 실제 스크린 리더로 시험하지 않았고, 좁은 화면에서 표는 가로 스크롤되며, 일부 정보는 마우스 tooltip에만 있습니다. 릴리스 노트에 따르면 대시보드는 stub/fake 데이터의 headless Chromium으로만 확인했고 다른 브라우저는 확인하지 않았습니다.

## REST API

| Endpoint | Method | 설명 |
|---|---|---|
| `/api/status` | GET | 디스크·quota 요약 |
| `/api/quotas` | GET | PV/PVC, 적용 상태·실패 사유를 포함한 quota 목록 |
| `/api/quota-reasons` | GET | 실패 사유별 설명과 다음 조치(영어·한국어) |
| `/api/config` | GET | 켜진 기능 플래그 |
| `/api/files?path=...` | GET | 디렉터리 내용 |
| `/api/audit` | GET | 감사 로그(`limit`, `action`, `fails_only`, `pv`, `namespace`, `path`, `start_time`, `end_time` 필터) |
| `/api/orphans` | GET | orphan 목록과 정리 설정 |
| `/api/orphans/scan` | POST | 즉시 스캔 |
| `/api/orphans/cleanup` | POST | 유예가 지난 orphan 전체 정리(`dryRun` 지정, 기본 dry-run) |
| `/api/orphans/delete` | POST | 단일 orphan 삭제(Live 모드 전용) |
| `/api/orphans/delete-listed` | POST | 나열한 orphan만 삭제 |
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

`Accept-Encoding: gzip`을 보낸 `GET`은 1KiB 이상의 응답을 gzip으로 받습니다(`Vary: Accept-Encoding`, `HEAD`·`POST`는 압축하지 않음). 쿠키로 로그인시키는 reverse proxy를 앞에 두면 압축된 응답 크기가 다른 사이트의 요청으로 측정될 수 있으므로 proxy에서 `Accept-Encoding`을 제거합니다.

## 엔드포인트 동작 세부

v0.7.1 `internal/ui` 기준입니다. 응답은 모두 JSON이며, 오류는 `{"error": "..."}` 형태입니다. 스크립트는 상태 코드를 확인합니다. v0.7.1부터 읽기 실패는 빈 성공이 아니라 500입니다.

| Endpoint | 동작 |
|---|---|
| `/api/status` | export를 읽지 못하면 500. limit을 읽지 못하면 200에 `quotaReportAvailable: false`와 합계 `null`, PV를 읽지 못하면 `pvKnown: false` |
| `/api/quotas` | 목록을 읽지 못하면 500. PV를 읽지 못하면 200이며 행에 `pvKnown: false`, 헤더 `X-NFS-Quota-PV-Known: false` |
| `/api/files` | `path` 필수(없으면 400). 경로와 심볼릭 링크를 해석한 실제 경로가 모두 export 기준 디렉터리 안이어야 하며, 벗어나면 403 |
| `/api/audit` | `limit` 기본 100, 최대 1000. 조건에 맞는 항목 중 가장 최근 것부터 자름. 시각은 RFC3339. 파싱 못 한 줄 수는 `skipped` |
| `/api/history` | `path` 필수. `period=24h`(기본)·`7d`·`30d` 또는 RFC3339 `start`와 `end`를 함께 지정(둘 중 하나만 있거나 `start`가 `end`보다 늦으면 400) |
| `/api/history/stats` | 경로 없이 항목 수, 경로 수, 가장 오래된·최신 스냅샷 시각 |
| `/api/config` | `auditEnabled`, `cleanupEnabled`, `historyEnabled`, `policyEnabled`, `quotaPolicyEnabled` |
| `/api/policies`, `/api/violations`, `/api/quota-policies` | PV·LimitRange·ResourceQuota·namespace 또는 `QuotaPolicy`를 읽지 못하면 500 |
| `/api/orphans`, `/api/orphans/scan` | 스캔 실패는 500. `scan`은 POST만(그 밖은 405) |
| `/api/orphans/cleanup` | POST만. 본문 `{"dryRun": true}`(또는 `dry_run`), 생략 시 dry-run(본문이 없으면 400, 64KiB를 넘으면 413). 응답은 `scanned`, `orphaned`, `eligible`, `skipped`, `cleaned`. 유예 기간 안의 orphan은 `skipped`. `dryRun: false`는 자동 정리가 꺼져 있거나 dry-run이면 403, standby면 409, 스캔 실패면 500 |
| `/api/orphans/delete` | POST만. 본문 `{"path": "..."}`. 자동 정리가 꺼져 있거나 dry-run이거나 유예 기간 안이면 403, standby면 409, 현재 orphan 목록에 없는 경로면 404, 스캔 실패면 500 |
| `/api/orphans/delete-listed` | POST만. 본문 `dryRun`(기본 true), `requestId`(16~64자 `A-Z a-z 0-9 _ -`, 필수), `paths`(최대 10000개, 각 4096바이트). 경로별 `code`: `deleted`, `would_delete`, `not_found`, `grace_period`, `failed`. 같은 `requestId`의 반복은 첫 응답을 돌려주고, 내용이 다르면 422, 동시 실행 한도는 429, 경로·본문 한도 초과는 413. cleanup과 같은 403·409 조건 |

- `delete-listed`가 없는 이전 에이전트는 이 경로에 대시보드 페이지(200)를 답하고 아무것도 지우지 않습니다. 기록(`requestId`)은 메모리에만 있어 재시작·다른 replica에는 적용되지 않습니다.
- UI에서 수행한 orphan 삭제는 감사 로그가 켜져 있으면 `CLEANUP` 항목으로 남습니다. project 매핑이 함께 제거되면 `DELETE`(`orphan_removed`) 항목도 남습니다.
- 모든 `/api/*` 경로는 인증 미들웨어를 거칩니다. 토큰이 설정되어 있으면 `Bearer ` 형식이 아니거나 값이 다를 때 `401`(`WWW-Authenticate: Bearer`)이고, 없으면 그대로 통과합니다.
- UI 서버는 읽기 10초, 헤더 읽기 5초, 쓰기 30초, idle 120초 타임아웃을 씁니다. `delete-listed`만 쓰기 시간을 10분까지 늘립니다.

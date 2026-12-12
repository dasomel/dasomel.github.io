---
title: Siqoq 로컬 웹 대시보드
description: siqoq ui serve가 띄우는 읽기 전용 대시보드의 화면, API, 설정과 보안 경계.
project: Siqoq
path: siqoq/dashboard
order: 1705
lastModified: 2026-12-11
---

# Siqoq 로컬 웹 대시보드

> 기준 버전: Siqoq main ce73e0a (2026-12-07) · 2026-12-11 확인

`siqoq ui serve`는 표준 라이브러리 `http.server`의 `ThreadingHTTPServer`로 읽기 전용 대시보드를 띄웁니다. 추가 의존성이 없어 base install에서 바로 쓸 수 있고, 화면의 값은 모두 같은 프로세스의 capability·fleet·scenario·skill 모듈에서 읽은 실제 데이터입니다.

```bash
siqoq ui serve \
  --fleet-inventory examples/fleet/inventory.jsonl \
  --fleet-results-dir examples/fleet/results \
  --scenario-catalog examples/scenarios/catalog.json
# siqoq dashboard (read-only) at http://127.0.0.1:8000/
```

| 옵션 | 기본값 | 화면에 미치는 영향 |
|---|---|---|
| `--host` | `127.0.0.1` | bind 주소 |
| `--port` | `8000` | bind 포트 |
| `--fleet-inventory` | 없음 | Fleet 섹션과 "fleet nodes" 지표 |
| `--fleet-results-dir` | 없음 | Observability 섹션과 "events observed", "non-noop actions" 지표 |
| `--scenario-catalog` | 없음 | Scenario results 섹션과 "scenarios passing" 지표 |

세 데이터 옵션은 모두 선택입니다. 지정하지 않은 소스는 "구성되지 않음"으로, 경로가 없는 소스는 "사용할 수 없음"과 사유로 표시되며 서버 오류가 되지 않습니다. Catalog 안 scenario 설정의 fixture 경로는 현재 디렉터리 기준이므로 예제 catalog는 저장소 루트에서 띄워야 통과합니다.

## 경로

| 경로 | 응답 |
|---|---|
| `/` | 대시보드 HTML |
| `/guide` | 동작 원리 안내 HTML |
| `/api/snapshot` | 현재 상태 JSON (`application/json`) |
| `/assets/app.css`, `/assets/app.js`, `/assets/i18n.js` | 정적 자산 |
| 그 외 | 404 |

GET만 처리하며 쓰기 endpoint는 없습니다. 경로는 고정 allowlist와 정확히 일치해야 하므로 `../` 같은 요청 경로가 패키지 파일 조회로 이어지지 않습니다. 페이지와 자산은 프로세스 안에서 캐시되고 `/api/snapshot`만 매번 새로 계산됩니다. HTTP 접근 로그는 출력하지 않습니다.

## `/api/snapshot` 구조

| 키 | 내용 |
|---|---|
| `capabilities` | 대시보드 프로세스의 `RuntimeCapabilities` |
| `skills` | 내장 skill catalog |
| `fleet_inventory` | `configured`, `available`, `entries` 또는 `reason` |
| `fleet_observability` | `configured`, `available`, `summary`(`fleet observe`와 같은 집계) 또는 `reason` |
| `scenario_catalog` | `configured`, `available`, `results`(`entry_id`, `passed`, `detail`) 또는 `reason` |

Scenario catalog는 snapshot 요청마다 전체 항목을 다시 실행합니다. 이때 각 설정의 `output_path`는 무시되므로 GET 요청이 호스트에 파일을 쓰지 않습니다. 항목 수가 많으면 요청마다 그만큼 실행 시간이 듭니다.

## 화면 구성

| 섹션 | 내용 |
|---|---|
| Summary | fleet nodes, scenarios passing(통과/전체), events observed, non-noop actions 네 지표. 새로고침마다 아래 섹션 데이터로 다시 계산 |
| Fleet | inventory 한 줄당 카드 하나, capability와 마지막 보고 시각. 노드가 둘 이상이면 `last_seen`이 가장 오래된 노드에 "stalest" 표시 |
| Scenario results | catalog 항목별 pass/fail과 상세 메시지 |
| Observability | 결과 파일 전체의 event type별 개수와 action outcome별 개수. 실시간 stream이 아닌 정적 집계 |
| This host | 대시보드 프로세스 자신의 capability |
| Skill catalog | event type과 skill 이름 매핑 |

상단에는 호스트 정보, 마지막 갱신 시각, 수동 Refresh 버튼, 자동 새로고침(15초·30초·60초, 기본 꺼짐)과 언어 전환(EN·한국어)이 있습니다. 각 섹션의 정보 버튼을 누르면 값이 어디서 왔는지 설명이 펼쳐집니다. 자동 새로고침 설정과 언어는 브라우저 `localStorage`에 저장되고, 언어는 `?lang=ko|en` 쿼리, 저장된 값, 브라우저 언어 순서로 정해집니다.

`/guide` 페이지는 센서에서 action까지의 핵심 루프, 배포 모드, 대시보드 섹션과 이 흐름의 대응, 남은 과제를 다이어그램으로 설명합니다.

## 보안 경계

- 기본 bind는 localhost이고 인증이 없습니다. `--host 0.0.0.0`처럼 외부에 노출하는 것은 운영자 선택이며, 그 경우 앞단 인증은 운영자가 직접 구성해야 합니다.
- 화면에서 장치나 fleet 상태를 바꿀 수 있는 기능은 없습니다.
- snapshot에는 호스트의 OS·아키텍처와 설치된 extra 정보, inventory의 노드 정보가 그대로 담깁니다.

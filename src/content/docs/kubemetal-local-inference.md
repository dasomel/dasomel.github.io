---
title: 로컬 추론 런타임
description: MLX 스튜디오 추론 런타임 서브탭의 oMLX/mlx-lm 런타임 계층 — 런타임 감지와 기능, 시작 옵션, 모델 풀 관리, 로드 사전점검, API 점검·연결 프로필·진단, KV 캐시 정리, K3s 브리지, 벤치마크와 검증 스크립트.
project: KubeMetal
path: kubemetal/local-inference
order: 1807
lastModified: 2026-12-28
---

# 로컬 추론 런타임

> 기준 버전: KubeMetal v0.3.9 (2026-12-28 릴리스) · 2026-12-28 확인

v0.3.0에서 추가된 로컬 추론 런타임 계층을 정리합니다. 기존 단일 모델 서빙(`mlx_lm.server` / mlx-vlm, 서빙·채팅 서브탭)은 그대로 두고, 설치돼 있으면 oMLX를 멀티 모델 런타임으로 우선 사용합니다. oMLX는 필수 의존성이 아니며, KubeMetal은 oMLX를 설치하거나 업그레이드하지 않고 감지만 합니다.

<Mermaid chart={`flowchart TB
  APP["로컬 클라이언트<br/>에이전트 · 앱"] --> API["로컬 AI API 경계<br/>127.0.0.1:포트"]
  POD["K3s 워크로드"] --> BR["mac-gpu-service → KubeMetal 릴레이"]
  BR --> API
  API --> OMLX["oMLX (우선)<br/>멀티 모델 · 계층형 KV 캐시"]
  API --> MLXLM["mlx_lm.server (폴백)"]
  OMLX --> METAL["MLX / Metal<br/>통합 메모리"]
  MLXLM --> METAL`} />

## 런타임 어댑터와 기능

앱은 런타임 두 개를 알고 있습니다. 아래 기능은 앱이 런타임별로 **광고하는** 값이며, 실제 엔드포인트가 지원하는지는 운영 카드의 API 점검으로 따로 확인합니다.

| 런타임 | 기본 포트 | 앱이 광고하는 기능 | 설치 |
|---|---|---|---|
| **oMLX** | 8000 | OpenAI chat·Responses, Anthropic messages, embeddings, rerank, 멀티 모델, 로드/언로드, 고정(pin), TTL, continuous batching, 계층형 KV 캐시, MCP | macOS 앱(`~/.omlx/bin/omlx`) 또는 Homebrew `jundot/omlx` 탭(`brew install jundot/omlx/omlx`) |
| **mlx-lm** | 8080 | OpenAI chat | MLX 환경 설정이 설치 |

- oMLX 실행 파일은 CLI 검색 경로의 `omlx`, `~/.omlx/bin/omlx`, `/opt/homebrew/bin/omlx`, `/usr/local/bin/omlx` 순으로 찾습니다.
- 공유 런타임 수명주기(시작·정지)는 oMLX만 다룹니다. mlx-lm은 기존 서빙·채팅 서브탭 경로로 관리합니다.
- **환경·진단** 서브탭의 런타임 준비 상태 카드가 oMLX의 감지 결과(버전·실행 파일 경로), 설치 안내, 마지막 관리 런타임 종료 기록을 보여 줍니다. 설치되지 않은 oMLX는 오류가 아니라 "선택 기능 · 설치되지 않음"으로 표시됩니다.

## 런타임 시작 옵션

**추론 런타임** 서브탭의 런타임 카드에서 정한 값이 그대로 `omlx serve` 인자가 됩니다.

| 항목 | `omlx serve` 인자 | UI 기본값 | 제약 |
|---|---|---|---|
| 호스트 | `--host 127.0.0.1` | 고정 | 변경 불가 |
| 포트 | `--port` | 8000 | — |
| 모델 디렉터리 | `--model-dir` | `~/.kubemetal/models` | 홈 디렉터리 아래의 존재하는 디렉터리만 |
| 최대 동시 요청 | `--max-concurrent-requests` | 4 | 1–1024 |
| 계층형 KV 캐시 | 끄면 `--no-cache` | 켬 | — |
| SSD 캐시 경로 | `--paged-ssd-cache-dir` | `~/.omlx/cache` | 홈 디렉터리 아래만 |
| SSD 캐시 최대 크기 | `--paged-ssd-cache-max-size` | 20GB | 숫자와 `.`, `K` `M` `G` `T` `B`만 허용 |
| hot RAM 캐시 최대 크기 | `--hot-cache-max-size` | 4GB | 위와 동일 |
| 메모리 가드 | `--memory-guard <단계>` | `balanced` | `off`, `safe`, `balanced`, `aggressive` 중 하나 |

`omlx serve`에는 고정(pin) 플래그가 없으므로 모델 고정은 시작 후 관리 API로 설정합니다. 런타임 출력은 `~/.kubemetal/logs/omlx.log`에 남고, 진단이 이 파일을 읽습니다.

### 소유권 규칙

- 앱이 이미 관리 중인 런타임이 떠 있으면 두 번째 시작을 거부합니다.
- 요청한 포트에서 이미 추론 서버가 응답하면 그 프로세스의 소유권을 가져오지 않고 시작을 거부합니다.
- 정지는 이번 앱 세션에 직접 시작해 PID를 소유한 프로세스에만 SIGTERM을 보냅니다. 90초 안에 끝나지 않으면 아직 종료 중이라는 오류를 돌려주고 소유 상태를 유지합니다. 카드에는 정지·재시작 버튼이 있습니다.
- oMLX 시작·정지·되돌리기는 한 번에 하나만 실행됩니다.

### 시작 이력과 되돌리기

- oMLX 시작도 MLX 서빙과 함께 최근 20건의 이력에 남고, 런타임 카드에서 확인 창을 거쳐 그 설정으로 되돌릴 수 있습니다.
- `/health`가 200으로 응답한 시작만 검증됨으로 표시됩니다. 검증되지 않은 항목은 추가 경고를 확인해야 합니다.
- 되돌리기는 대상의 경로·옵션·포트를 먼저 검사해, 거부되면 실행 중인 서버를 건드리지 않습니다. 대상이 뜨지 않으면 직전 구성을 다시 시작하려고 시도합니다.
- oMLX 서버는 응답 없음 알림 대상이 아닙니다.

### API 키

API 키는 UI 메모리(세션)에만 두고 프로세스 인자나 로그, 생성된 프로필에 남기지 않습니다.

- `/v1/*` 요청은 `Authorization: Bearer` 헤더로 키를 보냅니다.
- oMLX `/admin/api/*`는 bearer 토큰을 받지 않고 세션 쿠키로 인증하므로, 앱이 먼저 로그인해 쿠키를 받은 뒤 관리 요청을 보냅니다.
- 서버에 키가 아직 설정되지 않았으면 관리 요청은 oMLX가 돌려준 문구를 그대로 보여 주고 실패합니다. 최초 키 설정은 사용자가 oMLX 자체 관리 페이지에서 한 번 하는 일이고, KubeMetal은 키 설정 엔드포인트를 호출하지 않습니다.

## 모델 풀

런타임 카드의 모델 풀은 실행 중인 런타임이 보고한 모델과 로드 상태, 고정·기본 여부, 별칭을 보여 줍니다. 모델 목록은 관리 API를 먼저 읽고, 키가 없거나 로그인에 실패하면 인증 없는 `/v1/models`로 대신 읽습니다.

| 동작 | 내용 |
|---|---|
| 로드 / 언로드 | 로드 전에 호스트 자원 사전점검(아래)이 돌고, 거부되면 요청을 보내지 않습니다 |
| 고정 / 해제 | 모델을 풀에 고정 |
| 기본 모델 지정 | 기본 모델 표시 |
| TTL | 초 단위 유휴 TTL |
| 별칭 | 128자 이하, 줄바꿈 불가 |

설정 변경은 **부분 업데이트**로 보냅니다. 바꾸지 않은 항목은 JSON `null`로 보내지 않으므로 하나를 바꿔도 다른 설정이 초기화되지 않습니다.

### 모델 로드 사전점검

예상 메모리는 런타임이 보고한 모델 크기를 쓰고, 없으면 요청에 담긴 추정치를 씁니다.

| 조건 | 판정 |
|---|---|
| 메모리 압력 `critical` | 거부 |
| 발열 `serious` / `critical` | 거부 |
| 예상 모델 메모리가 Metal wired 한도(`iogpu.wired_limit_mb`)의 90% 초과 | 거부 |
| 메모리 압력 `warn` 또는 측정 불가(`unknown`) | 경고 후 진행 |
| 발열 `fair` | 경고 후 진행 |
| 파인튜닝 진행 중 | 경고 후 진행 (예상 메모리가 보호 예산의 절반을 넘으면 그 사실도 경고) |

경고는 로드 결과 메시지 앞에 붙습니다.

## 운영 카드

### API 기능 점검

지정한 엔드포인트에 네 경로를 1토큰짜리 요청으로 찔러 봅니다 — `/v1/chat/completions`, `/v1/messages`, `/v1/embeddings`, `/v1/rerank`. 404/405가 아니면 경로가 있다고 보고(인증·모델·검증 오류도 경로가 있다는 증거), 광고된 기능과 함께 상태 코드와 응답 일부를 보여 줍니다.

### 연결 프로필

에이전트나 앱이 런타임을 API 엔드포인트로만 쓰도록 연결 값을 만들어 줍니다. 호스트 엔드포인트는 `http://127.0.0.1:` 또는 `http://localhost:`여야 하며, 그 외 주소는 거부합니다.

```text
OPENAI_BASE_URL=http://127.0.0.1:<포트>/v1
OPENAI_API_KEY=<set-at-runtime>          # 키가 설정된 경우에만
ANTHROPIC_BASE_URL=http://127.0.0.1:<포트>  # Anthropic messages를 광고하는 런타임만
ANTHROPIC_API_KEY=<set-at-runtime>       # 위 런타임에서 키가 설정된 경우에만
```

브리지가 켜져 있으면 K3s용 베이스 URL도 함께 표시합니다. 프로필에는 실제 키가 들어가지 않으며, 도구 호출 지원은 추론 기능일 뿐 도구 실행 권한과는 별개라는 안내가 붙습니다.

### 런타임 진단

`~/.kubemetal/logs/omlx.log`의 마지막 512KiB를 읽어 알려진 패턴을 찾고, Metal wired 한도와 물리 메모리 값을 함께 보여 줍니다. 각 항목은 가장 최근 줄을 증거로 붙입니다.

| 코드 | 심각도 | 의미 |
|---|---|---|
| `metal-oom` | critical | Metal 메모리 부족 |
| `prefill-memory-guard` | warning | 긴 컨텍스트 요청이 prefill 메모리 가드에 걸림 |
| `metal-cap-conflict` | warning | Metal wired 한도 충돌 (앱은 이 sysctl을 바꾸지 않음) |
| `tiered-cache-evidence` | info | 계층형/프리픽스 캐시 재사용 흔적 |
| `model-eviction-evidence` | info | 모델·캐시 축출 흔적 |
| `no-known-runtime-alerts` | info | 알려진 패턴 없음 — 정상이라는 뜻은 아님 |

### KV 캐시 점검과 정리

- **점검**: 캐시 디렉터리의 크기, 파일·디렉터리 수를 재귀로 셉니다. 심볼릭 링크는 따라가지 않고, 읽지 못한 항목이 있으면 부분 결과로 표시합니다.
- **정리**: 보존 시간(기본 168시간, 최소 1시간)보다 오래된 파일만 대상입니다. 먼저 미리보기(dry-run)로 대상 파일 수와 크기를 보여 주고, 그 결과가 있어야 실제 삭제 버튼이 열립니다. 앱이 관리하는 런타임이 돌고 있으면 정리할 수 없습니다.
- 정리 경로는 홈 디렉터리 아래여야 하고, 홈 자체는 거부합니다. 경로 구성 요소 중 하나가 `cache`이거나 `kv-cache`/`kv_cache`를 포함해야 합니다.

캐시는 성능용 임시 산출물로 취급하며, 모델 출처나 대화 기록의 근거로 쓰지 않습니다. 캐시 호환성 판정(백엔드 명령)은 런타임·런타임 버전·모델 id·리비전·digest·양자화·캐시 포맷 버전 중 하나라도 바뀌거나 알 수 없으면 콜드 캐시로 취급하라고 판정합니다.

## K3s 브리지

브리지 카드는 바인드 호스트(기본 `127.0.0.1`), 브리지 포트(기본 18000), 대상 루프백 포트(기본 8000)를 따로 받습니다. 앱 안의 TCP 릴레이가 `<바인드 호스트>:<브리지 포트>`를 `127.0.0.1:<대상 포트>`로 바이트 단위로 이어 주므로 OpenAI·Anthropic 스트리밍이 그대로 통과합니다.

- 바인드 호스트는 IP 리터럴이어야 하고, **루프백이거나 배포 대상에서 검증된 브리지 주소와 정확히 같을 때만** 허용됩니다. 그 외 사설 주소는 실제 LAN 인터페이스일 수 있어서 거부합니다.
- colima(vz)에서는 VM 안에서 `host.lima.internal:<브리지 포트>`가 루프백에 바인딩된 릴레이에 닿습니다.
- 브리지는 한 번에 하나이고, 포트 0은 거부합니다. K3s 클라이언트의 베이스 URL은 `http://mac-gpu-service:<브리지 포트>/v1`입니다.

## 벤치마크

벤치마크 카드는 런타임, 엔드포인트, 모델, 요청 수, 동시성, 스트리밍 여부, 캐시 상태(`cold` / `warm` / `ssd-restore` / `unknown`)와 모델 출처 정보(저장소, 리비전, digest, 양자화, 런타임 PID, 캐시 경로)를 받아 **실행할 CLI 명령을 만들어 복사**합니다. 측정 자체는 표준 라이브러리만 쓰는 스크립트가 하므로 오프라인에서도 돌릴 수 있습니다.

```bash
python3 scripts/mlx/benchmark_local_inference.py \
  --runtime omlx --endpoint 'http://127.0.0.1:8000' --model '<모델 id>' \
  --requests 8 --concurrency 1 --cache-state warm --stream \
  --output evidence/local-inference/omlx-warm-c1.json
```

`--stream`을 주면 SSE로 TTFT를 함께 잽니다. 프롬프트 기본값은 짧은 Kubernetes 설명 요청, `--max-tokens` 기본값은 128입니다.

## 검증 스크립트

저장소에는 실기기 검증용 스크립트가 함께 있습니다. 모두 런타임을 직접 띄우지 않으며, 앱에서 런타임을 시작한 뒤 실행합니다.

| 스크립트 | 용도 |
|---|---|
| `scripts/mlx/benchmark_local_inference.py` | 처리량·지연·TTFT 측정, JSON 증거 출력 |
| `scripts/mlx/compare_local_inference_benchmarks.py <기준> <후보>` | 두 결과를 지표별로 비교(점수 하나로 합치지 않음). 지연·처리량 회귀 허용치 기본 15%, 측정 프로필이 다르면 실패로 판정(`--allow-profile-difference`면 경고로 완화) |
| `scripts/mlx/verify_omlx_multi_model.py --model-a … --model-b …` | 두 모델의 로드 → 요청 → 전환 → 언로드를 HTTP API로만 반복 검증(`--cycles` 기본 2) |
| `scripts/mlx/run_local_inference_acceptance.sh` | 정적 게이트(`make verify`, `SKIP_STATIC=1`로 생략)부터 벤치마크·멀티 모델·(옵션) 브리지까지 한 번에. `RUNTIME`, `ENDPOINT`, `MODEL_A`, `MODEL_B`, `CACHE_STATE`, `RUN_BRIDGE`, `EVIDENCE_DIR` 등 환경 변수로 조정 |
| `scripts/mlx/verify_local_inference_bridge.sh` | 같은 서비스를 macOS 루프백, 브리지 주소, Colima VM 안에서 각각 호출해 확인(`TARGET_PORT`, `BRIDGE_HOST`, `BRIDGE_PORT`) |
| `scripts/mlx/verify_local_inference_airgap.sh` | DNS·프록시·모델 허브 없이 루프백 런타임이 쓸 수 있는지 확인 |
| `scripts/mlx/evidence_export.py` (`export` / `verify`) | 증거 매니페스트를 파일로 내보내고 원본과 대조 검증 (수집기를 실행하지 않음) |

관련 문서: [MLOps 파이프라인](/oss/kubemetal/mlops) · [성능 최적화 & 운영](/oss/kubemetal/operations) · [시스템 아키텍처](/oss/kubemetal/architecture)

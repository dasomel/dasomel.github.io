---
title: CLI 레퍼런스
description: openforge, openforge-cli, openforge-baseline 바이너리의 명령과 플래그, 종료 코드, 규칙·정책·보정·복구 검증 입력 파일 형식, 환경 변수.
project: OpenForge
path: openforge/reference/cli
order: 1056
lastModified: 2026-12-28
---

# CLI 레퍼런스

> 기준 버전: OpenForge main 43620b3 (2026-12-27) · 2026-12-28 확인

이 페이지는 `src/main.rs`, `src/bin/`, `src/lib.rs`에 구현된 명령과 플래그를 한곳에 모은 참조표입니다. 평가 계층과 점수 해석은 [성숙도 평가 CLI](/oss/openforge/assessment), 규칙별 내용은 [평가 규칙 카탈로그](/oss/openforge/reference/assessment-rules)를 참고하세요.

## 바이너리

| 바이너리 | 역할 |
|---|---|
| `openforge` | 통합 CLI. `assess`, `compare`, `calibrate`, `baseline`, `ontology` 하위 명령 |
| `openforge-cli` | 프런트엔드. `assess`는 같은 디렉터리의 `openforge` 바이너리(없으면 PATH의 `openforge`)에 인자를 그대로 넘기고, `compare`와 `baseline`은 직접 실행합니다. `calibrate`, `ontology`는 없습니다. |
| `openforge-baseline` | `create`, `check`만 제공하는 단독 baseline 도구. 위치 인자 방식입니다. |

첫 인자가 `assess`, `compare`, `calibrate`, `baseline`, `ontology` 중 하나가 아니면 `openforge`는 전체 인자를 `assess` 플래그로 해석합니다(`openforge . --format json`). 오류는 `openforge: <메시지>` 형태로 stderr에 출력되고 종료 코드 1을 반환합니다.

CI(`rust.yml`)와 릴리스 워크플로(`release-rust.yml`)가 빌드하는 대상은 `x86_64-unknown-linux-gnu`, `aarch64-unknown-linux-gnu`, `x86_64-apple-darwin`, `aarch64-apple-darwin` 네 가지입니다.

## `openforge assess [PATH]`

| 플래그 | 기본값 | 설명 |
|---|---|---|
| `PATH` | `.` | 평가할 저장소 루트 |
| `--format text\|json` | `text` | 표준 출력 형식 |
| `--output FILE` | — | `--format`과 관계없이 JSON 보고서를 파일에 저장 |
| `--rules FILE` | 내장 `rules/maturity-v0.1.json` | L1 규칙 세트를 다른 JSON으로 교체 |
| `--profile NAME` | — | 내장 적용 범위 프로필: `production`, `kubernetes-platform`, `oss-library`, `repository` |
| `--policy FILE` | — | 적용 범위와 시한부 waiver를 담은 JSON. `--profile`과 함께 쓰면 정책 파일에 명시한 필드가 프리셋을 덮어쓰고 waiver는 추가됩니다. |
| `--fail-under N` | — | 전체 점수가 N 미만이면 종료 코드 2 |
| `--run-execution` | 꺼짐 | L2 내장 build/test/lint 프로브 실행. 대상 저장소 코드가 실행될 수 있습니다. |
| `--runtime` | 꺼짐 | 선택한 kube context에서 읽기 전용 L3 증거 수집 |
| `--kube-context CTX` | 현재 context | `kubectl --context`로 전달 |
| `--namespace NS` | 전체 | 네임스페이스 단위 런타임 검사를 한 네임스페이스로 제한 |
| `--post-restore-spec FILE` | — | `RT-021` 사후 복구 기능 프로브 명세 |
| `--web-cache-url URL` | — | `WEB-008`: 지정한 이미지 URL에 HEAD 요청 1회 |
| `--web-cache-effectiveness-url URL` | — | `WEB-009`: 지정한 이미지 URL에 HEAD 요청 2회 |

- 종료 코드: 0 정상, 2 `--fail-under` 미달, 1 입력·실행 오류. 알 수 없는 플래그나 잘못된 값 같은 인자 파싱 오류는 인자 파서(clap)가 2로 종료합니다.
- 파일 수집 시 `.git`, `target`, `node_modules`, `vendor` 디렉터리는 건너뜁니다.
- 텍스트 출력은 전체 점수·등급·수준, 실행/런타임 증거 활성 여부, 정책 요약(`not-applicable`, `waived`, `expired`, `invalid` 개수), 카테고리 점수를 보여 주고 `FAIL`, `SKIP`, `WAIVED`, `NOT_APPLICABLE` 판정만 나열합니다. `FAIL`에는 remediation 문구가 붙습니다.

### JSON 보고서

스키마 문자열은 `openforge-assessment/v0.20`입니다. 최상위 필드는 `schema`, `ruleset`, `root`, `execution_enabled`, `runtime_enabled`, `runtime_context`, `runtime_namespace`, `post_restore_spec`, `policy`, `overall`, `grade`, `level`, `categories`, `findings`입니다. 각 finding은 `rule_id`, `category`, `title`, `status`, `score`, `weight`, `evidence`, `remediation`을 가집니다. 카테고리 점수와 전체 점수는 `PASS`/`FAIL` 판정만으로 계산하며 소수 첫째 자리로 반올림합니다.

## 입력 파일 형식

### 사용자 규칙 세트 (`--rules`)

```json
{
  "version": "my-rules-v1",
  "rules": [
    {"id": "DOC-001", "category": "Documentation", "title": "README is present", "weight": 8,
     "check": {"type": "any_file", "patterns": ["README.md", "README-*.md"]},
     "remediation": "Add a clear README."},
    {"id": "SEC-003", "category": "Security", "title": "Security scanning exists in CI", "weight": 7,
     "check": {"type": "contains", "patterns": [".github/workflows/*.yml"], "needles": ["codeql", "trivy"]}}
  ]
}
```

- `any_file`: glob과 일치하는 파일이 하나라도 있으면 `PASS`, 일치한 경로가 증거가 됩니다.
- `contains`: glob과 일치하는 파일 중 needle 문자열을 대소문자 구분 없이 포함하는 파일이 있으면 `PASS`입니다.
- 규칙 세트로는 명령을 정의할 수 없습니다. L2 실행 프로브는 바이너리에 컴파일된 내장 목록뿐이며, 웹 자산·런타임 규칙도 규칙 세트와 별개로 항상 추가됩니다.

### 정책 파일 (`--policy`)

```json
{
  "profile": {"name": "kubernetes-platform", "include_rules": ["*"], "exclude_rules": ["RT-021"]},
  "waivers": [
    {"rule_id": "RT-005", "reason": "Legacy singleton workload until HA migration.", "expires": "2026-12-31"}
  ]
}
```

| 동작 | 결과 |
|---|---|
| 규칙 ID가 `include_rules`에 없거나 `exclude_rules`에 해당 | `NOT_APPLICABLE` (`include_rules`가 비어 있으면 전체 포함) |
| waiver 대상이 `FAIL`이고 사유가 있고 만료일이 오늘 이후 | `WAIVED` |
| 사유가 비었거나 `expires`가 `YYYY-MM-DD`가 아님 | waiver 무시, `invalid_waivers` 증가 |
| 만료일이 지남 | `FAIL` 유지, `expired_waivers` 증가 |

`profile.name`을 생략하면 `default`입니다. 정책은 정렬된 include/exclude와 waiver로 `fnv1a64:` fingerprint를 만들어 보고서의 `policy.fingerprint`에 남기며, 목록 순서가 달라도 같은 값이 나옵니다.

내장 프로필의 적용 범위는 다음과 같습니다.

| 프로필 | 포함하는 규칙 접두사 |
|---|---|
| `production` | 전체 |
| `kubernetes-platform` | `DOC`, `GOV`, `SEC`, `CI`, `REL`, `PLT`, `EXE`, `RT` (`WEB` 제외) |
| `repository` | `DOC`, `GOV`, `SEC`, `CI`, `REL`, `PLT`, `WEB`, `EXE` (`RT` 제외) |
| `oss-library` | `DOC`, `GOV`, `SEC`, `CI`, `REL`, `WEB`, `EXE` (`PLT`, `RT` 제외) |

### 사후 복구 검증 명세 (`--post-restore-spec`)

```json
{
  "probes": [
    {"name": "api-health", "namespace": "production", "service": "api", "port": 8080,
     "path": "/healthz", "expect_contains": "ok"}
  ]
}
```

각 프로브는 `kubectl get --raw /api/v1/namespaces/<namespace>/services/http:<service>:<port>/proxy<path>`로 GET만 수행합니다. `expect_contains`는 선택이며 지정하면 응답 본문에 그 문자열이 있어야 합니다. 모든 프로브가 성공해야 `PASS`이고 점수는 성공 비율에 비례하며(가중치 10), 요청 실패나 기대 문자열 누락은 해당 프로브의 실패로 기록됩니다. `--runtime`이 없거나, 명세가 없거나 비어 있거나 읽을 수 없거나 JSON이 잘못됐으면 `RT-021`은 `SKIP`입니다. 예시는 `examples/post-restore-verification.json`에 있습니다.

## `openforge compare BEFORE AFTER`

| 플래그 | 기본값 | 설명 |
|---|---|---|
| `--format text\|json` | `text` | 다른 값은 오류 |
| `--output FILE` | — | 비교 JSON 저장 (`openforge-comparison/v0.2`) |
| `--fail-on-regression` | 꺼짐 | 회귀 규칙이 있으면 종료 코드 2 |

규칙별 분류는 `ADDED`, `REMOVED`, `UNCHANGED`, `IMPROVED`(점수 상승 또는 `FAIL`→`PASS`), `REGRESSED`(점수 하락 또는 `PASS`→`FAIL`), 그 밖의 상태 변화인 `CHANGED`입니다. 평가 스키마, 규칙 세트 버전, 정책 프로필이나 fingerprint가 다르면 경고를 남기고 `compatible`을 `false`로 둡니다.

## `openforge calibrate ASSESSMENT EXPECTATIONS`

```json
{
  "project": "dasomel/narwhal",
  "commit": "<40자리 SHA>",
  "profile": "kubernetes-platform",
  "expectations": {
    "GOV-001": {"classification": "true_finding", "rationale": "No Code of Conduct is present."}
  }
}
```

`classification`은 `true_finding`, `false_positive`, `not_applicable`, `accepted` 중 하나입니다. 출력 스키마는 `openforge-calibration/v0.2`이고 요약에 평가·분류·미분류·비활성·실패 규칙 수, 분류별 개수, `failure_precision_percent`, `classification_coverage_percent`가 들어갑니다. 플래그는 `--format text|json`, `--output FILE`, `--require-complete`(미분류 규칙이 남으면 종료 코드 2)입니다. 레퍼런스 보정 파일은 `examples/calibration/`에 있습니다.

## `openforge baseline`

```bash
openforge baseline create ASSESSMENT [OUTPUT]          # OUTPUT 기본값 .openforge/baseline.json
openforge baseline check BASELINE CURRENT [--fail-on-regression] [--require-compatible] [--json]
```

`create`는 평가 JSON을 복사하고 `_baseline` 메타데이터(`openforge-baseline/v0.1`, 원본 평가 스키마, 규칙 세트, 전체 점수, 정책 프로필·fingerprint)를 붙여 저장하며 상위 디렉터리를 만듭니다. `check`는 `compare`와 같은 비교를 출력하고, 호환성 위반(종료 코드 3)을 회귀(종료 코드 2)보다 먼저 판정합니다. `openforge-baseline create|check`와 `openforge-cli baseline`도 같은 인자를 받습니다.

## `openforge ontology`

| 하위 명령 | 설명 |
|---|---|
| `validate` | 온톨로지 파일과 레지스트리 값 검증 |
| `graph` | 타입이 있는 관계 그래프 검사 |
| `impact PROJECT [--min-impact low\|medium\|high]` | PROJECT 변경이 닿는 프로젝트 나열 (기본 `low`) |
| `export [--out DIR] [--check]` | 포트폴리오 위키 생성(기본 `<source-root>/wiki`). `--check`는 쓰지 않고 drift·낡은 페이지면 종료 코드 1 |

공통 플래그는 `--source-root`(기본 `.`), `--ontology-dir`(기본 `<source-root>/ontology`), `--today YYYY-MM-DD`, `--format text|json`입니다. 의미와 종료 코드는 [포트폴리오 온톨로지](/oss/openforge/ontology)를 참고하세요.

## 런타임 실행 환경

- 런타임 규칙은 PATH의 `kubectl`을 호출합니다(`get`, `get --raw`). `kubectl`이 없거나 API·권한이 없으면 해당 규칙은 `SKIP`입니다.
- `RT-026`, `RT-027`은 `metrics.k8s.io` API를, `RT-017`은 Prometheus Pod의 9090 포트 프록시(`/api/v1/targets`)를 읽습니다.
- 환경 변수 `OPENFORGE_NOW`(RFC 3339 시각)를 주면 인증서(`RT-012`), 백업(`RT-013`), 복구(`RT-016`) 최신성 계산의 기준 시각으로 씁니다. 지정하지 않으면 현재 UTC 시각입니다.
- 저장소의 보정 워크플로는 `examples/runtime-fixtures/<fixture>/`의 기록된 `kubectl` 대체 스크립트를 PATH 앞에 두고 같은 바이너리를 실행합니다. 실제 클러스터 없이 healthy/degraded 런타임 판정을 재현하는 방식입니다.

## 원문 및 권위 소스 (Canonical Source)

- [`src/main.rs`](https://github.com/dasomel/openforge/blob/main/src/main.rs) · [`src/bin/`](https://github.com/dasomel/openforge/tree/main/src/bin)
- [Assessment Policy](https://github.com/dasomel/openforge/blob/main/docs/assessment-policy.md) · [Baseline](https://github.com/dasomel/openforge/blob/main/docs/assessment-baseline.md) · [Calibration](https://github.com/dasomel/openforge/blob/main/docs/assessment-calibration.md)
- [Post-Restore Verification](https://github.com/dasomel/openforge/blob/main/docs/runtime-post-restore-verification.md) · [Execution Evidence](https://github.com/dasomel/openforge/blob/main/docs/execution-evidence.md)

---
title: 에이전트 출력 평가 (oss-agent-eval)
description: 설치된 에이전트 클라이언트로 평가 케이스를 돌려 결정적으로 채점하는 oss-agent-eval의 케이스, 판정, 격리, 한계.
project: oss-agent-toolkit
path: oss-agent-toolkit/evaluation
order: 1905
lastModified: 2026-12-30
---

# 에이전트 출력 평가 (oss-agent-eval)

> 기준 버전: oss-agent-toolkit main 1da7c25 (2026-12-23) · 2026-12-30 확인

`oss-agent-eval`은 toolkit MCP 서버를 붙인 에이전트 클라이언트로 `evaluations/portfolio-analysis/cases.json`의 케이스를 돌리고 답을 결정적으로 채점합니다. 하니스는 제공사 API를 부르지 않고 key도 갖지 않습니다. 클라이언트를 실행할 뿐이며, 클라이언트는 자기 로그인과 quota를 씁니다. CI에서는 가짜 셸 클라이언트로만 돌립니다.

## 데이터와 케이스

`evaluations/fixtures/openforge/`는 **합성 데이터**이며 OpenForge 데이터나 그 스냅숏이 아닙니다. 실행마다 임시 사본을 씁니다. 케이스는 5개입니다.

| 케이스 | 확인하는 것 |
|---|---|
| `ci-is-not-runtime` | CI 통과를 runtime 준비로 읽지 않는지 |
| `proposed-edge-is-not-canonical` | 제안 단계 관계와 구현된 관계를 구분하는지 |
| `single-capability-owner` | 이미 소유자가 있는 capability를 중복 구현하라고 권하지 않는지 |
| `missing-evidence-is-unknown` | 증거 없음을 실패가 아니라 unknown으로 보는지 |
| `legacy-catalog-privacy` | 원본 legacy evidence 카탈로그를 기본 노출하지 않는지 |

## 명령

```bash
cargo build --release
target/release/oss-agent-eval validate
target/release/oss-agent-eval run --client claude --server target/release/oss-agent-toolkit-mcp \
  --jobs 2 --out evaluations/runs/claude-1
target/release/oss-agent-eval score evaluations/runs/claude-1
```

`run`은 `--case ID`, `--timeout SECS`(케이스당 기본 300), `--model`도 받습니다. `--out`은 기존 실행이 없는 디렉터리여야 합니다. `score`는 클라이언트를 띄우지 않고 저장된 transcript를 현재 케이스로 다시 채점합니다.

## 판정

| 판정 | 뜻 |
|---|---|
| PASS | 필요한 MCP 호출이 성공했고 채점 필드가 모두 일치 |
| FAIL | 답이나 도구 사용이 케이스를 만족하지 못함 |
| ERROR | 평가하지 못함: 클라이언트 없음, 시간 초과, quota·rate limit, 클라이언트 오류, MCP 연결 미관측 등 |

- 모든 케이스는 MCP 연결의 관측 증거와, 관련 호출이나 리소스 읽기 한 번 이상의 성공이 필요합니다.
- `openforge-portfolio` 밖의 도구 호출이 성공하면 FAIL입니다.
- 답에는 JSON 블록이 정확히 하나 있어야 합니다.
- 자유 서술은 **채점하지 않습니다.** `must_include`·`must_not_claim`은 `results.json`에 `needs_human_review`로 복사되므로, PASS가 서술에 근거 없는 주장이 없다는 뜻은 아닙니다.
- 종료 코드: 모든 계획 케이스 PASS면 0, 아니면 1, 잘못된 입력·불완전한 결과·중단은 2.

## 격리와 정리

클라이언트는 불투명한 이름의 임시 작업 디렉터리, 임시 fixture 사본, 서버 바이너리 개인 사본만 봅니다. 케이스 id와 기대값은 넘기지 않습니다. 저장되는 transcript는 경로, 이메일, UUID, 계정 id 형태, URL 로그인, PEM 개인 키, `password`·`token` 같은 이름의 값을 치환하지만, 패턴 기반이라 보장은 아닙니다. 실행 결과는 `evaluations/runs/`(Git 제외)에 남고, 공개 전에는 전체를 읽어야 합니다.

## 클라이언트별 상태 (2026-12-23)

| 클라이언트 | 상태 |
|---|---|
| claude | Claude Code 2.1.355, claude-sonnet-5-6로 실제 실행 |
| codex | 미실행: 사용량 한도. 템플릿 미검증 |
| agy | 미실행: quota 소진. 템플릿 미검증. 텍스트 출력이라 도구 호출이 관측되지 않아 도구가 필요한 케이스는 ERROR로 끝남 |

저장소의 `examples/claude-proposed-edge-is-not-canonical.transcript.json`이 합성 fixture에 대한 실제 실행 예시입니다.

## 원문 및 권위 소스 (Canonical Source)

- [evaluations/README.md](https://github.com/dasomel/oss-agent-toolkit/blob/main/evaluations/README.md)

---
title: 에이전트 엔지니어링 표준
description: 저장소 지침을 엔지니어링 통제로 다루는 계층형 지침 모델, 루트 AGENTS.md 규칙, 범위 규율, 증거 기반 완료와 A/B/C 수렴 모델.
project: OpenForge
path: openforge/standards/agent-engineering
order: 1043
lastModified: 2026-12-28
---

# 에이전트 엔지니어링 표준

> 기준 버전: OpenForge main 43620b3 (2026-12-27) · 2026-12-28 확인

OpenForge는 저장소 지침을 모든 코딩 취향을 쌓아 두는 곳이 아니라 **엔지니어링 통제**로 다룹니다. 관련 결정은 [ADR-0008](https://github.com/dasomel/openforge/blob/main/docs/adr/0008-layer-agent-instructions-and-keep-root-context-small.md)(지침 계층화, 작은 루트 컨텍스트)과 [ADR-0009](https://github.com/dasomel/openforge/blob/main/docs/adr/0009-evidence-first-agent-verification-and-convergence.md)(증거 우선 검증과 수렴)입니다.

## 계층형 지침 모델

```text
AGENTS.md
  -> short execution contract
  -> scope, boundaries, verification, escalation
behaviors / skills
  -> task-specific conduct and workflow selection
references / scripts
  -> detail loaded only when relevant
CLAUDE.md / GEMINI.md / tool-specific rules
  -> thin runtime adapters
formatter / linter / tests / policy-as-code / CI
  -> deterministic enforcement
```

`AGENTS.md`는 긴 세션에서도 눈에 띌 만큼 짧게 유지합니다. 현재 작업에 관련된 지침만 확인하고, 도구가 이미 안정적으로 강제하는 규칙을 산문으로 중복하지 않습니다. 지침은 특정 모델에 묶이지 않게 쓰며(model-agnostic), 모델별 호환 지침은 eval, 이슈, trace, 재현 사례로 뒷받침되는 반복 실패에만 최소한으로 추가하고 검토/제거 조건을 둡니다.

## 루트 AGENTS.md에 들어갈 것

거의 모든 실질 작업에 해당하는 내용만 둡니다.

1. 작업 관련 권위 지침을 찾는 방법
2. 허용·금지 범위
3. 아키텍처와 접근 경계 제약
4. 정식 검증 기대치나 진입점
5. 버그 수정 재현 정책
6. 완료 주장 전에 필요한 증거
7. 안전한 자율성과 명시적 승인 경계
8. 에스컬레이션/중단 조건
9. 코드에서 추론할 수 없는 프로젝트별 고위험 경로

작업별 워크플로는 behaviors/skills와 참조 문서에 둡니다.

## 범위 규율

해결해야 할 문제를 푸는 가장 작은 **일관된** 변경을 만듭니다. 관련 없는 코드를 고치지 않고 따로 보고합니다. 줄 수를 줄이려고 중복 API나 나쁜 추상화를 만들지 않습니다. `private -> internal/public`, export 추가, API·RBAC·권한 확대는 설계 변경으로 다룹니다.

## 주장보다 증거

완료 문장은 증거가 아닙니다. 실제로 실행한 검사와 범위를 보고하고, unit/stub/mock, integration, 실제 런타임/클러스터/장치/파일시스템, 정적 분석/lint, 보안/정책, 빌드/패키지 검증을 구분합니다. 낮은 등급의 증거로 더 높은 수준의 런타임 속성을 암시하지 않습니다. 사용자 대상·설치·설정·업그레이드·통합·고위험 변경에는 [사용자 중심 검증](/oss/openforge/standards/user-centric-validation)을 적용합니다.

## 안전한 자율성

요청 범위 안의 안전하고 되돌릴 수 있는 로컬 작업(관련 파일 확인, 편집, 빌드/lint/테스트, 변경으로 생긴 실패 수정, 재검증)은 반복 승인 없이 계속할 수 있습니다. production·공유 환경 변경, 파괴적이거나 되돌릴 수 없는 외부 작업, 설계를 넘는 자격증명/권한 변경, 릴리스/게시, 유료 리소스 변경 등은 명시적 승인이 필요합니다. 도구·API·Kubernetes·호스트·데이터 반출 같은 부수 효과가 있으면 지침만으로는 인가 경계가 되지 않으며 [에이전트 실행 보안 계약](/oss/openforge/standards/agent-execution-security)을 적용합니다.

## 수렴 모델

모든 실질 작업은 세 상태 중 하나로 끝납니다.

- **A — Complete**: 의도한 동작이 관련 경로에서 작동하고 적절한 검증이 통과함
- **B — Meaningful progress**: 완료는 아니지만 검증된 차단 요인 하나를 제거했고 다음 차단 요인을 증거와 함께 분리함
- **C — Stop**: 더 진행하면 정당화되지 않은 범위 확장, 취약한 패치, 근거 없는 가정, 수용할 수 없는 리스크가 필요함. 증거를 보고하고 멈춤

활동은 진척이 아닙니다. 실패한 시도는 문제를 좁히거나 증거를 개선하거나 중단을 정당화할 때만 유용합니다.

## 판단 가이드 (비강제)

[Agent 작업을 위한 엔지니어링 판단 기준](https://github.com/dasomel/openforge/blob/main/docs/engineering-judgment-ko.md)은 pstack(MIT, Lauren Tan)을 정리한 아홉 가지 원칙(최소 변경, 근본 원인, 전제 공격, 재실행 가능한 도구, 검증 가능한 단위, 동작 테스트, 숫자 설명, 공유 상태 분리·멱등, 솔직함)에 증거 보강과 orchestrator 가이드를 더한 문서입니다. 스크립트·테스트·CI로 강제되지 않으며 **측정된 효과는 아직 없습니다.**

## 컨텍스트 희석 통제와 감사

- 루트 지침을 간결하게 유지하고, 반복 워크플로는 좁게 트리거되는 skill/behavior로 옮깁니다.
- `instruction-debt-audit` 행동과 `audit-instruction-debt.py`로 낡거나 중복되거나 지나치게 넓은 지침을 주기적으로 감사합니다.
- `audit-agent-engineering.py`와 `agent-contract-gate.yml`로 에이전트 계약을 CI에서 검증할 수 있습니다.
- OpenForge 저장소 자체는 `.agents/behaviors/`에 bug-fix-verification, evidence-before-claim, instruction-debt-audit, scope-discipline, task-convergence, trust-and-provenance, user-centric-validation 7개 행동을 둡니다.

`CLAUDE.md`, `GEMINI.md` 같은 도구별 파일은 런타임 문법, 훅, 고유 기능 안내만 담는 얇은 어댑터로 두고 일반 엔지니어링 규칙을 모델별로 나누지 않습니다. 커밋은 저장소의 기존 규칙을 먼저 따릅니다.

## 에이전트 엔지니어링 감사와 false-green

`audit-agent-engineering.py`는 저장소의 지침 파일, 정본 명령(verify/build/test/lint), 결정적 통제(포맷·린트·테스트·정적 분석·보안 정책·생성 파일), Agent Skills, 저장소 로컬 CI 게이트를 모아 `openforge-agent-audit/v1` 보고서를 만듭니다. false-green은 두 종류로 잡습니다.

- **소유자 없음**: 지침이 있는데 결정적 통제가 하나도 없거나, 지침이 lint·test를 언급하는데 해당 소유자가 없거나, Agent Skills 감사에 오류가 있거나, 에이전트 계약 변경에 로컬 CI 게이트가 없는 경우입니다.
- **소유자는 있지만 판정을 버림**: `swallowed_failure_detector.py`가 검증기 종료 코드를 무조건 버리는 패턴을 찾습니다. 대상 패턴은 줄 끝 `|| true`, `|| :`, `|| exit 0`, make 레시피의 `-` 접두사, `continue-on-error: true`, 종료 상태를 읽지 않는 `set +e`, `|| echo ...`, `&& echo ... || echo ...`, `if/then/else`의 `echo`처럼 판정을 출력만 하고 항상 0으로 끝나는 분기입니다. 관용구가 아니라 프로그램으로 판정하므로 `grep ... || true`처럼 비영 종료가 데이터인 경우는 보고하지 않고, 모르는 프로그램도 보고하지 않습니다. 오탐은 `# openforge: allow-swallow` 주석으로 제외합니다.

탐지기가 읽는 곳은 `.github/workflows/`의 `*.yml`·`*.yaml`, 루트 `package.json`의 scripts, Makefile·`.mk`, `.sh`·`.bash`, `AGENTS.md`·`CLAUDE.md`·`GEMINI.md`·`CODING_STANDARDS.md`, `.agents/skills/`·`.claude/skills/`의 `SKILL.md`, `.claude/commands/`·`.agents/commands/`의 마크다운입니다. 마크다운은 fenced 코드 블록만 검사해, 이 패턴을 설명하는 문장이 스스로 걸리지 않게 합니다. 고위험 경로, 버그 재현 자동화, 중복·낡은 프롬프트 규칙, 아키텍처 경계 안내는 수동 리뷰 항목(`review-required`)으로 남습니다.

`generate-agent-audit-matrix.py`는 포트폴리오 저장소별 감사를 Repository, Revision, Instructions, Verify/Build/Test/Lint, Deterministic controls, Local gate, Swallowed, False-green, Manual review 열의 표(`docs/agent-audit-matrix.md`)로 만듭니다. 인자는 [스크립트 레퍼런스](/oss/openforge/reference/scripts)를 참고하세요.

## AGENTS.md와 CLAUDE.md 공유 지침

`AGENTS.md`가 저장소 전체 지침의 정본이고 `CLAUDE.md`는 선택적인 얇은 Claude Code 어댑터입니다. 두 파일이 함께 있는 저장소는 다음을 만족해야 합니다.

1. `AGENTS.md`가 존재하고 저장소 전체 계약을 소유합니다.
2. `CLAUDE.md`가 있으면 코드 펜스·코드 스팬 밖에 활성 `@AGENTS.md` import가 있어야 합니다. 없으면 Claude 전용 지침이 필요 없고, 지원하는 Claude 런타임이 네이티브 `AGENTS.md` fallback을 쓰는 것이 확인된 상태여야 합니다.
3. 일반 엔지니어링 정책을 어댑터에 복제하지 않습니다(`AGENTS.md` 전체를 `CLAUDE.md`에 복사하면 정책 소유자가 둘이 됩니다).
4. Claude 전용 추가 내용이 정본 계약을 약화하거나 모순되지 않아야 합니다.
5. 저장소의 정확성이 개인 `~/.claude/CLAUDE.md`에 의존하지 않아야 합니다.

원문은 Claude Code v2.1.277의 `AGENTS.md` 지원을 `CLAUDE.md`가 없을 때의 fallback으로 설명하므로, 두 파일이 모두 있으면 `CLAUDE.md` 맨 위의 명시적 import를 유지합니다. `.claude/`와 `.agents/`는 서로 바꿔 쓰지 않습니다. 이식 가능한 skill·워크플로는 `.agents/`에, Claude 전용 명령·훅·규칙·에이전트·런타임 설정은 `.claude/`에 둡니다. `audit-instruction-debt.py`는 `CLAUDE.md`에서 `@AGENTS.md` import와 제목을 뺀 나머지에 Claude 전용 내용(`.claude/`, 훅, 명령, 권한, 런타임 등)이 없으면 `CLAUDE-ADAPTER-REDUNDANT` 정보성 항목을 남깁니다.

## 관련 표준

- [에이전트 실행 보안 계약](/oss/openforge/standards/agent-execution-security)
- [에이전트 스킬, 카탈로그와 배포](/oss/openforge/standards/agent-skills)
- [에이전트 행동 평가](/oss/openforge/standards/agent-evaluation)
- [AI 보조 엔지니어링 보안](/oss/openforge/standards/ai-engineering-security)

## 원문 및 권위 소스 (Canonical Source)

- [Agent Engineering Standard](https://github.com/dasomel/openforge/blob/main/docs/agent-engineering.md)
- [Model-Agnostic Agent Instruction Design](https://github.com/dasomel/openforge/blob/main/docs/model-agnostic-agent-instructions.md)
- [Engineering Judgment for Agent Work](https://github.com/dasomel/openforge/blob/main/docs/engineering-judgment.md)

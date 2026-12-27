---
title: 워크플로·자동화 레퍼런스
description: OpenForge 저장소의 GitHub Actions 워크플로, 하위 저장소가 호출하는 재사용 워크플로와 composite action, 보정 워크플로, 예약 작업, 이슈 처리 자동화 초안.
project: OpenForge
path: openforge/reference/workflows
order: 1059
lastModified: 2026-12-28
---

# 워크플로·자동화 레퍼런스

> 기준 버전: OpenForge main b5141b2 (2026-12-27) · 2026-12-28 확인

이 페이지는 `.github/workflows/`와 `.github/actions/`에 있는 자동화를 정리합니다. 하위 저장소가 복사해서 쓰는 워크플로 템플릿(`templates/workflows/`, `templates/github/`)은 [템플릿 카탈로그](/oss/openforge/templates)에 있습니다. 이 저장소의 워크플로는 외부 action을 commit SHA로 고정합니다. 대부분 최상위 권한이 `contents: read`이고, 릴리스·감사 갱신처럼 쓰기가 필요한 워크플로만 해당 권한을 선언합니다.

## 재사용 워크플로와 action (하위 저장소용)

### `agent-contract-gate.yml` (`workflow_call`)

에이전트 지침·스킬 계약을 바꾸는 PR과 `main` push(템플릿 트리거 기준)에서 `audit-agent-skills.py`를 실행합니다. 하위 저장소는 `templates/github/agent-contract-gate.yml`을 복사해 `dasomel/openforge/.github/workflows/agent-contract-gate.yml`을 호출합니다.

| 입력 | 기본값 | 설명 |
|---|---|---|
| `python-version` | `3.11` | 의존성 없는 감사 스크립트를 실행할 Python |
| `openforge-ref` | `main` | 감사 스크립트를 가져올 OpenForge ref |
| `strict` | `true` | 권고 수준 계약 위반도 실패로 승격. `false`면 중앙 감사의 보고 전용 심각도를 재현 |
| `paths-filter` | `AGENTS.md`, `CLAUDE.md`, `.agents/skills/`, `.claude/skills/`, `.agents/skill-evals/`, `skills/*/SKILL.md`, `Makefile`, `package.json` | 변경 경로마다 `grep -E`로 맞춰 감사 실행 여부를 정하는 정규식 |

### `publish-project-status.yml` (`workflow_call`)

하위 저장소가 검증된 상태를 OpenForge에 리뷰 가능한 PR로 게시합니다. 호출자 저장소가 `repository` 입력과 다르면 실패하고, payload를 만들어 검증·반영·재생성한 뒤 상태 브랜치를 push하고 PR을 엽니다. 프로젝트별로 열린 자동화 PR이 있으면 새로 만들지 않고 fast-forward commit과 새 본문으로 갱신합니다(`scripts/publish-automation-pr.py`). 열린 PR이 없거나 브랜치에 bot이 만들지 않은 commit이 있으면 새 PR을 열고, 더 오래된 실행은 게시하지 않으며, force-push·PR 자동 종료·브랜치 삭제는 하지 않습니다. `development_status` 변경은 위키 페이지와 `index.md`를 바꾸므로 Rust를 설치해 `wiki/`도 다시 생성해 커밋에 포함합니다.

| 입력 | 필수 | 설명 |
|---|---|---|
| `project` | 예 | OpenForge 프로젝트 ID |
| `repository` | 예 | 호출자 저장소(`owner/name`) |
| `development_status` | 예 | 생명주기 상태 |
| `milestone`, `progress_percent` | 아니오 | 마일스톤·기능 식별자, 진행률(0–100) |
| `capabilities_json`, `relationships_json` | 아니오 | 검증된 기능 JSON 객체(기본 `{}`), 제안 관계 변경 JSON 배열(기본 `[]`) |
| `revision`, `evidence_workflow_url` | 아니오 | 검증한 revision(기본 호출 워크플로 SHA), 검증 실행 URL |
| `security_evidence`, `runtime_evidence` | 아니오 | 이 revision에서 새로 검증한 경우만 `pass`/`fail`/`partial`/`not-run`/`not-applicable` |

시크릿 `OPENFORGE_STATUS_TOKEN`(OpenForge에 브랜치를 push하고 PR을 열 수 있는 좁은 범위 토큰)이 필요합니다. 이 토큰은 third-party 빌드 코드와 분리됩니다. 토큰이 없는 `resolve` job이 먼저 OpenForge commit과 아티팩트 이름을 정합니다. `cargo`를 실행하는 `build` job에는 토큰도 Actions 캐시 접근 권한도 없고(`cache-mode: none`) patch와 상태 보고서만 1일 보관 아티팩트로 넘기며, `publish` job은 checkout 전에 아티팩트를 내려받고 게시 대상 경로(portfolio JSON 2개, 생성 `docs/portfolio-*.md` 3개, `wiki/` 페이지)의 patch만 받아 워크플로 자체 commit(`job.workflow_sha`)의 게시 스크립트를 실행하고 마지막 step에만 토큰을 전달합니다. PR 본문은 멘션·이슈 참조를 무력화하고 60000바이트를 넘으면 실패합니다. 아티팩트 내용은 권한 없는 코드가 만든 것이므로 병합 전에 PR을 검토해야 하며, 이전 SHA를 고정한 호출자는 고정 값을 올릴 때까지 노출 상태와 기존 동작(실행마다 새 PR)이 유지됩니다.

### `.github/actions/agent-eval` (composite action)

`OpenForge Agent Eval Gate`는 `templates/scripts/agent-eval-gate.py`를 action 경로 기준으로 실행합니다. 입력은 `trace`(필수, `openforge-agent-trace/v1`), `baseline`(필수, 신뢰 `openforge-agent-eval/v1`), `current-out`(기본 `.agents/evals/current-eval.json`), `comparison-out`(기본 `.agents/evals/comparison.json`)입니다. 저장소 문서는 이 action을 불변 commit SHA로 참조하고, 로컬 게이트와 결과가 같음을 확인한 뒤에 하위 저장소의 로컬 평가기를 걷어 내도록 안내합니다.

## 이 저장소의 CI

| 워크플로 | 트리거 | 내용 |
|---|---|---|
| `ci.yml` | push, PR | 필수 파일과 한국어 파일명 규칙, ADR 검증, 공급망 계약과 action SHA 고정, Rust fmt·clippy·온톨로지 validate/graph·위키 `export --check`·테스트·릴리스 빌드·`Cargo.lock` 14일 cooling, 감사 엔진 단위 테스트와 fixture 스모크, 에이전트 계약, 포트폴리오 레지스트리·생성물 최신성·증거 경과(경고만)·상태 예시·유지보수·감사 매트릭스·레거시 증거·보안 준비도·외부 기여·스킬 카탈로그(오프라인, 그리고 `main` push와 카탈로그·규칙을 바꾸는 PR에서는 원격 digest·증거) 검증, 버전 매트릭스와 위키 narrative 신선도 검사(둘 다 경고 전용, 전체 git 이력 체크아웃) |
| `markdown.yml` | push, PR | Markdown 파일명 규칙, 루트 사용자 문서의 언어 쌍 |
| `rust.yml` | Rust 관련 경로의 PR, main push | `cargo fmt --check`, clippy `-D warnings`, 테스트(`--locked`), 저장소 자체에 대한 정적·L2 자기 평가(`--fail-under 1`), 네 대상 네이티브 빌드 |
| `release-rust.yml` | `v*` 태그 push | 네 대상의 `openforge` 바이너리 tarball과 `.sha256`을 GitHub 릴리스에 게시 |
| `research-evidence.yml` | `research/`, 연구 스크립트 변경 | 연구 증거 검증 |
| `agent-005-pilot-portfolio.yml` | 관련 스크립트·`templates/agent-eval/` 변경 PR, 수동 | Narwhal, KubeMetal, nfs-quota-agent를 체크아웃해 AGENT-005를 감사하고, KubeMetal trace로 재사용 게이트를 실행 |

## 평가 규칙 보정

| 워크플로 | 내용 |
|---|---|
| `calibration.yml` | 고정 commit의 Narwhal·NFS Quota Agent를 `kubernetes-platform` 프로필로 평가해 검토된 기대값과 보정, NFS Quota Agent로 L2 실행 보정, 기록된 core·security·resilience 런타임 fixture 재생 |
| `runtime-*-calibration.yml` | autoscaling, extended(observability·GitOps·restore), scheduling, stability, storage-recovery(CSI·post-restore) 런타임 규칙별 healthy/degraded fixture 보정 |

런타임 보정 job은 `examples/runtime-fixtures/<fixture>/kubectl` 스크립트를 PATH 앞에 두어 실제 클러스터 없이 기록된 응답으로 `openforge assess --runtime`을 실행하고, `openforge calibrate`로 `examples/calibration/runtime-*.json`과 대조한 뒤 보고서를 아티팩트로 올립니다. 경로 필터에 맞는 PR과 수동 실행에서 돕니다.

## 예약 작업

| 워크플로 | 일정 (UTC) | 내용 |
|---|---|---|
| `portfolio-freshness.yml` | 매주 월요일 03:23 | `generate-portfolio.py --check-freshness`. 낡은 증거는 실패, 곧 만료되는 증거만 있으면 주석만 남김 |
| `research-evidence-backfill.yml` | 매주 월요일 00:17 | Actions 이력에서 연구 증거를 보강하고 검증한 뒤, 고정 봇 브랜치 `bot/research-evidence-backfill`로 PR 전달. 기본 브랜치에서만 실행 |
| `refresh-agent-audit.yml` | 매월 1일 03:23, 감사 스크립트 변경 push, 수동 | 우선순위 저장소를 clone해 revision에 묶인 감사 매트릭스를 재생성하고, 상태가 바뀌면 리뷰용 PR을 엶(열린 refresh PR이 있으면 갱신) |
| `version-matrix-freshness.yml` | 매주 월요일 03:41, 수동 | `check-version-matrix.py` strict 실행. EOL이 지난 고정 버전이나 잘못된 매트릭스는 실패, 경고만 있으면 통과. 읽기 권한만 사용 |

## 수동 실행 자동화

### 온톨로지 연구 (`ontology-research.yml`)

`workflow_dispatch` 전용입니다. 입력 `max_repos`(1, 5, 8, 13 중 선택, 기본 1)만큼 포트폴리오 저장소를 읽기 전용으로 분석하는 `scripts/ontology/research.py`를 실행하고 결과를 14일 보존 아티팩트로 올립니다. `ANTHROPIC_API_KEY` 시크릿이 필요하고 실행마다 비용이 청구되며, 결과는 승인된 온톨로지 변경이 아니라 사람이 검증할 제안입니다.

입력 `propose_wiki`(기본 `false`)를 켜면 분석한 프로젝트의 [위키](/oss/openforge/ontology) narrative 초안도 만듭니다. API 키를 받지 않는 별도 `propose-wiki` job(`contents`·`pull-requests` write)이 초안을 적용하고, `wiki/projects/*.md`만 바뀌었는지와 `ontology export --check`를 확인한 뒤 draft PR을 엽니다. `OPENFORGE_STATUS_TOKEN`이 없으면 `github.token`을 쓰며 이때는 CI가 자동으로 시작되지 않습니다.

### Claude issue worker (`claude-issue-worker.yml`, Class D 초안)

`workflow_dispatch` 전용이고 기본 권한은 비어 있습니다. 입력 `auth_only`(기본 `true`)이면 GitHub OIDC와 Claude WIF 토큰 교환, 읽기 전용 Models API 확인(`scripts/verify-claude-wif.py`)만 하고 모델 생성이나 이슈 쓰기를 하지 않습니다. `false`면 `ai-ready` 라벨이 붙은 열린 이슈 중 가장 오래된 하나를 고르고(그 이슈에 이미 `claude/issue-<번호>` PR이 있으면 다음 이슈로 넘어가지 않고 이번 실행은 작업하지 않음), 25분 timeout과 `--max-turns 20`, `--max-budget-usd 2`로 좁은 수정·테스트·draft PR 하나를 만들게 합니다. 워크플로·자격증명·인증/RBAC 경계 변경은 금지되고, 병합은 사람에게 남습니다. 변수 `ANTHROPIC_FEDERATION_RULE_ID`, `ANTHROPIC_ORGANIZATION_ID`, `ANTHROPIC_SERVICE_ACCOUNT_ID`, `ANTHROPIC_WORKSPACE_ID`가 필요합니다(`auth` 검사는 네 개 중 하나라도 없으면 실패).

### ORCA issue loop (`scripts/orca-loop/`, Class C 초안)

Orca 앱의 `orca` CLI로 `portfolio/projects.json` 저장소들의 열린 이슈를 찾고, 우선순위를 매기고, 로컬 worktree에서 코딩 에이전트를 실행하고, 테스트로 검증하는 표준 라이브러리 전용 Python 도구입니다. 아무것도 병합·종료·배포하지 않습니다.

| 명령 | 동작 |
|---|---|
| `discover` | 저장소별 열린 이슈 수 |
| `plan [--limit N]` | 순위 큐와 건너뛴 이유 (부수 효과 없음, 기본 20) |
| `models [--severity ...]` | 모델 후보, quota, 현재 선택 (기본 `medium`) |
| `tick [--dry-run] [--precheck]` | 상태 기계 한 단계 |
| `run [--max-ticks N] [--interval S]` | tick 반복 (기본 60초 간격) |
| `status`, `reset-model NAME`, `unblock OWNER/REPO#N` | 상태 요약, cooldown 해제, 막힌 이슈 해제 |
| `install-automation [--workspace ...] [--cron ...]`, `uninstall-automation` | Orca 자동화로 `tick`을 주기 실행 (기본 `*/15 * * * *`) |

- 공통 옵션은 `--config`(JSON, 예시 `config.example.json`)와 `--state-dir`(기본 `${XDG_STATE_HOME:-~/.local/state}/openforge/orca-loop`)이며, 상태는 `state.json`과 append-only `history.jsonl`에 남습니다.
- 신뢰 게이트: 이슈 본문은 에이전트 입력이 되므로 `trusted_authors`(기본은 `gh`로 확인한 로그인)가 작성했거나 `trust_labels`(기본 `ai-ready`) 라벨이 있는 이슈만 처리합니다.
- 주요 설정 기본값: `max_attempts` 3, `max_transient` 10, `agent_timeout_s` 5400, `test_timeout_s` 1800, `publish` `local`(`draft-pr`은 선택), 에이전트 선호 순서 `codex`, `antigravity`, `copilot`, `claude`. 모델 ID는 코드에 두지 않고 `orca agent models`에서 가져옵니다.
- 작업자는 `.orca-loop/result.json`(선택지, 선택한 접근과 근거, 테스트)을 써야 하고, 루프가 새 커밋과 깨끗한 작업 트리를 확인한 뒤 저장소 테스트 명령을 직접 다시 실행합니다.

## 원문 및 권위 소스 (Canonical Source)

- [`.github/workflows/`](https://github.com/dasomel/openforge/tree/main/.github/workflows) · [`.github/actions/agent-eval/`](https://github.com/dasomel/openforge/tree/main/.github/actions/agent-eval)
- [Agent Evaluation Operations](https://github.com/dasomel/openforge/blob/main/docs/agent-evaluation-operations.md) · [Ontology Research](https://github.com/dasomel/openforge/blob/main/docs/ontology-research.md)
- [Claude Issue Worker](https://github.com/dasomel/openforge/blob/main/docs/claude-issue-worker.md) · [ORCA Issue Loop](https://github.com/dasomel/openforge/blob/main/docs/orca-issue-loop.md)

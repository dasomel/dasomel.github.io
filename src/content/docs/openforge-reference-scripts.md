---
title: 스크립트 레퍼런스
description: templates/scripts와 scripts/ 아래 감사·검증·증거 스크립트의 용도와 인자 — 포트폴리오, 에이전트 계약, trace 평가, 공급망, 연구 증거.
project: OpenForge
path: openforge/reference/scripts
order: 1058
lastModified: 2026-12-28
---

# 스크립트 레퍼런스

> 기준 버전: OpenForge main 43620b3 (2026-12-27) · 2026-12-28 확인

OpenForge의 실행 도구는 Rust CLI 외에 `templates/scripts/`(하위 저장소가 복사하거나 원격으로 불러 쓰는 재사용 스크립트)와 `scripts/`(이 저장소 전용)로 나뉩니다. Python 스크립트는 `python3 <경로> --help`로 같은 인자 목록을 볼 수 있습니다. 각 표준의 의미와 판정 규칙은 링크한 표준 페이지에 있습니다.

## 포트폴리오 레지스트리와 감사

| 스크립트 | 용도와 인자 |
|---|---|
| `audit-portfolio.py` | 저장소들을 레퍼런스 메트릭, 에이전트 엔지니어링, 디자인 시스템, ADR, 보안, 공급망, CI 기준으로 감사. `--config`(YAML/JSON 포트폴리오 설정), `--workspace-root`, `--repo`(이름이나 경로 하나), `--baseline`(이전 JSON 보고서와 비교), `--issue-mode area\|single`(기본 `area`), `--history-dir`, `--json-out`(기본 `docs/portfolio-audit-report.json`), `--scorecard-en`/`--scorecard-ko`(기본 `docs/portfolio-scorecard*.md`), `--issues-dir`(기본 `docs/gap-issues`), `--summary-only`(파일을 쓰지 않음) |
| `audit-agent-behaviors.py` | 폐기 예정 호환 진입점. 그대로 `audit-portfolio.py`를 실행합니다(AGENT-004는 이제 그쪽에 등록됨). |
| `agent_behavior_metric.py`, `agent_operational_metric.py` | CLI가 아니라 `audit-portfolio.py`가 쓰는 AGENT-004(행동 명세)·AGENT-005(운영 평가 프로필) 메트릭 등록 모듈 |
| `generate-portfolio.py` | `portfolio/*.json`에서 대시보드·아키텍처·영향 뷰를 생성하고 검증. `--check`(생성물이 낡으면 실패), `--validate-only`, `--validate-status FILE`(상태 게시 payload 하나 검증), `--check-freshness`(상태·보안 증거 경과일 검사: 낡음 1, 곧 만료만 있으면 3), `--today YYYY-MM-DD`, `--warn-only`(경고만 출력하고 0) |
| `apply-portfolio-status.py` | 검증된 `openforge-project-status/v1` payload 하나를 레지스트리에 반영. `--allow-non-passing-ci`(기본적으로 `evidence.ci`가 pass가 아니면 거부), `--report PATH`(revision 변화, 증거·기능 하향, 변하지 않은 주장 표시를 Markdown으로 기록) |
| `validate-portfolio-maintenance.py` | 유지보수·생명주기 거버넌스 메타데이터 검증(인자 없음) |
| `validate-external-contributions.py` | 외부 기여 레지스트리 검증. `path`(기본 `portfolio/external-contributions.json`), `--now`(observed_at 상한, UTC), `--validate`(기본 동작) |
| `validate-security-readiness.py` | 보안 준비도 레코드 검증. `paths`(기본 `portfolio/security-readiness/*.json`), `--today`(만료 기준), `--now`, `--validate`(기본 동작) |
| `import-scorecard.py` | OpenSSF Scorecard v5 JSON을 보안 준비도 레코드에 반영. `--record`, `--scorecard`, `--write`(없으면 결과만 출력) |
| `validate-skill-catalog.py` | 스킬 카탈로그 검증. `path`(기본 `portfolio/skill-catalog.json`), `--verify-remote`(`gh`로 고정 commit을 다시 받아 digest와 `verified`/`stable` 항목의 증거 내용 확인, 네트워크 필요), `--compute`(한 스킬의 `skill_md_sha256`/`tree_sha256` 계산, 카탈로그는 손으로 편집) |
| `inventory-legacy-evidence.py` | 저장소 안의 기존 증거 참조를 찾아 레거시 증거 카탈로그와 대조. `--repo`, `--repository`, `--catalog`(별칭 `--config`), `--refresh`(해당 저장소 항목 교체), `--validate` |
| `check-version-matrix.py` | `portfolio/version-matrix.json`을 오프라인 검증하고 만기 업그레이드를 표시. `--matrix`, `--projects`, `--now YYYY-MM-DD`, `--warn-only`. 종료 코드 0 정상, 1 잘못된 매트릭스나 EOL이 지난 고정 버전, 3 경고만 |

관련 페이지: [포트폴리오 감사 메트릭 카탈로그](/oss/openforge/reference/audit-metrics), [포트폴리오 컨트롤 플레인](/oss/openforge/portfolio), [레퍼런스 구현 메트릭](/oss/openforge/reference/metrics), [보안 준비도 증거](/oss/openforge/standards/security-readiness-evidence), [에이전트 스킬](/oss/openforge/standards/agent-skills)

## 에이전트 계약과 지침 감사

| 스크립트 | 용도와 인자 |
|---|---|
| `audit-agent-engineering.py` | 저장소 지침을 실행 가능한 통제와 대조(`openforge-agent-audit/v1`). `--repo`(로컬 경로), `--repository owner/name`, `--out` |
| `audit-agent-skills.py` | 에이전트 지침과 Agent Skills 위생 감사. `path`(기본 `.`), `--json`, `--strict`(권고 수준 계약 위반도 0이 아닌 종료 코드로 승격) |
| `audit-instruction-debt.py` | 모델 중립 지침 부채 감사. `path`, `--json` |
| `swallowed_failure_detector.py` | 실패가 무조건 버려지는 검증기 탐지(`\|\| true`, `\|\| :`, `\|\| exit 0`, make의 `-` 접두사, `continue-on-error: true`, 종료 상태를 읽지 않는 `set +e`). `path`, `--json` |
| `generate-agent-audit-matrix.py` | revision에 묶인 포트폴리오 에이전트 감사 매트릭스 생성. `--repo`(반복), `--validate`(커밋된 매트릭스 검증), `--check`(생성 결과가 커밋본과 다르면 실패) |
| `validate-behaviors.sh` | `BEHAVIOR.md` frontmatter 검사. 인자로 디렉터리(기본 `.agents/behaviors`)를 받고, `name`이 디렉터리 이름과 같은지와 `description`이 있는지 확인 |

탐지기는 `grep ... || true`처럼 0이 아닌 종료가 "일치 없음"이라는 데이터인 경우를 보고하지 않습니다. 정리·탐색 명령(`rm`, `docker rm`, `kubectl delete`, `curl`, `find`)과 표에 없는 프로그램은 보고하지 않는 보수적 방식입니다. 관련 페이지: [에이전트 엔지니어링](/oss/openforge/standards/agent-engineering)

## 에이전트 trace와 행동 평가

| 스크립트 | 용도와 인자 |
|---|---|
| `record-agent-event.py` | trace에 구조화 이벤트 하나 추가. `--trace`, `--trace-id`(기본 `agent-task`), `--task`, `--type`, `--summary`, `--scope`, `--evidence`(반복), `--state A\|B\|C`, `--next`, `--approved`, `--provenance`, `--reviewed` |
| `evaluate-agent-trace.py` | 결정론적 행동 평가. `trace`, `--out` |
| `compare-agent-evals.py` | 두 평가 결과의 회귀 비교. `baseline`, `current`, `--out` |
| `agent-eval-gate.py` | 평가와 비교를 묶은 게이트. 신뢰 baseline 대비 회귀가 있을 때만 실패. `--trace`, `--baseline`, `--current-out`(기본 `.agents/evals/current-eval.json`), `--comparison-out`(기본 `.agents/evals/comparison.json`), `--scripts-dir` |
| `bind-agent-verification.py` | 실제 명령을 실행해 결과를 strict 검증 이벤트에 기록. `--trace`, `--event-id`(반복), `--out`, 그 뒤에 실행할 명령. 이벤트에 `status`(`passed`/`failed`), `commandExitCode`, `runtime:command-exit-<코드>` 증거를 남기며, 명령 실패를 숨기지 않고 평가기에 넘깁니다. |
| `check-agent-trace-requirement.py` | 정책상 고위험 경로를 바꾸는 변경에 trace가 같은 diff에 있는지 검사. `--policy`, `--changed-files`(줄 단위 경로 목록), `--report-out` |
| `check-agent-trace-evidence.py` | 고위험 변경과 trace의 `changeContext.paths`, 범위·타입이 있는 검증 증거를 대조. `--policy`, `--changed-files`, `--trace`(반복), `--report-out` |
| `compare-agent-harness-runs.py` | 실험적 harness 데이터셋 검증·요약. `datasets`(같은 코호트 파일 여러 개), `--out` |
| `skill-install.py` | 카탈로그 고정 스킬의 `plan`/`install`/`update`/`rollback`/`verify`/`snapshot`. 공통 `--target`, `--catalog`. `--id`(`verify` 제외 필수, `snapshot`은 반복), `install --yes`, `update --approve-commit SHA`(없으면 dry run), `plan`/`install`/`update`의 `--from-snapshot PATH`, `snapshot --out`. 온라인 `plan`/`install`/`update`/`snapshot`은 고정 commit의 증거가 유효하지 않으면 `--allow-untrusted` 없이 거부([에이전트 스킬](/oss/openforge/standards/agent-skills)) |

관련 페이지: [에이전트 행동 평가](/oss/openforge/standards/agent-evaluation)

## 공급망과 저장소 계약

| 스크립트 | 용도와 인자 |
|---|---|
| `check-mutable-inputs.py` | 지정한 파일·디렉터리에서 가변 참조를 거부: commit SHA(40자리)가 아닌 `uses:` ref, `:latest` 이미지 태그, `/releases/latest` 다운로드, toolchain 입력 없이 SHA로 고정한 `dtolnay/rust-toolchain` |
| `verify-supply-chain.sh` | 공급망 계약 파일(공급망·변경 관리·플러그인 표준, 의존성·플러그인 정책, 신뢰 플러그인 카탈로그, 공급망 워크플로) 존재와 불변 checkout placeholder, `ownership_is_not_trust: true` 확인 |
| `verify-toolchain.sh` | 생태계별 버전 확인 명령을 채워 쓰는 자리표시 스크립트 |
| `plan-branch-protection.sh OWNER/REPO [BRANCH] [--apply]` | 대상 브랜치의 check-run을 기준선과 비교해 보호 규칙을 계획. 브랜치에서 관측된 검사만 강제. 기본은 dry-run이며 `--apply`일 때만 변경하고, 이미 필수인 검사는 유지([브랜치 보호](/oss/openforge/standards/branch-protection)). `gh` 필요 |
| `check-branch-protection.sh OWNER/REPO [BRANCH]` | 브랜치 보호 여부와 설정 조회. 브랜치 기본값 `main` |
| `validate-adrs.sh` | ADR 계약 파일(`docs/adr/README*.md`, 의사결정 관리 표준, `templates/ADR*.md`)과 ADR 파일 쌍 검증 |
| `validate-doc-impact.py` | 변경의 문서/블로그 영향 선언 검증. `declaration`, `--changed`(반복), `--changed-file-list`. 예시는 `templates/documentation-impact.example.json` |
| `scripts/check-cargo-cooling.py` | `Cargo.lock`의 레지스트리 crate가 게시된 지 N일 미만이면 실패. `--lockfile`(기본 `Cargo.lock`), `--min-age-days`(기본 14), `--today`, `--cache`(crates.io 조회 캐시), `--allow`(정확한 버전 하나와 만료일을 적은 예외, 반복), `--format text\|json`. 만료된 `--allow`는 해당 버전이 아직 최소 일수 미만이면 실패하고, 이미 지났으면 제거하라는 경고만 냅니다 |

관련 페이지: [공급망 보안](/oss/openforge/standards/supply-chain), [브랜치 보호](/oss/openforge/standards/branch-protection), [의사결정 관리](/oss/openforge/standards/decision-management), [문서 최신성](/oss/openforge/standards/documentation-freshness)

## 연구 증거

| 스크립트 | 용도와 인자 |
|---|---|
| `record-evidence.py` | 명령을 실행하고 스키마에 맞는 연구 증거 레코드 하나를 추가. `--task`, `--event-type`(`build`, `test`, `install`, `deploy`, `runtime`, `recovery`, `agent_task`, `release`, `benchmark`, `verification`), `--environment`, `--attempt`(기본 1), `--human-interventions`, `--review-corrections`, `--ci-retries`(기본 0), 선택 메타데이터(`--pass-count`, `--fail-count`, `--skip-count`, `--warning-count`, `--cpu-time-ms`, `--peak-memory-mib`, `--storage-bytes`, `--artifact-digest`, `--failure-stage`, `--recovery-result`), 그 뒤에 명령 |
| `check-research-evidence.py` | append-only 연구 증거 검증. `--root` |
| `backfill-actions-evidence.py` | 실제 GitHub Actions 실행 이력에서 증거 레코드 보강. `--repo-root`, `--output-dir`(기본 `<repo-root>/research/evidence`), `--since YYYY-MM-DD`, `--exclude-path`(워크플로 파일, 반복), `--dry-run` |

세 스크립트는 `templates/scripts/`와 `scripts/research/`에 같은 내용으로 있습니다. 저장소 루트의 `make research-check`는 `scripts/research/check-research-evidence.py`를 실행합니다. 관련 페이지: [연구 증거 표준](/oss/openforge/standards/research-evidence)

## 이 저장소 전용 스크립트 (`scripts/`)

| 스크립트 | 용도와 인자 |
|---|---|
| `scripts/verify-claude-wif.py` | GitHub OIDC → Claude 워크로드 신원 연동(WIF) → 읽기 전용 Models API 호출까지 확인하고, 모델 추론은 하지 않음. Claude issue worker의 `auth` job이 사용. 인자 없음 |
| `scripts/publish-automation-pr.py` | 생성 파일을 자동화 PR 하나로 게시(열린 PR이 있으면 갱신, 없으면 새로 생성). `--repo`, `--prefix`, `--suffix`, `--title`, `--message`, `--body-file`, 그 뒤에 게시할 경로. push 대상은 환경 변수 `PUSH_REMOTE`(기본 `origin`). 종료 코드 0 완료·할 일 없음, 3 브랜치는 push됐으나 PR 생성 실패 |
| `scripts/ontology/research.py` | Anthropic Messages API로 포트폴리오 저장소를 읽기 전용 분석해 온톨로지 후보를 제안. `--max-repos`(기본 13), `--output-dir`, `--repo-root`, `--wiki-drafts`(프로젝트 narrative 초안 생성). `ANTHROPIC_API_KEY`가 필요하고, Models API에서 가장 최근의 활성 Sonnet을 고르며(`line` 필드가 없으면 id에서 판별) 없으면 Opus, Haiku 순으로 대체 |
| `scripts/ontology/wiki_narrative.py` | 초안을 비어 있거나 아직 초안인 프로젝트 narrative 블록에만 기록하고, 사람이 리뷰한 본문은 건드리지 않음. `--wiki-dir`, `--drafts-dir`, `--check-changes`(프로젝트 페이지 외 변경 거부), `--repo` |
| `scripts/ontology/check_wiki_freshness.py` | 방치된 초안, facts보다 뒤처진 리뷰 본문, 오래된 본문을 경고. `--wiki-dir`, `--now`, `--draft-max-age-days`(기본 14), `--review-max-age-days`(기본 180), `--warn-only`. 종료 코드 0, 1(사용할 수 없는 입력·shallow clone), 3(경고) |
| `scripts/ontology/certify_terms.py` | 리뷰를 마친 메인테이너가 `proposed` 항목을 `certified`로 일괄 기입(commit·PR 없음). `--by`(필수, 봇·AI 이름 거부), `--date`, `--note`, `--hold`, `--expect`(기본 147), `--dry-run`, `--root` |
| `scripts/orca-loop/orca-loop.py` | 이슈 처리 루프 CLI([워크플로·자동화 레퍼런스](/oss/openforge/reference/workflows) 참고) |

## 원문 및 권위 소스 (Canonical Source)

- [`templates/scripts/`](https://github.com/dasomel/openforge/tree/main/templates/scripts)
- [`scripts/`](https://github.com/dasomel/openforge/tree/main/scripts)
- [Agent Engineering Audit](https://github.com/dasomel/openforge/blob/main/docs/agent-engineering-audit.md) · [Agent Evaluation Operations](https://github.com/dasomel/openforge/blob/main/docs/agent-evaluation-operations.md)

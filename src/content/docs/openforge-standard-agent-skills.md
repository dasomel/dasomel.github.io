---
title: 에이전트 스킬, 카탈로그와 배포
description: 버전 관리되는 엔지니어링 워크플로로서의 SKILL.md 형식, 범위·성숙도·검증 증거, 정보용 스킬 카탈로그와 Phase 2 배포 PoC(ADR-0016).
project: OpenForge
path: openforge/standards/agent-skills
order: 1045
lastModified: 2026-12-28
---

# 에이전트 스킬, 카탈로그와 배포

> 기준 버전: OpenForge main 43620b3 (2026-12-27) · 2026-12-28 확인

OpenForge는 에이전트 스킬을 범용 프롬프트 모음이 아니라 **버전 관리되는 엔지니어링 워크플로**로 다룹니다. 스킬은 반복적인 탐색을 줄이고, 모델이 안전하게 추론할 수 없는 프로젝트/도메인 절차를 담으며, 필요할 때만 로드할 만큼 작아야 합니다. Agent Skills의 `SKILL.md` 형식을 따릅니다.

## 범위와 정식 사본

| 범위 | 소유자 | 용도 |
|---|---|---|
| `core` | OpenForge | 저장소와 무관한 포트폴리오 공통 워크플로 |
| `domain` | OpenForge 또는 도메인 소유자 | Kubernetes 플랫폼, Go CLI, Next.js 포털, Packer/Vagrant, identity 같은 기술군의 재사용 워크플로 |
| `project` | 프로젝트 저장소 | 프로젝트별 권위 소스, 운영 워크플로, 경계, 검증 |

각 스킬은 **편집 가능한 정식 사본이 정확히 하나**입니다. `.claude/skills/`, `.agents/skills/`, 플러그인 같은 런타임별 위치는 어댑터/발견 위치이며, 사본이 필요하면 정식 소스에서 생성하거나 링크합니다. 두 저장소 이상이 프로젝트별 가정 없이 같은 절차를 쓸 때만 상위 범위로 승격합니다.

## `SKILL.md` 형식

```yaml
---
name: project-task
description: Perform the project-specific task safely. Use when ...
license: Apache-2.0
compatibility: Requires the repository checkout and documented project toolchain.
metadata:
  openforge-scope: project
  openforge-owner: owner/repository
  openforge-maturity: draft
  openforge-version: "1"
---
```

본문은 Use When, Do Not Use When, Inputs, Workflow, Verification, Stop / Escalate When, References 구성을 권장합니다. 템플릿은 `templates/SKILL.md`입니다.

## 성숙도와 검증

- `draft` → `verified` → `stable`, 이전용 `deprecated`
- Markdown이 그럴듯하거나 관련 없는 CI가 초록이라고 verified가 되지 않습니다. 새 세션에서 워크플로를 재실행하고, 실패/엣지 케이스를 하나 이상 확인하고, 결정론적 검증 결과를 기록하고, stub 증거와 실제 클러스터/파일시스템/네트워크 증거를 구분하고, `.agents/skill-evals/<skill>.json` 검증 산출물을 남겨야 합니다.
- 실질적 변경은 `openforge-version`을 올리며, 이전 검증 증거는 버전이 다시 맞을 때까지 무효입니다.
- `audit-agent-skills.py --strict`와 `agent-contract-gate.yml`로 저장소 로컬에서 검사할 수 있습니다.

스킬은 지침이지 인가 경계가 아닙니다. `allowed-tools`는 실험적 필드이며 보안 통제로 취급하지 않고, 부수 효과가 있는 도구는 [에이전트 실행 보안 계약](/oss/openforge/standards/agent-execution-security)을 따릅니다.

## 스킬 카탈로그 (Phase 1, 정보용)

[ADR-0016](https://github.com/dasomel/openforge/blob/main/docs/adr/0016-agent-skill-registry.md)에 따라 `portfolio/skill-catalog.json`(`openforge-skill-catalog/v1`)은 다른 저장소에 있는 스킬을 **참조만** 하는 카탈로그입니다. `SKILL.md` 본문을 복사하지 않고, 각 항목은 저장소, 경로, 40자리 commit SHA(브랜치·태그 거부), `skill_md_sha256`, 디렉터리 전체의 정규 `tree_sha256`, 버전, 성숙도, 범위, 소유자, 증거 경로, 선택적 `revoked`를 기록합니다. 2026-12-08 관측 기준 항목은 2개입니다.

카탈로그는 **Class B 정보용**입니다. `trusted` 평가(성숙도 verified/stable, 증거 있음, 폐기 아님)는 정보일 뿐 인가가 아니며, 어떤 소비자가 이를 강제하기 시작하면 Class D 변경이 되어 Change Package가 먼저 필요합니다. CI는 모든 push와 PR에서 오프라인 검증을 실행합니다. 원격 검증 `--verify-remote`(로컬에서는 선택)는 고정 commit에서 digest를 재계산하고, 폐기되지 않은 `verified`/`stable` 항목의 증거 파일이 `audit-agent-skills.py`의 내용 규칙(스키마 버전, 일치하는 `skillVersion`, `freshSession: true`, runtime, 통과한 happy path와 edge/failure case, 결정론적 검사, `verifiedAt`, 1 MiB 이하)을 만족하는지 확인하며 실패 시 fail closed합니다. CI는 모든 `main` push와, 카탈로그·스키마·validator·auditor를 바꾸는 PR에서 원격 검증을 실행하되, `portfolio-validation`이 필수 검사인 저장소에서만 병합을 막습니다.

## 스킬 배포 (Phase 2 PoC)

`templates/scripts/skill-install.py`는 카탈로그에 고정된 스킬을 한 저장소에 설치·갱신·롤백·검증하는 **메인테이너 실행 CLI**입니다. 자동으로 호출되지 않으며 쓰기 권한으로 실행되는 CI job도 없습니다.

| 명령 | 동작 |
|---|---|
| `plan` | 읽기 전용. 고정 commit, digest, 성숙도, 쓸 파일, 권한 공개 내용 출력 |
| `install --yes` | 공개 내용 확인 후 `.agents/skills/<name>/`에 설치 |
| `update --approve-commit <sha>` | 새 commit을 명시적으로 승인해야 갱신 (없으면 dry run, 종료 코드 2) |
| `rollback` | 직전 한 세대로 복원 |
| `verify` | 설치된 스킬을 lock과 현재 카탈로그로 재검증 |
| `snapshot` | 오프라인용 번들 생성 (증거는 담지 않으며, 오프라인 설치의 신뢰는 로컬 카탈로그에서) |

폐기된 항목은 어떤 옵션으로도 설치·갱신·롤백되지 않고, 신뢰 평가를 통과하지 못한 항목은 `--allow-untrusted` 없이 거부됩니다. 온라인 `plan`/`install`/`update`/`snapshot`은 고정 commit의 증거도 읽어, 없거나 유효하지 않거나 읽을 수 없으면 `--allow-untrusted` 없이는 거부합니다. 이 옵션을 쓰면 `install`/`update`는 `trusted: false`로 기록하지만 `snapshot`은 경고만 출력합니다. `--from-snapshot`은 증거를 다시 검사하지 않고 그 사실을 출력합니다. 스크립트를 복사할 때는 `skill-install.py`, `validate-skill-catalog.py`, `audit-agent-skills.py`와 카탈로그 스키마를 함께 복사해야 합니다. 가져온 내용은 데이터로만 다루며 스킬의 훅이나 스크립트를 실행하지 않습니다. lock 파일은 `.agents/skills.lock.json`(`openforge-skill-lock/v1`)입니다. 서명/증명, `.claude/skills` 어댑터 생성, MCP 발견(Phase 3), 자동 갱신은 아직 구현되지 않았습니다.

## MCP는 보류

MCP 서버는 명명된 소비자와 사용 사례가 이슈로 기록되고 승인될 때만 Phase 3으로 검토합니다. 채택하더라도 읽기 전용 발견은 설치/실행 인가와 분리됩니다.

## 원문 및 권위 소스 (Canonical Source)

- [Agent Skills Standard](https://github.com/dasomel/openforge/blob/main/docs/agent-skills.md)
- [Skill Catalog](https://github.com/dasomel/openforge/blob/main/docs/skill-catalog.md)
- [Skill Distribution](https://github.com/dasomel/openforge/blob/main/docs/skill-distribution.md)
- [ADR-0016](https://github.com/dasomel/openforge/blob/main/docs/adr/0016-agent-skill-registry.md)

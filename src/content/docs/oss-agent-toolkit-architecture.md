---
title: oss-agent-toolkit 아키텍처와 MCP 계약
description: 시스템 경계, 실행 흐름, MCP 도구·리소스, OpenForge 소스 계약과 노출 정책, 출처 표기.
project: oss-agent-toolkit
path: oss-agent-toolkit/architecture
order: 1901
lastModified: 2026-12-30
---

# oss-agent-toolkit 아키텍처와 MCP 계약

> 기준 버전: oss-agent-toolkit main 1da7c25 (2026-12-23) · 2026-12-30 확인

## 시스템 경계

| 시스템 | 소유 | 소유하지 않음 |
|---|---|---|
| OpenForge | 프로젝트 레지스트리, 온톨로지, 관계, capability, milestone, 거버넌스 | 에이전트별 prompt 실행 |
| oss-agent-toolkit | prompt, skill, MCP 계약·서버, 클라이언트 연동, 자산 검증 | 정식 포트폴리오 사실 |
| Maintainer Workbench | 비공개 분석·검토·승인 흐름 | 경쟁하는 온톨로지 레지스트리 |
| cne.io.kr | 승인된 포트폴리오 상태의 공개 표시 | 별도 계측이 없는 실시간 운영 사실 |

## 실행 흐름

```text
사람 / 에이전트 작업
  → Prompt (작업 계약)
  → Skill (절차와 품질 기준)
  → MCP 리소스(읽을 맥락) · MCP 도구(구조화 질의)
  → 출처를 붙인 에이전트 종합
  → 사람 검토 / 승인된 제안
  → OpenForge PR (정식 갱신)
```

## MCP 인터페이스

stdio transport만 구현되어 있고, OpenForge에 쓰는 도구나 리소스는 없습니다.

| 도구 | 소스 |
|---|---|
| `get_portfolio_overview` | projects, relationships, milestones, maintenance, capabilities |
| `list_projects(status?, category?, role?)`, `get_project(project_id)` | projects |
| `get_project_relationships(project_id?)` | relationships |
| `get_capability_ownership` | capability-ownership |
| `get_project_evidence(project_id)` | 프로젝트 status의 evidence와 capability verification |
| `find_capability_gaps` | capability-ownership + 프로젝트 식별자 |

리소스: `oss://portfolio/overview`, `oss://portfolio/projects`, `oss://ontology/relationships`, `oss://capabilities/catalog`, `oss://portfolio/milestones`, `oss://portfolio/maintenance`.

## OpenForge 소스 계약

서버는 OpenForge checkout의 `portfolio/` JSON 5개만 읽고, 각 파일의 버전 식별자가 정확히 맞아야 합니다: `openforge-portfolio/v1`, `openforge-relationships/v1`, `openforge-milestones/v1`, `openforge-maintenance/v1`, `openforge-capability-ownership/v1`. 지원하지 않는 버전이나 필수 구조가 깨진 입력은 빈 목록으로 바꾸지 않고 실패합니다. `ontology/` 디렉터리와 위키는 읽지 않습니다.

| 데이터 | MCP 정책 |
|---|---|
| 프로젝트 식별·category·role·domains, commit SHA, 공개 Actions URL | 허용 목록 필드만 노출 |
| CI·security·runtime 검증 값 | 해석 주의와 함께 노출 |
| 제안 단계 관계(`proposed_relationships`) | 정식 관계 API에서 제외 |
| 유지보수 담당자 신원 | 제외 |
| agent audit 상세, legacy evidence | v1에서 노출하지 않음 |

## 증거 해석

- `ci=pass`는 CI 통과 기록일 뿐 runtime 성공을 뜻하지 않습니다. `runtime=pass`만 runtime 검증으로 봅니다.
- `not-run`은 미검증이고, 기록이 없으면 실패가 아니라 unknown입니다.
- 각 소스의 `updated_at`과 경과일을 함께 보고하며, 기본 stale 기준은 180일입니다.
- `find_capability_gaps`는 해석되지 않는 소유자·소비자 참조만 검사하고, 증거가 충분한지는 판단하지 않습니다.

## Checkout 출처 표기

소스 데이터를 돌려주는 모든 응답에는 읽은 OpenForge checkout의 commit SHA, 현재 branch, working tree 상태(추적되지 않은 파일 포함)가 붙습니다. git은 checkout의 `.git/config`를 읽지 않도록 임시 git 디렉터리로 실행하고, 한 요청의 git 호출은 3초 기한을 공유합니다. 기한이 지나면 해당 값만 `unknown`이 되고 소스 데이터는 그대로 반환됩니다. 파일은 10 MiB 제한과 경로 격리(symlink 미추적) 아래에서 읽습니다.

## 원문 및 권위 소스 (Canonical Source)

- [Architecture](https://github.com/dasomel/oss-agent-toolkit/blob/main/docs/architecture.md)
- [OpenForge Portfolio Contract](https://github.com/dasomel/oss-agent-toolkit/blob/main/docs/openforge-contract.md)

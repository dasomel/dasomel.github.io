---
title: "oss-agent-toolkit"
description: "OpenForge 포트폴리오 데이터를 AI 에이전트가 읽기 전용으로 조회하는 MCP 서버와 prompt·skill 모음"
github: "https://github.com/dasomel/oss-agent-toolkit"
tags: ["AI Agent", "MCP", "Rust", "Agent Skills", "Developer Tools"]
order: 14
type: "own"
problem: "여러 OSS 저장소의 관계·소유·검증 근거를 에이전트 클라이언트마다 따로 설명하면 지침이 갈라지고, 기록되지 않은 내용을 에이전트가 추측하기 쉬움"
solution: "공용 prompt와 skill을 한 저장소에서 관리하고, OpenForge checkout의 허용 목록 필드만 내보내는 읽기 전용 MCP 서버를 제공"
---

> 기준: main 1da7c25 (2026-12-23) · 2026-12-30 확인

## 프로젝트 소개

**oss-agent-toolkit**은 [OpenForge](https://github.com/dasomel/openforge)의 포트폴리오 ontology를 AI 에이전트가 조회할 수 있게 하는 toolkit입니다. prompt, skill, 읽기 전용 Model Context Protocol(MCP) 서버로 구성되며 모델 제공사 API나 API key를 사용하지 않습니다.

GitHub 릴리스는 아직 없습니다. `Cargo.toml`의 버전은 `0.3.0`이며 소스를 빌드해 사용합니다.

## 구성

| 계층 | 역할 |
|---|---|
| OpenForge | 프로젝트 registry, 관계, capability, milestone, maintenance의 원본 |
| Prompts | 작업 목표·입력·제약·출력 형식 |
| Skills | 분석 절차와 품질 기준(`oss-portfolio-analysis`) |
| MCP server | 로컬 OpenForge checkout을 읽는 도구 7개와 리소스 6개 |
| Maintainer Workbench (prototype) | 증거 검토와 ontology 변경 제안 승인을 위한 로컬 CLI `oss-workbench` |

## 읽기 전용 MCP 서버

| 도구 | 내용 |
|---|---|
| `get_portfolio_overview` | 요약, 소스 버전, 건수, 갱신 시점 |
| `list_projects` | status·category·role 필터 |
| `get_project` | 프로젝트 1건 |
| `get_project_relationships` | 프로젝트 관계 |
| `get_capability_ownership` | capability 소유자·소비자·정책 |
| `get_project_evidence` | 기록된 CI·security·runtime 증거 |
| `find_capability_gaps` | 해석되지 않는 소유자·소비자 참조 |

- stdio transport만 구현되어 있고 OpenForge에 쓰는 도구는 없습니다.
- 정해진 portfolio JSON 5개의 허용 목록 필드만 내보냅니다. agent audit와 legacy evidence는 노출하지 않습니다.
- 응답에는 읽은 checkout의 commit, branch, working tree 상태가 함께 담깁니다.
- `ci=pass`는 CI 통과 기록일 뿐이며 runtime 검증으로 해석하지 않습니다. 기록이 없으면 실패가 아니라 unknown입니다.

## 시작하기

Rust 1.100 이상이 필요합니다(`rust-toolchain.toml`은 1.100.1을 선택합니다).

```bash
git clone https://github.com/dasomel/oss-agent-toolkit.git
git clone https://github.com/dasomel/openforge.git
cd oss-agent-toolkit
cargo build --release
export OPENFORGE_REPO_PATH="/absolute/path/to/openforge"
./target/release/oss-agent-toolkit-mcp
```

## 클라이언트별 검증 상태

아래는 저장소 문서가 2026-12-23 macOS arm64에서 기록한 결과이며, 이 페이지를 작성하면서 다시 실행하지는 않았습니다.

| 클라이언트 | 도구 인식 | 모델 실행 |
|---|---|---|
| Claude Code 2.1.355 | 도구 확인 | 확인(claude-sonnet-5-6) |
| Codex CLI 0.179.0 | 확인(`codex app-server`) | 미실행(사용량 한도) |
| AGY 1.6.2 | 미시험(MCP 등록 형식만 확인) | 미실행(quota 소진) |
| ChatGPT Projects | MCP 연결 안내 없음 | prompt 사용 안내만 제공 |

## Prototype과 남은 작업

- `oss-workbench`는 단일 maintainer용 로컬 prototype입니다. OpenForge에 직접 쓰지 않고 사람이 PR로 올릴 patch를 출력합니다. 접근 제어는 파일 권한뿐이고 reviewer 이름은 자기 선언 값입니다.
- roadmap상 Codex 모델 실행, AGY 연동 확인, Codex·AGY 평가 실행, Workbench의 실제 운영 검증이 남아 있습니다.
- 평가 도구 `oss-agent-eval`은 도구 호출과 정해진 필드만 채점합니다. 자유 서술은 사람이 검토해야 하며 CI에서는 가짜 클라이언트로만 실행됩니다.

## 상세 기술 문서

| 목적 | 문서 |
|---|---|
| 목적, 설계 원칙, 현재 상태 | [개요](/oss/oss-agent-toolkit/overview/) |
| 시스템 경계, MCP 도구·리소스, OpenForge 소스 계약 | [아키텍처와 MCP 계약](/oss/oss-agent-toolkit/architecture/) |
| 증거 검토와 제안 승인 CLI | [Maintainer Workbench](/oss/oss-agent-toolkit/workbench/) |
| 공용 prompt, skill, 자산 작성 규칙 | [Prompt와 Skill](/oss/oss-agent-toolkit/prompts-skills/) |
| Claude Code·Codex·AGY·ChatGPT 설정과 검증 상태 | [클라이언트 연동](/oss/oss-agent-toolkit/integrations/) |
| 평가 케이스, 판정, 격리 | [에이전트 출력 평가](/oss/oss-agent-toolkit/evaluation/) |
| 툴체인, 품질 게이트, ADR, 로드맵 | [개발, 검증과 의사결정](/oss/oss-agent-toolkit/development/) |

## 관련 링크

- **GitHub**: [dasomel/oss-agent-toolkit](https://github.com/dasomel/oss-agent-toolkit)
- **OpenForge**: [dasomel/openforge](https://github.com/dasomel/openforge)

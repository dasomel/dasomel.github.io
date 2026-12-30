---
title: oss-agent-toolkit 개요
description: OpenForge 포트폴리오 데이터를 AI 에이전트가 읽기 전용으로 조회하게 하는 prompt·skill·MCP 서버의 목적과 현재 구현 범위.
project: oss-agent-toolkit
path: oss-agent-toolkit/overview
order: 1900
lastModified: 2026-12-30
---

# oss-agent-toolkit 개요

> 기준 버전: oss-agent-toolkit main 1da7c25 (2026-12-23) · 2026-12-30 확인

**oss-agent-toolkit**은 여러 에이전트 클라이언트(Claude Code, Codex, ChatGPT Projects, AGY 등)가 [OpenForge](/oss/openforge/overview)의 포트폴리오 레지스트리를 같은 방식으로 읽도록 하는 통합 toolkit입니다. 재사용 prompt, skill, 읽기 전용 Model Context Protocol(MCP) 서버로 구성되며, 서버는 모델 제공사 API나 API key를 쓰지 않습니다.

## 왜 별도 저장소인가

- OpenForge가 포트폴리오 사실(프로젝트, 관계, capability, milestone, maintenance)의 유일한 원본입니다. toolkit은 이를 읽기만 하고 몰래 다시 쓰지 않습니다.
- 클라이언트마다 지침을 따로 쓰면 내용이 갈라지므로, 공용 prompt·skill을 한 곳에서 관리하고 클라이언트별 진입 prompt는 얇게 둡니다.
- 공개 사이트(cne.io.kr)는 승인된 상태를 보여 주고, toolkit은 에이전트용 조회 경로를, Maintainer Workbench는 비공개 검토·승인 흐름을 맡습니다.

## 설계 원칙

1. 로컬 우선: 실행 중 암묵적인 네트워크 조회가 없습니다.
2. 제공사 중립: Anthropic·OpenAI·Gemini API 호출이나 API key가 없습니다.
3. 추론보다 증거: CI 통과를 runtime 검증으로 해석하지 않습니다.
4. 출처와 신선도 메타데이터를 응답에 명시합니다.
5. 허용 목록 기반 노출: legacy evidence와 원본 agent audit는 개인정보 검토 전까지 MCP v1에서 제외합니다.
6. 정식(canonical) 변경은 모두 사람이 승인합니다.

## 구성 요소

| 구성 | 내용 |
|---|---|
| [Prompts](/oss/oss-agent-toolkit/prompts-skills) | 공용 OSS 프로젝트 엔지니어링 prompt, 포트폴리오 분석 prompt, Claude Code·AGY·ChatGPT 진입 prompt |
| Skill | `oss-portfolio-analysis`: 분석 절차와 품질 기준 |
| MCP 서버 | `oss-agent-toolkit-mcp`: stdio, 도구 7개·리소스 6개 ([아키텍처](/oss/oss-agent-toolkit/architecture)) |
| [`oss-agent-eval`](/oss/oss-agent-toolkit/evaluation) | 설치된 에이전트 클라이언트로 평가 케이스를 돌려 도구 호출과 정해진 필드를 채점 |
| `oss-workbench` | 증거 검토와 관계 변경 제안 승인용 로컬 CLI prototype ([Workbench](/oss/oss-agent-toolkit/workbench)) |

## 현재 상태

- GitHub 릴리스는 없습니다. `Cargo.toml` 버전은 `0.3.0`이며 소스에서 빌드합니다(Rust 1.100, `rmcp` SDK).
- 로드맵 M0–M2(구조, OpenForge 계약 조사, 읽기 전용 MCP)는 완료되었습니다.
- M3: Claude Code 2.1.355 실제 클라이언트 검증과 평가 하니스는 완료, Codex는 도구·리소스 인식까지 확인하고 모델 실행은 남았으며, AGY는 MCP 등록 형식만 확인했습니다.
- M4: Workbench 흐름 정의(ADR 0002)와 로컬 CLI prototype은 완료, 실제 메인테이너 사용 검증은 남았습니다.
- OpenForge 포트폴리오에는 등록되어 있지만, OpenForge 위키의 이 프로젝트 페이지 설명은 아직 비어 있습니다.

## 시작하기

```bash
git clone https://github.com/dasomel/oss-agent-toolkit.git
git clone https://github.com/dasomel/openforge.git
cd oss-agent-toolkit
cargo build --release
export OPENFORGE_REPO_PATH="/absolute/path/to/openforge"
./target/release/oss-agent-toolkit-mcp
```

`OPENFORGE_REPO_PATH`가 없거나 접근할 수 없거나 소스 계약을 만족하지 않으면 stderr에 진단을 쓰고 종료 코드 2로 끝납니다. stdout은 MCP 메시지 전용입니다.

## 원문 및 권위 소스 (Canonical Source)

- [README](https://github.com/dasomel/oss-agent-toolkit/blob/main/README.md)
- [Roadmap](https://github.com/dasomel/oss-agent-toolkit/blob/main/docs/roadmap.md)

---
title: 클라이언트 연동
description: Claude Code, Codex, AGY, ChatGPT Projects에서 prompt·skill·MCP 서버를 연결하는 방법과 클라이언트별 검증 상태.
project: oss-agent-toolkit
path: oss-agent-toolkit/integrations
order: 1904
lastModified: 2026-12-30
---

# 클라이언트 연동

> 기준 버전: oss-agent-toolkit main 1da7c25 (2026-12-23) · 2026-12-30 확인

## 공통 절차

1. toolkit 저장소를 고정된 로컬 경로에 clone합니다.
2. 대상 OSS 프로젝트를 원하는 에이전트 클라이언트에서 엽니다.
3. 클라이언트별 진입 prompt를 얇은 진입점으로 적용하고, 공용 엔지니어링 prompt와 프로젝트 지침을 쓸 수 있게 합니다.
4. skill 디렉터리를 클라이언트 방식대로 설치하거나 링크합니다.
5. `cargo build --release`로 MCP 서버를 빌드하고, 바이너리 경로와 `OPENFORGE_REPO_PATH`를 설정합니다.
6. 연동을 지원한다고 말하기 전에 실제 클라이언트에서 기능과 MCP 인식을 확인합니다.

커밋되는 파일에는 자격 증명이나 머신별 절대 경로를 넣지 않습니다. 아래 예시의 경로는 모두 각자의 절대 경로로 바꿔야 합니다. 로컬 서버는 모델 제공사 API key가 필요 없습니다.

## Claude Code

skill은 `.claude/skills/`나 `~/.claude/skills/`에 두고, MCP 서버는 프로젝트의 `.mcp.json`(또는 사용자 수준 설정)에 등록합니다.

```bash
# Claude Code: 사용자 skill 링크
mkdir -p ~/.claude/skills
ln -s /absolute/path/to/oss-agent-toolkit/skills/oss-portfolio-analysis ~/.claude/skills/oss-portfolio-analysis
```

```json
{
  "mcpServers": {
    "openforge-portfolio": {
      "command": "/absolute/path/to/oss-agent-toolkit/target/release/oss-agent-toolkit-mcp",
      "args": [],
      "env": { "OPENFORGE_REPO_PATH": "/absolute/path/to/openforge" }
    }
  }
}
```

다시 불러온 뒤 `openforge-portfolio` 서버에 도구 7개와 리소스 6개가 보이는지 확인합니다. 작업 계약으로 `prompts/portfolio/analyze-portfolio.md`를 쓰고 `oss-portfolio-analysis` skill을 불러옵니다.

## Codex

skill은 `.agents/skills/`나 `~/.agents/skills/`에, MCP 서버는 `~/.codex/config.toml`(버전이 지원하면 프로젝트의 `.codex/config.toml`)에 둡니다.

```bash
mkdir -p ~/.agents/skills
ln -s /absolute/path/to/oss-agent-toolkit/skills/oss-portfolio-analysis ~/.agents/skills/oss-portfolio-analysis
```

```toml
# ~/.codex/config.toml
[mcp_servers.openforge-portfolio]
command = "/absolute/path/to/oss-agent-toolkit/target/release/oss-agent-toolkit-mcp"
args = []
env = { OPENFORGE_REPO_PATH = "/absolute/path/to/openforge" }
```

## AGY

AGY 고유의 프로젝트 지침·파일 시스템·셸·MCP 동작이 검증되지 않아, AGY prompt는 중립적으로 작성되어 있습니다. AGY 1.6.2는 사용자 수준 `~/.gemini/config/mcp_config.json`에 stdio 서버를 등록합니다.

```bash
agy mcp add --env OPENFORGE_REPO_PATH=/absolute/path/to/openforge \
  openforge-portfolio /absolute/path/to/oss-agent-toolkit/target/release/oss-agent-toolkit-mcp
```

임시 홈 디렉터리에서 기록된 설정과 `agy mcp list`만 확인했습니다. AGY가 서버를 시작하는지, 도구를 부르는지, skill을 불러오는지는 확인되지 않았습니다.

## ChatGPT Projects

1. 대상 저장소나 포트폴리오용 Project를 만들고 `gpt-project.md` 내용을 Project 지침에 넣습니다.
2. 필요하면 `oss-project-engineering.md`와 대상 저장소 지침을 Project 파일로 추가합니다.
3. GitHub 같은 도구는 필요할 때만 연결하고 실제로 쓸 수 있는지 확인합니다.

ChatGPT에 로컬 파일 시스템, 셸, GitHub 쓰기, OpenForge MCP 접근이 연결·확인되지 않았다면 있다고 가정하지 않습니다. 생성된 patch나 명령은 적용·실행됐다는 증거가 아닙니다. 저장소에는 ChatGPT용 MCP 연결 안내가 없습니다.

## 클라이언트별 검증 상태

2026-12-23 macOS arm64 기록입니다. "인식"은 클라이언트가 도구 7개와 리소스 6개를 나열한 것, "모델 실행"은 에이전트가 도구를 불러 그 결과로 답한 것을 뜻합니다. 이 페이지를 쓰면서 다시 실행하지는 않았습니다.

| 클라이언트 | 버전 | 인식 | 모델 실행 |
|---|---|---|---|
| Claude Code | 2.1.355 | 도구 확인 | 확인(claude-sonnet-5-6) |
| Codex | codex-cli 0.179.0 | `codex app-server`로 확인 | 미실행: 계정 사용량 한도 |
| AGY | 1.6.2 | 미시험 | 미실행: quota 소진 |

클라이언트나 도구 계약이 바뀌면 [평가 하니스](/oss/oss-agent-toolkit/evaluation)로 다시 확인합니다.

## 원문 및 권위 소스 (Canonical Source)

- [integrations/](https://github.com/dasomel/oss-agent-toolkit/tree/main/integrations)

---
title: 개발 환경 보안 표준
description: 워크스테이션, IDE 확장, devcontainer, Git hook, 저장소 로컬 설정을 공급망의 일부로 다루는 기준.
project: OpenForge
path: openforge/standards/developer-environment-security
order: 1027
lastModified: 2026-12-11
---

# 개발 환경 보안 표준

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

개발자 워크스테이션, IDE와 확장, Git hook, 저장소 로컬 설정은 **OSS 공급망의 일부**입니다. 범위에는 VS Code 계열 에디터, 확장 마켓플레이스, devcontainer와 로컬 이미지, Git hook과 저장소 설정, task runner와 로컬 스크립트, `.vscode`·`.devcontainer`·에이전트 설정과 지침 파일, 로컬 자격증명과 클라우드 컨텍스트가 포함됩니다.

## 규칙

- 확장의 publisher/namespace를 확인하고, 재현 가능한 개발 환경을 위해 가능하면 버전을 고정합니다. 저장소가 이름을 추천했다는 이유만으로 설치하지 않습니다.
- 새 확장, 도구, 플러그인은 서드파티 의존성으로 취급합니다.
- devcontainer base image는 가능하면 불변 digest로 고정합니다.
- `Dockerfile`, `devcontainer.json`, 에디터 task, workspace 명령은 실행 전에 검토합니다. 명령·다운로드·hook을 일으킬 수 있는 저장소 설정은 실행 가능한 입력입니다.
- Git hook과 사용자 지정 `core.hooksPath`는 활성화 전에 검토합니다.
- production 자격증명을 개발 workspace에 저장하지 않고, local·dev·test·production 자격증명과 컨텍스트를 분리하며, CI/릴리스 자격증명을 로컬 에이전트 환경에 복사하지 않습니다.

## 보안 민감 파일

`.devcontainer/**`, `.vscode/**`, `.git/hooks/**`, `Makefile`, `Taskfile*`, `*.sh`, `package.json`, `AGENTS.md`, `CLAUDE.md`와 기타 에이전트 설정의 변경은 보안 민감 변경으로 다루는 것을 권장합니다.

## 검증과 사고 대응

새 서드파티 개발 도구는 publisher/소스, 버전, 라이선스, 가능한 무결성 정보, 필요한 네트워크 접근, 임의 명령 실행 가능 여부를 기록합니다. 악성 확장/도구가 의심되면 다음 순서로 대응합니다.

```text
stop use → isolate credentials → revoke exposed sessions/tokens
→ identify affected repositories/workspaces → remove/quarantine tool
→ inspect persistence/configuration → rotate credentials
→ document and add regression control
```

## 원문 및 권위 소스 (Canonical Source)

- [Developer Environment Security](https://github.com/dasomel/openforge/blob/main/docs/developer-environment-security.md)

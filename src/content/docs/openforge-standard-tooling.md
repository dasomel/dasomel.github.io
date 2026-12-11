---
title: 엔지니어링 도구 표준
description: Go 포매팅 기준, 언어별 툴체인, 코드 그래프, AI 보조 개발 지침, 명령 표면과 도구 선택 원칙.
project: OpenForge
path: openforge/standards/tooling
order: 1015
lastModified: 2026-12-11
---

# 엔지니어링 도구 표준

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

OpenForge는 반복 가능한 코드 품질, 코드베이스 이해, 엔지니어링 자동화를 위한 권장 도구를 정의합니다. 도구 기준은 **언어별**입니다. 하나의 스택을 모든 저장소에 강제하지 않고 프로젝트에 맞는 규칙을 적용합니다.

## Go

`gofmt`를 직접 호출하는 대신 `gofumpt`를 기본 포매터로 씁니다. `gofumpt`는 Go 포매팅 관례 위에 만든 더 엄격한 포매터입니다.

```bash
gofumpt -w .
```

CI에서는 다음과 같이 검사합니다.

```bash
test -z "$(gofumpt -l .)"
```

포매터 버전을 고정하거나 배포판을 재현 가능하게 만들어야 합니다. `dasomel-dev/gofumpt`는 사용 가능한 더 엄격한 포크이며, 프로젝트가 의도적으로 선택하고 이유를 기록한 경우에만 사용합니다.

```text
gofumpt
  ↓
go vet
  ↓
staticcheck (도입 시)
  ↓
go test ./...
```

## 언어 툴체인

Go, TypeScript/JavaScript, Python, Rust, Shell, Markdown, YAML, Dockerfile, 컨테이너, Helm, Kubernetes, Terraform 프로젝트의 기본값은 [엔지니어링 도구 매트릭스](/oss/openforge/standards/tooling-matrix)를 따릅니다. 명확한 엔지니어링 이점이 있으면 프로젝트별 대안을 허용하며, 중요한 이탈은 ADR로 기록합니다.

## 코드 인텔리전스 / 코드 그래프

중대형 코드베이스에서 리뷰, 아키텍처 작업, AI 보조 개발에 실질적으로 도움이 되면 기계 판독 가능한 코드 구조를 유지합니다.

- 심볼·의존성 그래프 생성
- 패키지/모듈 관계 분석
- 호출/참조 탐색
- 아키텍처 의존성 점검
- 변경 영향 분석

`codegraph`, `graphify` 같은 도구는 런타임 의존성이 아니라 엔지니어링 분석 도구로 다룹니다. 그래프 데이터는 소스에서 재현 가능해야 하며 아키텍처의 권위 소스가 되어서는 안 됩니다. 저장소에 커밋할 명확한 이유가 없으면 필요할 때나 CI에서 생성합니다.

## AI 보조 개발을 위한 저장소 지침

AI 코딩 도구는 `AGENTS.md`, `CLAUDE.md`, `.agent/AGENT.md` 같은 저장소 지침 파일을 사용할 수 있습니다. 지침은 다음을 지킵니다.

- 저장소와 함께 버전 관리
- 간결하고 실행 가능
- 사람용 문서와 일관
- 명령, 아키텍처 경계, 안전 제약을 명시
- 시크릿과 자격증명 미포함

AI가 생성한 변경도 사람이 작성한 변경과 동일한 테스트, 리뷰, 보안, 라이선스 요건을 거칩니다. 지침 계층화와 검증 규칙은 [에이전트 엔지니어링 표준](/oss/openforge/standards/agent-engineering)에서 다룹니다.

## 명령 표면

빌드나 배포 흐름이 단순하지 않은 프로젝트는 `Makefile` 또는 `just`, `task`, npm scripts, 프로젝트 고유 명령 같은 동등한 도구로 발견 가능한 명령 표면을 제공합니다.

```text
setup / bootstrap
format
lint
test
build
check
release
clean
```

필수 환경 가정을 불투명한 스크립트 안에 숨기지 않습니다.

## 버전·호환성 도구

같은 컴포넌트 버전이 차트, 이미지, 매니페스트, 패키지 메타데이터, 릴리스 파일에 함께 나타나면 일관성 검사를 자동화합니다. 플랫폼 프로젝트는 `VERSIONS.md` 같은 인벤토리를 두는 것을 권장합니다.

## 도구 선택 원칙

- CI에서 재현 가능
- 가능하면 Linux와 macOS에서 사용 가능
- 스크립트로 실행 가능
- 오픈소스이거나 라이선스가 명확
- 버전 고정 가능
- 대화형 세션 없이 사용 가능

## 원문 및 권위 소스 (Canonical Source)

- [Engineering Tooling Standard](https://github.com/dasomel/openforge/blob/main/docs/tooling.md)

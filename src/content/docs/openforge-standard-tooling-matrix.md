---
title: 엔지니어링 도구 매트릭스
description: 언어·영역별 OpenForge 기본 도구와 최소 CI 검사, 도구 선택 규칙.
project: OpenForge
path: openforge/standards/tooling-matrix
order: 1016
lastModified: 2026-12-11
---

# 엔지니어링 도구 매트릭스

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

이 매트릭스는 OpenForge의 **기본값**입니다. 언어, 프레임워크, 운영 제약상 타당하면 다른 도구를 선택할 수 있으며, 중요한 이탈은 ADR로 기록합니다.

| 영역 | 권장 기본 도구 | 최소 CI 검사 |
|---|---|---|
| Go | `gofumpt`, `go vet`, `go test`; 도입 시 `staticcheck` | formatting + vet + test |
| TypeScript / JavaScript | 프로젝트가 승인한 formatter/linter (예: Biome 또는 ESLint + Prettier) | format + lint + typecheck + test |
| Python | Ruff + pytest; 타입이 필요하면 mypy/pyright | lint + (사용 시) typecheck + test |
| Rust | `rustfmt`, `clippy`, `cargo test` | fmt + clippy + test |
| Shell | `shfmt`, ShellCheck | format + 정적 분석 |
| Markdown | markdownlint 또는 동등 도구 | 이름/쌍(pair) 검사 + (활성화 시) lint |
| YAML | yamllint 또는 동등 도구 | syntax + lint |
| Dockerfile | hadolint 또는 동등 도구 | lint + image build |
| Containers | Trivy 또는 동등 도구 | 취약점 스캔 |
| Helm | `helm lint`, schema/render 검증 | lint + render 검증 |
| Kubernetes manifests | kubeconform/kubeval 또는 동등 도구 | schema 검증 |
| Terraform | `terraform fmt`, `terraform validate`, 선택적 TFLint | fmt + validate |

## 선택 규칙

1. IDE 없이 실행되는 결정론적 CLI 도구를 우선합니다.
2. CI에서 쓰는 도구는 버전을 고정합니다.
3. 핵심 검사는 로컬과 CI에서 동일하게 실행합니다.
4. 포매팅 드리프트는 파일을 조용히 다시 쓰지 말고 CI를 실패시킵니다.
5. 도구 설정은 저장소에 둡니다.
6. 유행한다는 이유만으로 도구를 추가하지 않고, 엔지니어링 가치를 설명합니다.
7. 생성 산출물은 소스에서 재현 가능해야 합니다.

## Go 예시

Go 저장소는 `gofmt`를 직접 호출하는 대신 `gofumpt`를 포매팅 기준으로 삼습니다. 배포판은 프로젝트별로 선택할 수 있으며, 명시적으로 필요한 경우 `dasomel-dev/gofumpt` 포크도 쓸 수 있습니다.

## 코드 그래프 예시

아키텍처 작업이나 AI 보조 변경 영향 분석에 그래프 데이터가 도움이 되는 저장소는 `codegraph`, `graphify` 같은 도구로 재현 가능한 그래프 생성 단계를 추가합니다. 그래프는 파생 데이터이며 아키텍처의 권위 기록이 아닙니다.

## 원문 및 권위 소스 (Canonical Source)

- [Engineering Tooling Matrix](https://github.com/dasomel/openforge/blob/main/docs/tooling-matrix.md)

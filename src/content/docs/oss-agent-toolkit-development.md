---
title: 개발, 검증과 의사결정
description: 툴체인, 품질 게이트, 테스트 구성, 공급망 검사, ADR 0001·0002와 로드맵.
project: oss-agent-toolkit
path: oss-agent-toolkit/development
order: 1906
lastModified: 2026-12-30
---

# 개발, 검증과 의사결정

> 기준 버전: oss-agent-toolkit main 1da7c25 (2026-12-23) · 2026-12-30 확인

## 툴체인과 의존성

- Rust 1.100 이상이 필요하며, rustup을 쓰면 `rust-toolchain.toml`이 1.100.1(clippy, rustfmt 포함)을 고릅니다. rustup proxy가 없는 Cargo(예: Homebrew)는 이 파일을 무시합니다.
- MCP 런타임은 공식 `rmcp` SDK(3.17.0 고정)를 씁니다. 그 밖의 주요 의존성은 `clap`, `tokio`, `serde`, `jiff`, `rustix`, `schemars`, `url`입니다.
- 이전 Python 구현과 패키징 메타데이터는 제거되어 Python 인터프리터가 필요 없습니다.
- 바이너리는 `oss-agent-toolkit-mcp`(MCP 서버), `oss-agent-eval`(평가), `oss-workbench`(Workbench) 세 개입니다.

## 품질 게이트

`Makefile`이 게이트의 단일 정의이고 CI는 이 타깃만 부릅니다.

```bash
make verify              # fmt 검사, clippy -D warnings, 테스트, release 빌드 (모두 --locked)
make supply-chain-check  # cargo-deny advisories·sources 검사, cargo-deny와 네트워크 필요
```

GitHub Actions의 `Rust MCP Validation` 워크플로가 고정 툴체인으로 `make verify`를 실행하고, 별도 작업에서 `cargo-deny` 0.20.2를 설치해 `make supply-chain-check`를 실행합니다.

## 테스트

Rust 테스트는 합성 fixture를 쓰며 네트워크, API key, 실제 OpenForge checkout이 필요 없습니다. `tests/`에는 소스 계약(`contract`), 노출 허용 목록(`exposure`), 출처 표기(`provenance`), 질의(`queries`), stdio 전송(`stdio`), 입력 검증(`validation`), 자산 검증(`assets`), 평가 하니스(`eval_*`), Workbench(`workbench*`) 테스트가 있습니다. `mcp/tool-registry.json`이 도구·리소스 목록(계약 버전 0.3.0)을 담고 스키마로 검사됩니다.

## 의사결정 기록

| ADR | 결정 |
|---|---|
| 0001 OpenForge가 정식 포트폴리오 지식을 소유 (Accepted, 2026-12-23) | 레지스트리·온톨로지·관계·capability·milestone·거버넌스의 원본은 OpenForge 하나. toolkit은 prompt, skill, MCP 서버와 질의 계약, 클라이언트 예시, 에이전트 자산 검증·평가를 소유. AI가 만든 변경은 OpenForge에서 리뷰·머지되기 전까지 제안 |
| 0002 로컬 Workbench 승인 흐름 (Accepted, 2026-12-23) | 단일 메인테이너용 로컬 CLI. append-only 감사 로그가 유일한 기록, 원문 편집 방식의 patch export, 관계 추가·상태 변경만 지원, OpenForge에 직접 쓰지 않음 ([Workbench](/oss/oss-agent-toolkit/workbench)) |

## 로드맵

| 단계 | 상태 |
|---|---|
| M0 기반 | 완료: 저장소 구조, Apache-2.0, prompt, skill, 스키마, CI 검증, 클라이언트 안내 |
| M1 OpenForge 계약 조사 | MCP v1 범위 완료: 소스 버전·필드·노출 경계 문서화, legacy evidence·원본 agent audit 제외 |
| M2 읽기 전용 MCP | 구현, CI 검증: 고정 허용 목록, 경로 격리, 크기 제한, 출처·신선도 |
| M3 평가와 호환성 | 진행 중: Claude Code 실제 검증과 평가 하니스 완료, Codex 모델 실행·AGY 인터페이스 확인·사람 검토 기준 완성 남음 |
| M4 Maintainer Workbench | 진행 중: 흐름 정의와 로컬 CLI prototype 완료, 실제 사용 검증 남음 |

초기 릴리스의 비목표는 쓰기 가능한 MCP 도구, 서버의 모델 제공사 API 연동, OpenForge 레지스트리나 공개 대시보드의 대체, 범용 이슈·PR 대시보드입니다. 배포는 로컬 prompt·skill → 로컬 stdio MCP → (선택) 인증·테넌트 격리를 갖춘 원격 Streamable HTTP → Workbench 통합 순으로 확장하는 것으로 설계되어 있고, 현재는 로컬 stdio 단계입니다.

## 원문 및 권위 소스 (Canonical Source)

- [Makefile](https://github.com/dasomel/oss-agent-toolkit/blob/main/Makefile)
- [docs/decisions](https://github.com/dasomel/oss-agent-toolkit/tree/main/docs/decisions)
- [Roadmap](https://github.com/dasomel/oss-agent-toolkit/blob/main/docs/roadmap.md)

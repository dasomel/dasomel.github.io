---
title: 참조 자료 및 소스 맵
description: OpenForge 저장소의 디렉터리별 권위 소스와 이 포털의 역할, 레퍼런스 프로젝트.
project: OpenForge
path: openforge/reference
order: 1007
lastModified: 2026-12-28
---

# 참조 자료 및 소스 맵 (Reference)

> 기준 버전: OpenForge main 43620b3 (2026-12-27) · 2026-12-28 확인

OpenForge는 자산을 한곳에 복사해 두지 않고, 성격에 따라 **권위 있는 원본**을 분리해 관리합니다. 이 포털은 원본을 설명하고 링크하며, 원본을 대신하지 않습니다.

## 저장소 소스 맵

| 디렉터리 | 내용 | 포털에서 |
|---|---|---|
| `docs/` | 엔지니어링 표준, 평가 문서, 포트폴리오 문서 | [표준](/oss/openforge/standards) |
| `docs/adr/` | ADR 0001–0016 (영어 정식 + `-ko.md`) | [ADR](/oss/openforge/adr) |
| `templates/` | 프로젝트 계약, 워크플로, 스크립트, 운영 베이스라인 | [템플릿](/oss/openforge/templates), [스크립트 레퍼런스](/oss/openforge/reference/scripts) |
| `src/`, `Cargo.toml` | `openforge`, `openforge-cli`, `openforge-baseline` Rust 바이너리 (assess, compare, calibrate, baseline, ontology) | [성숙도 평가 CLI](/oss/openforge/assessment), [CLI 레퍼런스](/oss/openforge/reference/cli) |
| `rules/` | 버전 관리되는 평가 규칙 세트(`maturity-v0.1.json`) | [평가 규칙 카탈로그](/oss/openforge/reference/assessment-rules) |
| `crates/openforge-ontology`, `ontology/` | 온톨로지 엔진과 개념·관계 데이터 | [온톨로지](/oss/openforge/ontology) |
| `portfolio/` | 프로젝트 레지스트리, 관계, 마일스톤, 버전 매트릭스, 대시보드, 보안 준비도 증거 | [포트폴리오](/oss/openforge/portfolio) |
| `schemas/` | 스킬 카탈로그, 보안 준비도 증거, 연구 증거, 외부 기여, harness dataset 등의 JSON Schema | 각 표준 페이지 |
| `prompts/` | 선택적 AI 분석 프롬프트 | [성숙도 평가 CLI](/oss/openforge/assessment) |
| `examples/` | 평가 정책, 보정(calibration), 사후 복구 검증, 런타임 fixture 예시 | [성숙도 평가 CLI](/oss/openforge/assessment) |
| `research/` | 연구 증거 기록 | [연구 증거](/oss/openforge/standards/research-evidence) |
| `wiki/` | 레지스트리·온톨로지에서 생성한 포트폴리오 위키(facts 블록 + narrative) | [온톨로지](/oss/openforge/ontology) |
| `.agents/behaviors/` | 저장소 자체의 에이전트 행동 정의 7종 | [에이전트 엔지니어링](/oss/openforge/standards/agent-engineering) |
| `scripts/` | 저장소 전용 스크립트: Cargo cooling, 연구 증거, 온톨로지 연구·위키·인증 도구, Claude WIF 확인, ORCA issue loop | [스크립트 레퍼런스](/oss/openforge/reference/scripts) |
| `.github/workflows/`, `.github/actions/` | CI, 재사용 워크플로(에이전트 계약 게이트, 상태 게시), agent-eval action, 보정·예약 작업 | [워크플로·자동화 레퍼런스](/oss/openforge/reference/workflows) |
| `tests/` | Rust 통합 테스트와 감사·검증 스크립트의 Python 단위 테스트, 준수 감사 fixture | — |
| `Makefile` | `make research-check` (연구 증거 검증) | [스크립트 레퍼런스](/oss/openforge/reference/scripts) |

저장소 라이선스는 Apache License 2.0입니다.

## 레퍼런스 프로젝트

Narwhal(Portal 포함), Beluga(Manager 포함), KubeMetal, kube-ready-box, nfs-quota-agent, ldapium, ClusterDeck, eGovFrame Launcher 등이 OpenForge 표준을 적용한 저장소입니다. 이들은 OpenForge의 의존성이 아니라 레퍼런스이며, 각 저장소가 검증한 상태는 [포트폴리오 컨트롤 플레인](/oss/openforge/portfolio)에 PR로 게시됩니다. 레퍼런스에서 확인된 관행은 [레퍼런스 관행 감사](/oss/openforge/standards/reference-practices)와 [레퍼런스 구현 메트릭](/oss/openforge/reference/metrics)에 정리되어 있습니다.

## 원문 및 권위 소스 (Canonical Source)

- [dasomel/openforge](https://github.com/dasomel/openforge)
- [Implementation Status](https://github.com/dasomel/openforge/blob/main/docs/IMPLEMENTATION-STATUS.md)

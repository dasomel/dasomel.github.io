---
title: 보안 예외 및 유예 표준
description: 보안·공급망 예외의 필수 기록 항목, 만료와 재승인 규칙, 1인 메인테이너 프로젝트의 긴급 예외 처리.
project: OpenForge
path: openforge/standards/security-exceptions
order: 1035
lastModified: 2026-12-28
---

# 보안 예외 및 유예 표준

> 기준 버전: OpenForge main 43620b3 (2026-12-27) · 2026-12-28 확인

예외는 **통제된 리스크 결정**이지 영구적인 우회가 아닙니다.

## 필수 기록 항목

모든 보안/공급망 예외는 다음을 기록하는 것이 좋습니다(SHOULD).

- 범위(scope)
- 영향받는 저장소/컴포넌트
- 사유
- 리스크 평가
- 보완 통제(compensating controls)
- 소유자
- 가능한 경우 리뷰어/승인자
- 생성일
- 만료일 또는 재검토일
- 롤백 또는 개선(remediation) 계획

## 규칙

- 명시적인 주기적 재승인 없이 무기한 예외를 두지 않습니다.
- 긴급 예외는 정의된 범위와 기간에 한해서만 일상적인 cooling이나 리뷰를 우회할 수 있습니다.
- 일반 통제를 적용할 수 없는 곳에서는 보완 통제가 더 강해야 합니다(MUST).
- 만료된 예외는 가능한 곳에서 fail-closed로 처리합니다.
- 예외가 조용히 프로젝트 기본값이 되어서는 안 됩니다.

## 1인 메인테이너 프로젝트

독립 리뷰어가 없으면 단일 메인테이너가 긴급 예외를 승인할 수 있습니다. 이때 자동 검사, 명시적 증거, 시한이 정해진 사후 리뷰로 빠진 두 번째 사람을 보완해야 합니다.

## OpenForge 자체 사례

OpenForge 저장소는 Rust 의존성 cooling 검사(`scripts/check-cargo-cooling.py`)에 대해 `pin-project-lite 0.2.19` 예외를 공급망 문서에 기록하고 있습니다. 사유(0.2.7~0.2.18이 모두 yank되어 0.2.19만 해석 가능), 영향 범위, 승인자, 롤백 대상, 재검토/만료일 2026-12-16이 함께 적혀 있고, CI의 `--allow` 인자에도 같은 만료일이 걸려 있습니다. 0.2.19는 만료일에 14일 기준을 넘겨, 만료 후에는 검사가 실패하지 않고 `ci.yml`에서 제거하라는 경고만 냅니다. 문서화된 예외와 시한은 [ADR-0012](https://github.com/dasomel/openforge/blob/main/docs/adr/0012-document-and-time-bound-intentional-exceptions.md)의 결정입니다.

## 원문 및 권위 소스 (Canonical Source)

- [Security Exception and Waiver Standard](https://github.com/dasomel/openforge/blob/main/docs/security-exceptions.md)

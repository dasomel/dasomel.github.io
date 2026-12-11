---
title: CI/CD 복원력 표준
description: CI 플랫폼·레지스트리·네트워크 장애 시에도 상태를 훼손하지 않고 보안 게이트를 유지하는 기준.
project: OpenForge
path: openforge/standards/ci-resilience
order: 1019
lastModified: 2026-12-11
---

# CI/CD 복원력 표준

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

CI/CD는 OSS의 운영 의존성입니다. 일시적인 플랫폼, 레지스트리, 네트워크 장애가 상태를 훼손하거나 안전하지 않은 릴리스 동작을 만들면 안 됩니다. 이 원칙은 [ADR-0011](/oss/openforge/adr)(CI 복원력이 보안 우회를 부추기면 안 된다)로 기록되어 있습니다.

## 요구 사항

- 빌드/테스트/릴리스 job은 가능한 한 재시도 안전(retry-safe)하고 멱등적으로 만듭니다.
- 워크플로가 실패해도 중요한 산출물과 증거를 보존합니다.
- 일시적 재시도와 의미적 실패를 구분하고, 파괴적인 publish/deploy를 맹목적으로 재시도하지 않습니다.
- 릴리스가 중요한 프로젝트는 가능한 경우 문서화된 수동 또는 오프라인 fallback을 둡니다.
- 선언된 오프라인/에어갭 모드를 위한 의존성·산출물 미러나 캐시를 유지합니다.
- 워크플로를 다시 실행해도 중복되거나 의도하지 않은 산출물이 게시되지 않게 합니다.
- 명확한 last-known-good 릴리스 참조를 유지합니다.
- 장애로 인한 예외를 기록하고, 반복되는 실패는 회귀 검사로 바꿉니다.

## 릴리스 연속성

CI 장애가 메인테이너에게 보안 게이트를 맹목적으로 우회하도록 강요해서는 안 됩니다.

```text
CI unavailable
→ preserve source/release candidate
→ use approved fallback validation
→ explicit exception when required
→ publish only after required evidence is restored
```

예외가 필요하면 [보안 예외 및 유예 표준](/oss/openforge/standards/security-exceptions)에 따라 기록합니다.

## 원문 및 권위 소스 (Canonical Source)

- [CI/CD Resilience Standard](https://github.com/dasomel/openforge/blob/main/docs/ci-resilience.md)

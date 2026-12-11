---
title: 릴리스 보안 표준
description: 빌드와 배포 사이의 신뢰 경계, 산출물 고정, publish 격리, 승인과 게시 후 검증.
project: OpenForge
path: openforge/standards/release-security
order: 1034
lastModified: 2026-12-11
---

# 릴리스 보안 표준

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

릴리스는 소프트웨어를 **빌드하는 것과 배포하는 것 사이의 별도 신뢰 경계**입니다.

## 릴리스 수명주기

```text
Source → Build → Test → Security Gate → Artifact Freeze
→ Approval → Publish → Post-publish Verify → Monitor
```

## 요구 사항

- 빌드 신원과 publish 신원을 분리하고, untrusted 또는 범용 CI job에서 직접 publish하지 않습니다.
- publish 전에 정확한 산출물 digest를 고정하고, 가능하면 게시 직전에 다시 확인합니다.
- 가능하면 단계적 게시나 승인 기능이 있는 레지스트리 기능을 사용합니다.
- 릴리스 브랜치/태그와 publish 설정을 보호합니다.
- 게시된 산출물이 승인된 산출물과 같은지 검증합니다.
- last-known-good 릴리스 신원과 rollback 절차를 유지하고, 손상된 릴리스의 격리/폐기 처리를 정의합니다.
- 해당되면 소스, 의존성 집합, 빌더, 산출물, 승인자를 연결하는 릴리스 증거를 기록합니다.

## 신뢰의 한계

- 서명은 산출물이 무해하다는 것을 증명하지 않습니다.
- provenance는 소스나 동작이 의도된 것임을 증명하지 않습니다.
- SBOM은 악성코드 부재를 증명하지 않습니다.
- CI 성공은 릴리스 안전을 증명하지 않습니다.

이 신호들은 정책 결정을 위한 증거이지 게시의 자동 허가가 아닙니다. 이 결정은 [ADR-0006](/oss/openforge/adr)(보안·공급망 통제를 수명주기에 통합)에 기록되어 있습니다.

## 원문 및 권위 소스 (Canonical Source)

- [Release Security](https://github.com/dasomel/openforge/blob/main/docs/release-security.md)

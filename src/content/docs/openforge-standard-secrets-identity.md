---
title: 시크릿 및 머신 신원 표준
description: 단기 자격증명과 OIDC, 최소 범위 자격증명, 개발·CI·릴리스·운영 신원 분리 기준.
project: OpenForge
path: openforge/standards/secrets-identity
order: 1030
lastModified: 2026-12-11
---

# 시크릿 및 머신 신원 표준

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

개발, CI, 릴리스, 배포에 쓰이는 자격증명은 **공급망 자산**입니다.

## 요구 사항

- 장기 토큰보다 단기 자격증명과 OIDC를 우선합니다.
- 자격증명을 저장소, 환경, job, action 단위로 가능한 한 좁게 범위 지정합니다.
- 개발자, CI, 릴리스, production 신원을 분리합니다.
- publish 권한은 그것이 필요한 릴리스 job에만 줍니다.
- 시크릿을 소스, 생성 산출물, 캐시, 로그에 저장하지 않습니다.
- 가능한 곳에서 소스와 생성된 릴리스 자료에 시크릿 스캔을 적용합니다.
- 노출이 의심되면 즉시 교체하거나 폐기합니다.
- 긴급 자격증명 복구와 교체 절차를 문서화합니다.

## 신원 분리

```text
developer
  ≠ CI build
  ≠ release
  ≠ package publish
  ≠ production deployment
```

신원 변경, OIDC 신뢰 변경, publish 설정 변경은 보안 민감 변경입니다. 에이전트 실행 경로의 신원 분리(사람·에이전트·워크로드 신원, 정책 결정, capability grant)는 [에이전트 실행 보안 계약](/oss/openforge/standards/agent-execution-security)에서 다룹니다.

## 원문 및 권위 소스 (Canonical Source)

- [Secrets and Machine Identity](https://github.com/dasomel/openforge/blob/main/docs/secrets-identity.md)

---
title: CI/CD 보안 표준
description: CI 신뢰 경계, 권한 제어, Action 고정, 러너/캐시 격리, OIDC 및 산출물 처리.
project: OpenForge
path: openforge/standards/ci-security
order: 1018
lastModified: 2026-12-11
---

# CI/CD 보안 표준

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

CI/CD는 빌드 수단이기 전에 **보안 경계**입니다. 워크플로, 러너, 캐시, 자격증명, 산출물, 트리거를 보안 민감 인프라로 다룹니다.

## 핵심 통제

- **워크플로 신뢰 경계**: fork PR, issue, comment, 외부 이벤트, 생성 콘텐츠는 untrusted 입력입니다. 신뢰할 수 없는 코드 검증에는 `pull_request`를 쓰고, `pull_request_target`은 피하며 불가피하면 신뢰 경계를 문서화하고 untrusted checkout/실행을 금지합니다. 검증, 릴리스, publish 워크플로를 분리합니다.
- **권한**: 가능하면 워크플로 수준 `permissions: {}`로 시작해 job에 필요한 권한만 줍니다. `contents: write`, `packages: write`, `id-token: write`, 배포와 시크릿 접근은 가장 작은 job/environment로 제한하고, 일반 test/build job이 릴리스 신원을 상속하지 않게 합니다.
- **Action 고정**: 서드파티 Action은 불변 commit SHA로 고정하고, reusable workflow와 composite action도 의존성으로 취급합니다. mutable tag를 보안 신원으로 믿지 않으며 Action 업그레이드에도 cooling/리뷰 정책을 적용합니다.
- **러너와 캐시**: untrusted 또는 고위험 job에는 ephemeral runner를 우선하고, untrusted 빌드 러너와 릴리스 러너를 분리합니다. 캐시는 untrusted 상태이자 공급망 자산이므로 PR·main·release·publish 캐시를 분리하고 untrusted 워크플로가 권한 있는 캐시에 쓰지 못하게 합니다.
- **네트워크 egress**: 빌드/테스트 job은 allowlist된 레지스트리와 서비스를 사용하고, 권한 있는 빌드/릴리스 job의 임의 외부 연결은 차단하는 것을 권장합니다.
- **OIDC와 publish 신원**: OIDC subject/audience/trust policy를 저장소·브랜치·환경으로 좁히고, `id-token: write`는 필요한 job에만 줍니다. 유효한 OIDC 토큰은 권한 부여 수단일 뿐 실행된 코드가 안전하다는 증거가 아닙니다.
- **산출물 처리**: untrusted 워크플로의 산출물을 릴리스 입력으로 믿지 않고, 릴리스 산출물을 불변 커밋·의존성 집합·빌더 신원에 묶으며, 전송·캐시 복원 후 checksum/digest를 확인하고 publish 전에 정확한 산출물을 고정합니다.
- **보안 민감 경로**: `.github/workflows/**`, `.github/actions/**`, Dockerfile, `package.json`, lockfile, 릴리스 스크립트, publish·OIDC 설정, `CODEOWNERS`, `SECURITY.md` 변경은 강화된 리뷰 대상입니다.

## OpenForge 자체 적용

OpenForge 저장소는 워크플로의 Action을 commit SHA로 고정하고 CI에서 이를 강제합니다(2026-10, #146 후속 작업). 알려진 CI 실패는 결정론적 검사로 바꾸며, 런타임/툴체인 이전은 영향받는 모든 빌드·패키징·릴리스 워크플로를 검증해야 합니다.

## 원문 및 권위 소스 (Canonical Source)

- [CI/CD Security Standard](https://github.com/dasomel/openforge/blob/main/docs/ci-security.md)

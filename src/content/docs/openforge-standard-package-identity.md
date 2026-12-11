---
title: 패키지 및 산출물 신원 표준
description: 타이포스쿼팅·의존성 혼동·네임스페이스 탈취에 대비한 패키지 출처, 게시자, 네임스페이스 검증.
project: OpenForge
path: openforge/standards/package-identity
order: 1025
lastModified: 2026-12-11
---

# 패키지 및 산출물 신원 표준

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

패키지 이름, 네임스페이스, 게시자(publisher) 신원은 **공급망 신뢰 모델의 일부**입니다.

## 고려할 위협

타이포스쿼팅, 의존성 혼동(dependency confusion), 네임스페이스 선점, evil-twin 패키지/확장, 소유권 이전, 예상치 못한 게시자 변경, 공개된 지 얼마 안 되었거나 사용량이 낮은 의심 의존성.

## 요구 사항

- 새 의존성은 패키지 소스와 게시자/네임스페이스 신원을 확인합니다.
- 내부/비공개 의존성을 이름이 같다는 이유로 공용 레지스트리에서 해석하지 않습니다.
- 소유권, 네임스페이스, 게시자 변경의 보안 영향을 검토합니다.
- 새로 게시된 패키지에는 가능한 경우 cooling/리뷰를 적용합니다.
- 불변 패키지 신원과 무결성 메타데이터를 기록합니다.
- 릴리스 빌드에는 승인된 레지스트리/미러를 우선합니다.
- 알려진 악성 또는 철회된 패키지는 격리합니다.

## 개발 도구

같은 규칙이 IDE 확장, 에이전트 플러그인, CLI 도구, 레지스트리 산출물에도 적용됩니다. 체크섬·digest 고정과 서명 같은 무결성 통제는 [공급망 보안 표준](/oss/openforge/standards/supply-chain)과 [릴리스 보안 표준](/oss/openforge/standards/release-security)에서 다룹니다.

## 원문 및 권위 소스 (Canonical Source)

- [Package and Artifact Identity](https://github.com/dasomel/openforge/blob/main/docs/package-identity.md)

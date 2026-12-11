---
title: 개발 환경 표준
description: 아키텍처 경계, 언어별 포매팅과 정적 분석, 테스트 계층, 설정과 의존성 관리 기준.
project: OpenForge
path: openforge/standards/development
order: 1014
lastModified: 2026-12-11
---

# 개발 환경 표준

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

구현 변경은 작고, 테스트 가능하며, 리뷰 가능하게 유지합니다.

## 핵심 규칙

- **아키텍처**: 구현 전에 경계를 정의하고 중요한 결정은 ADR로 기록합니다. UI 전용 API보다 안정적인 도메인 모델을 우선하고, 아키텍처 정보는 소스와 설정에서 재현 가능하게 유지합니다.
- **코드 품질**: 언어별 formatter를 로컬과 CI에서 동일하게 적용합니다. Go는 `gofmt` 직접 호출 대신 `gofumpt`를 기준으로 합니다. 생성 코드와 생성된 분석 산출물은 파생물로 취급하고, 프로젝트에 도움이 되면 Makefile 같은 결정론적 명령 진입점을 둡니다.
- **코드 인텔리전스**: 중대형 저장소는 아키텍처 이해와 변경 영향 분석에 `codegraph`, `graphify` 같은 도구를 쓸 수 있지만, 생성된 그래프는 소스 코드나 ADR을 대체하는 권위 기록이 아닙니다.
- **AI 지원 개발**: `AGENTS.md` 같은 간결한 저장소 지침을 버전 관리합니다. AI가 만든 변경도 사람이 만든 변경과 같은 테스트, 리뷰, 보안, 라이선스 요건을 따릅니다. 자세한 지침 구조는 [에이전트 엔지니어링 표준](/oss/openforge/standards/agent-engineering)을 따릅니다.
- **테스트**: `Unit → Component → Integration → E2E` 중 가장 낮은 적절한 수준을 쓰고, 핵심 사용자 여정에는 E2E를 추가합니다. 인프라 프로젝트는 알려진 통합 실패에 대한 재현 가능한 회귀 검사를 둡니다.
- **운영 지식**: 재사용 가능한 교훈은 `Incident → Discriminator → Fix → Regression test → Documentation` 흐름으로 남깁니다.
- **설정**: 환경별 설정을 명시하고, `.env.example` 같은 안전한 예시만 커밋하며, 필수 설정이 없으면 명확히 실패합니다.
- **의존성**: 중요한 의존성을 고정하거나 범위를 제한하고, 업데이트를 리뷰하며, 쓰지 않는 의존성을 제거합니다.
- **현지화**: 다국어를 지원하는 애플리케이션의 사용자 문자열은 번역 키를 사용하고, API와 도메인 객체는 locale-neutral하게 유지합니다.

## 원문 및 권위 소스 (Canonical Source)

- [Development Standard](https://github.com/dasomel/openforge/blob/main/docs/development.md)

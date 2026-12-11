---
title: 변경 관리 및 영향 분석 표준
description: 변경 등급(Class A~D), 워크플로 전수 영향 분석, 고위험 변경을 위한 단기 Change Package 표준.
project: OpenForge
path: openforge/standards/change-management
order: 1021
lastModified: 2026-12-11
---

# 변경 관리 및 영향 분석 표준

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

OpenForge는 엔지니어링 변경을 소스 코드 변경이 아니라 **시스템 계약(contract)의 변경**으로 취급합니다. 의존성, 런타임, 빌드 명령, 개발 도구 변경은 애플리케이션 코드가 호환되더라도 CI/CD/릴리스 워크플로, 생성 산출물, 운영 절차를 바꿀 수 있습니다.

## 영향 분석과 워크플로 인벤토리

- 사소하지 않은 변경은 소스/빌드 명령, 패키지 매니저, 런타임/툴체인, 생성 파일, CI·CD·릴리스 워크플로, 컨테이너, 문서, 오프라인 자산, 보안 통제에 대한 영향을 검토합니다.
- 빌드나 툴체인 계약이 바뀌면 병합 전에 **모든 워크플로**에서 해당 명령·패키지 매니저·런타임을 검색합니다. 한 워크플로에 설치된 도구가 다른 워크플로에도 있다고 가정하지 않습니다.
- 영향받는 워크플로는 런타임/툴체인을 명시적으로 설치하거나 문서화된 reusable workflow로 상속하고, 비싼 작업 전에 버전을 확인합니다(`setup runtime → verify version → install → build/test/release`).
- 구현이 맞아도 소비 워크플로가 이전 계약에 의존하고 있다면 그 변경은 미완성입니다. 참고 사례는 빌드 명령이 Bun을 호출하도록 바뀌었지만 독립된 배포 워크플로에는 Bun이 설치되지 않았던 실패입니다.

## 변경 등급 (Change Classes)

| 등급 | 범위 | 요구 사항 |
|---|---|---|
| **Class A** | 문서 전용 | Issue/PR이 변경 기록이며 별도 Change Package 불필요 |
| **Class B** | 외부 빌드/릴리스 계약을 바꾸지 않는 내부 구현 | Issue에 acceptance criteria 명시. 복잡하거나 컴포넌트 경계를 넘거나 운영 위험이 크면 Change Package 사용 |
| **Class C** | 의존성/런타임/툴체인 | 영향 분석 필수, 넓은 구현 전에 Change Package 필수 |
| **Class D** | 릴리스/배포/보안 경계 | 영향 분석과 보안·릴리스 증거 필수, Change Package 필수. [Decision Management](/oss/openforge/standards/decision-management) 기준을 넘으면 ADR도 필요 |

## Change Package

Change Package는 구현 전에 의도, 요구사항, acceptance scenario, 검증 방법을 고정하는 **단기(short-lived) 변경 범위 계약**입니다([ADR-0015](/oss/openforge/adr)). 시스템 전체를 설명하는 두 번째 장기 명세가 아닙니다.

- 템플릿: `templates/change/CHANGE.md`, `templates/change/TASKS.md` (한국어 `-ko.md` 쌍 포함)
- 포함 항목: 문제·의도·범위·비목표, 안정적 식별자를 가진 테스트 가능한 요구사항, `Given / When / Then` 형식이 권장되는 acceptance scenario, 관련 ADR 또는 ADR 불필요 사유, 영향 매트릭스, 작업과 의존 관계, 검증 계획과 기대 증거, 사용자·운영에 영향이 있으면 rollout/rollback, 재사용 계약이 바뀌면 포트폴리오·downstream 영향
- **리뷰 게이트**: Class C/D는 책임 메인테이너가 Change Package를 리뷰·승인한 뒤 넓은 구현을 시작합니다. 탐색, 재현, 되돌릴 수 있는 프로토타입은 먼저 해도 되지만 최종 계약을 몰래 확정하거나 공유 환경을 변경하면 안 됩니다.
- **수명주기**: 완료 시 장기적 사실은 그것을 소유한 산출물로 옮깁니다. 동작과 불변식은 코드·테스트로, 현재 운영 계약은 표준 문서로, 장기적 근거는 ADR로, 측정 결과는 evidence 기록으로, 교차 프로젝트 상태는 portfolio로, 변경 이력은 Issue·PR·Git 이력으로 갑니다. 병합된 Issue/PR이 기본 아카이브이며, 영구 `changes/` 트리를 따로 두지 않습니다.

## 회귀 규칙

변경이 통합 실패를 드러내면 가능한 경우 결정론적 회귀 검사로 바꿉니다.

## 원문 및 권위 소스 (Canonical Source)

- [Change Management and Impact Analysis](https://github.com/dasomel/openforge/blob/main/docs/change-management.md)
- [Change Package 템플릿](https://github.com/dasomel/openforge/tree/main/templates/change)

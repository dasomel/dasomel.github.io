---
title: 의사결정 관리 표준
description: 장기적인 교차 프로젝트 결정을 ADR로 관리하는 기준 — 결정 계층, ADR 필요 기준, 대체 규칙, 리뷰 게이트와 주기적 감사.
project: OpenForge
path: openforge/standards/decision-management
order: 1049
lastModified: 2026-12-11
---

# 의사결정 관리 표준

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

OpenForge는 장기적인 교차 프로젝트 엔지니어링 결정을 1급 프로젝트 산출물로 관리합니다. 규범은 단순합니다. **재사용되는 OpenForge 기본값을 바꾸고 나중에 누군가 이유를 물을 가능성이 높다면, 병합 전에 ADR 필요 여부를 판단합니다.**

## 결정 계층

```text
Research / operating evidence
        ↓
Issue / proposal
        ↓
ADR — why this durable choice was made
        ↓
Standard — what the current rule is
        ↓
Template / CI / Policy — how it is reused or enforced
        ↓
Adoption record — where and when it was applied
        ↓
Feedback / new evidence
        └──────────────→ new decision when needed
```

## ADR 기준

ADR이 보통 필요한 경우: 여러 저장소용 기본값, 아키텍처나 추상화/계층 경계, 신뢰·접근·권한·신원·시크릿·릴리스 경계, 보안·공급망·호환성·릴리스·CI 복원력·에이전트 엔지니어링·디자인 시스템·거버넌스·저장소 정책 변경, 의미 있는 트레이드오프가 있는 대안 선택, 마이그레이션·호환성·하위 채택 의무 발생, 다시 검토될 가능성이 높은 규칙, 기존 결정 대체.

ADR이 보통 필요 없는 경우: 오타나 문구만 고치는 변경, 승인된 결정이 이미 정한 구현, 정책이나 계약 변화 없는 의존성 갱신, OpenForge 기본값으로 승격하지 않는 프로젝트 로컬 선택.

## 필수 연결

장기 결정은 이슈, PR, 채팅 기록, 커밋 메시지에만 존재해서는 안 됩니다(SHOULD NOT). ADR이 승인되면 영향받는 표준을 링크하고, 적절하면 템플릿/정책/CI를 갱신하고, 큰 하위 적용은 별도로 기록하고, 증거·연구·이슈·구현 기록을 연결하고, 사용자 대상 ADR은 영어 정식과 한국어 1급 문서를 유지합니다.

## 불변성과 대체

승인된 ADR은 이력 기록입니다. 현재 생각에 맞추려고 예전 근거를 고쳐 쓰지 않습니다. 결정이 실질적으로 바뀌면 새 ADR을 만들고, 무엇이 왜 바뀌었는지 설명하고, 이전 ADR을 `Superseded`로 표시하고, 서로 링크하고, 규범 표준과 채택 안내를 갱신합니다.

## 리뷰 게이트

사소하지 않은 OpenForge 변경에서 리뷰어는 다음을 확인합니다(SHOULD).

- ADR 기준을 넘는가? 넘는다면 ADR이 있고 연결되어 있는가?
- 표준이 과거 논의가 아니라 승인된 결정을 반영하는가?
- 결정론적 강제가 가능한 곳에서 템플릿/CI/정책으로 옮겨졌는가?
- 마이그레이션/채택 영향이 기록되었는가?
- 영어/한국어 결정 기록이 동기화되었는가?
- 기존 ADR을 대체하는가?

## 주기적 감사

근거는 있지만 ADR이 없는 표준, 표준에서 링크되지 않은 ADR, 구현이 표류한 승인 ADR, 중복되거나 모순되는 결정, 낡은 예외나 마이그레이션, 영어/한국어 드리프트를 주기적으로 감사합니다. 저장소의 결정 지도(`docs/decision-map.md`)는 ADR과 표준·강제 수단의 추적성을 보여주며, 현재는 ADR 0001–0012까지를 다룹니다. ADR 목록은 [ADR](/oss/openforge/adr) 페이지를 참고하세요.

## 원문 및 권위 소스 (Canonical Source)

- [Decision Management Standard](https://github.com/dasomel/openforge/blob/main/docs/decision-management.md)
- [Decision Map](https://github.com/dasomel/openforge/blob/main/docs/decision-map.md)

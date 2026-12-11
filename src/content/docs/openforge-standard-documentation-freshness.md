---
title: 문서 최신성 표준
description: 문서 최신성을 구현 증거의 일부로 다루는 기준 — 상태 용어, 문서 영향 리뷰 대상, 증거 요건, 블로그 동기화와 PR 계약.
project: OpenForge
path: openforge/standards/documentation-freshness
order: 1051
lastModified: 2026-12-11
---

# 문서 최신성 표준

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

OpenForge는 문서 최신성을 나중에 하는 게시 작업이 아니라 **구현 증거의 일부**로 다룹니다.

```text
implementation
  -> executable evidence
  -> documentation impact review
  -> user/operations/security docs update when required
  -> blog/project-story impact review
  -> merge / release
```

병합되었다고 계획된 동작을 구현된 것처럼 설명해도 된다는 뜻은 아닙니다. 사용자 대상 주장은 참조하는 main/release 상태에 실제로 존재하는 동작에 묶여 있어야 합니다.

## 상태 용어

- `planned` — 방향은 승인되었지만 구현되지 않음
- `experimental` — 평가용으로 구현되었고 지원 기대가 불안정함
- `implemented` — 참조한 main/release에 존재하고 적절한 실행 증거가 있음
- `deprecated` — 아직 있지만 제거/대체 예정

## 문서 영향 리뷰가 필요한 변경

사용자에게 보이는 기능·명령, 아키텍처·컴포넌트 소유·데이터 흐름, 인증·인가·RBAC·시크릿·보안 경계, 설정·Helm values·플래그·환경 변수·API·스키마, 지원 런타임/플랫폼/파일시스템/Kubernetes 버전, 설치·업그레이드·롤백·백업·복구·사고 절차, 외부에서 보이는 실패 모드, 메트릭이나 공개된 수치 주장을 바꿀 때입니다. 의존성만 올리거나 포맷만 바꾸거나 계약을 바꾸지 않는 내부 리팩터링은 보통 `none`으로 선언할 수 있습니다.

## 증거 요건

문서 주장은 구현 경로나 커밋된 설정, 자동/회귀 테스트, CI/빌드/패키지 증거, 주장이 요구하면 실제 통합/런타임 검증, 해당 시 릴리스 산출물·체크섬·SBOM·provenance, 동작을 보여주는 재현 가능한 명령 중 하나 이상을 가리키거나 그것으로 재현 가능해야 합니다. 실제 클러스터, 파일시스템, 브라우저, IdP, VM, 하드웨어, 외부 서비스에 의존하는 주장을 단위 테스트로 뒷받침하지 않습니다.

수치·버전 주장(테스트 수, 지원 버전, 사고, 호환성, 채택 지표)은 하나의 권위 소스를 두고, 생성된 화면이 그 소스를 소비하게 합니다. 중복이 불가피하면 결정론적 최신성 검사를 두거나 어느 사본이 권위인지 밝힙니다.

## 블로그·포트폴리오 동기화

`dasomel.github.io`의 프로젝트/문서/글은 **하위 표현 상태**이며, 구현의 권위 소스는 각 OSS 저장소입니다. 새 사용자 기능, 큰 아키텍처 변경, 운영/사고 교훈, 새 플랫폼 지원, 실질적 보안·공급망 개선, 실제 런타임 증거로 입증된 엔지니어링 교훈은 블로그 갱신 후보입니다. 블로그는 현재 동작과 로드맵/실험 상태를 구분하고, 가능하면 상위 프로젝트의 리비전이나 릴리스를 기록합니다. 이 포털 각 페이지 상단의 기준 버전 줄이 그 기록입니다.

## PR 계약

실질적인 PR은 다음에 답합니다.

- Documentation impact: `none`, `updated`, `follow-up-required`
- Blog / portfolio impact: `none`, `candidate`, `updated`
- 현재 상태 주장을 뒷받침하는 증거
- 의도적으로 남긴 낡은 문서와 추적 이슈

`follow-up-required`는 조용한 면제가 아니며, 같은 변경에서 갱신할 수 없는 이유와 추적 위치를 밝혀야 합니다. `templates/scripts/validate-doc-impact.py`와 `documentation-impact.example.json`이 이 계약의 기계 검증 형태입니다.

## 사람의 판단 경계

링크 검사기는 링크가 열리는지는 증명하지만 아키텍처 설명이 정확한지는 증명하지 못합니다. 그래서 결정론적 최신성 검사와 의미·사용성·아키텍처 일관성·운영 명확성에 대한 메인테이너 리뷰를 분리합니다.

## 포트폴리오 감사 스냅샷

포트폴리오 감사에서 `documentation_freshness: true`로 opt-in한 저장소는 `docs/IMPLEMENTATION-STATUS.md`에 다음 형태의 줄을 유지해야 합니다.

```text
Last verified: YYYY-MM-DD against `main`.
```

## 원문 및 권위 소스 (Canonical Source)

- [Documentation Freshness Standard](https://github.com/dasomel/openforge/blob/main/docs/documentation-freshness.md)

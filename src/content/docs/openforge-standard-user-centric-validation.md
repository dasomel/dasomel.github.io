---
title: 사용자 중심 검증
description: 자동 테스트와 초록 CI는 필요한 증거이지 사용자 관점 정합성의 충분한 증명이 아니다 — G0-G7 검증 게이트, fresh-user 검증, 독립적 기대값, 회귀 증거.
project: OpenForge
path: openforge/standards/user-centric-validation
order: 1055
lastModified: 2026-12-11
---

# 사용자 중심 검증

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

OpenForge는 자동 테스트와 초록 CI를 필요한 증거로 보지만, 사용자에게 보이는 동작이 맞다는 충분한 증명으로 보지 않습니다. 이 표준은 구현 속도가 실제 사용자 검증의 품질을 앞지르기 쉬운 AI 보조·에이전트 주도 OSS 개발을 대상으로 합니다.

## 원칙

"구현이 테스트를 통과하는가"만 묻지 않고, "새 사용자가 문서화된 공개 인터페이스로 의도한 동작을 실행해 독립적으로 정당화되는 결과를 얻는가"를 묻습니다. 피하려는 실패 패턴은 다음과 같습니다.

```text
implementation -> self-authored tests -> CI green -> real user -> failure
```

권장 흐름:

```text
implementation -> independent expected behavior -> normal automated tests
  -> clean user journey -> adversarial/failure-path checks -> regression evidence -> completion
```

## 검증 게이트

| 게이트 | 목적 | 일반적인 증거 |
| --- | --- | --- |
| G0 Build | 산출물을 만들 수 있음 | 빌드/패키지 출력 |
| G1 Static / Lint | 결정적 구조 검사 | lint, format, 타입/정적 분석 |
| G2 Unit | 로컬 로직이 명세대로 동작 | 단위 테스트 |
| G3 Integration | 컴포넌트 간 상호작용 | 통합 테스트 |
| G4 E2E | 경계를 넘는 시스템 동작 | 자동 E2E 테스트 |
| G5 Fresh User | 개발자 상태 없이 문서 워크플로가 동작 | 깨끗한 checkout/config/runtime 여정 |
| G6 Adversarial | 고위험 가정과 실패 경로 검증 | 경계, 비대칭, 무효 입력, 재시도/복구 |
| G7 Upgrade / Regression | 기존 지원 동작 유지 | 업그레이드 테스트, 사용자 관점 회귀 |

게이트를 합칠 수는 있지만, 사용자에게 보이는 변경에서 사용자 관점 검증을 조용히 빼면 안 됩니다. 관련이 있을 때 초록 CI는 G5-G7을 대신하지 못합니다.

## Fresh-user 검증

설치, 설정, 온보딩, CLI, UI, API, 인증, 스토리지, 네트워킹, 패키징, 업그레이드 변경은 개발자의 기존 상태에 의존하지 않는 환경에서 검증합니다. README와 Quick Start, 공개 설치/업그레이드 문서, CLI `--help`, 공개 API 계약, 사용자에게 보이는 UI 같은 공개 표면을 씁니다. 캐시된 이미지나 빌드 산출물, 이미 있는 namespace·CRD·DB, 기존 kubeconfig 컨텍스트, 숨은 환경 변수, 문서에 없는 개발자 자격 증명, 이전 설치 잔여물에 기대지 않습니다. 깨끗한 자동화가 비현실적이면 실행 가능한 재현 체크리스트와 환경 가정을 남깁니다.

## 독립적 기대값과 버그를 드러내는 입력

- 테스트 대상 구현 경로를 그대로 오라클로 쓰지 않고, 공개 계약이나 명세, 외부 참조, fresh-context 리뷰, 다른 모델/에이전트의 독립 리뷰에서 기대값을 얻습니다.
- 테스트 개수가 아니라 구별력을 추구합니다. 비대칭 입력, 경계 양쪽, 상태 전이와 순서 변화, 무효·부분 유효 입력, 재시도·타임아웃·취소·롤백·복구 경로, 여러 권한 역할을 고려합니다.

## 사용자 보고 결함

확인된 사용자 관점 버그는 지속되는 회귀 증거를 남깁니다.

```text
user-visible reproduction -> failing regression evidence -> minimal fix
  -> same evidence passes -> relevant regression suite
```

좁은 단위 테스트는 보완일 뿐, 설치·설정·통합·워크플로 경계를 넘은 실패의 사용자 관점 재현을 대체하지 않습니다. 이는 `.agents/behaviors/bug-fix-verification/BEHAVIOR.md`를 보완합니다.

## 완료 증거

실질적인 작업의 완료 노트에는 관련 게이트, 실제로 실행한 검사, 깨끗한 환경 사용 여부, 실행한 사용자 여정, 실행하지 않은 관련 게이트와 그 이유를 적습니다. 스스로 작성한 테스트가 통과했다는 이유만으로 사용자 관점 정합성을 주장하지 않습니다.

## 다운스트림 채택

다운스트림 저장소는 정책 전체를 복사하지 않고 `AGENTS.md`에서 이 표준을 참조할 수 있으며, 하네스가 지원하면 `.agents/behaviors/user-centric-validation/BEHAVIOR.md`를 함께 가져갈 수 있습니다. 이 표준은 특정 테스트 프레임워크, TDD, 퍼징 라이브러리, 정형 기법, 모델 제공자, 에이전트 하네스를 강제하지 않습니다.

## 원문 및 권위 소스 (Canonical Source)

- [User-Centric Validation Standard](https://github.com/dasomel/openforge/blob/main/docs/user-centric-validation.md) (영문만 제공)
- [user-centric-validation behavior](https://github.com/dasomel/openforge/blob/main/.agents/behaviors/user-centric-validation/BEHAVIOR.md)

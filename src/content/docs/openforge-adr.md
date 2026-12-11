---
title: 아키텍처 결정 기록 (ADR)
description: OpenForge ADR 0001–0016 목록, ADR이 필요한 기준, 상태 체계와 표준·채택 기록과의 관계.
project: OpenForge
path: openforge/adr
order: 1009
lastModified: 2026-12-11
---

# 아키텍처 결정 기록 (ADR)

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

OpenForge는 표준 저장소이므로 변경 하나가 여러 하위 OSS 프로젝트에 영향을 줍니다. 그래서 중요한 결정은 **현재 규칙이 무엇인지**뿐 아니라 **왜 선택했는지**, 어떤 대안을 기각했는지, 나중에 어떻게 안전하게 대체할 수 있는지를 남깁니다.

## ADR 목록

현재 16개 ADR이 모두 `Accepted` 상태입니다. 0001–0012는 이미 표준에 반영되어 있던 주요 공통 결정을 2026-08-27에 소급 기록한 것입니다.

| ADR | 결정 | 날짜 | 주요 표준 |
|---|---|---|---|
| [0001](https://github.com/dasomel/openforge/blob/main/docs/adr/0001-record-cross-project-decisions-ko.md) | 교차 프로젝트 결정을 ADR로 기록 | 2026-08-27 | 거버넌스, 변경 관리 |
| [0002](https://github.com/dasomel/openforge/blob/main/docs/adr/0002-english-canonical-korean-first-class-ko.md) | 영어 정식, 한국어 1급 번역 | 2026-08-27 | 문서화, i18n |
| [0003](https://github.com/dasomel/openforge/blob/main/docs/adr/0003-risk-based-oss-security-governance-ko.md) | OSS에 리스크 기반 보안·거버넌스 적용 | 2026-08-27 | 보안, 거버넌스, 예외 |
| [0004](https://github.com/dasomel/openforge/blob/main/docs/adr/0004-treat-ai-and-plugins-as-untrusted-input-ko.md) | AI 지침·플러그인을 신뢰할 수 없는 실행 입력으로 취급 | 2026-08-27 | AI 보안, 플러그인 공급망 |
| [0005](https://github.com/dasomel/openforge/blob/main/docs/adr/0005-require-workflow-impact-analysis-for-upgrades-ko.md) | 업그레이드에 워크플로 전수 영향 분석 요구 | 2026-08-27 | 변경 관리, 호환성 |
| [0006](https://github.com/dasomel/openforge/blob/main/docs/adr/0006-build-security-into-release-supply-chain-ko.md) | 보안·공급망 통제를 생명주기에 통합 | 2026-08-27 | CI, 릴리스, 공급망 |
| [0007](https://github.com/dasomel/openforge/blob/main/docs/adr/0007-design-system-standardizes-semantics-not-identity-ko.md) | UI 의미를 표준화하고 제품 정체성은 표준화하지 않음 | 2026-08-27 | 디자인 시스템 |
| [0008](https://github.com/dasomel/openforge/blob/main/docs/adr/0008-layer-agent-instructions-and-keep-root-context-small-ko.md) | 에이전트 지침을 계층화하고 루트 컨텍스트를 작게 유지 | 2026-08-27 | 에이전트 엔지니어링 |
| [0009](https://github.com/dasomel/openforge/blob/main/docs/adr/0009-evidence-first-agent-verification-and-convergence-ko.md) | 증거 우선 검증과 수렴 요구 | 2026-08-27 | 에이전트 엔지니어링 |
| [0010](https://github.com/dasomel/openforge/blob/main/docs/adr/0010-reusable-templates-are-adaptable-baselines-ko.md) | 재사용 템플릿은 조정 가능한 기준선 | 2026-08-27 | 템플릿, 저장소 표준 |
| [0011](https://github.com/dasomel/openforge/blob/main/docs/adr/0011-ci-resilience-must-not-encourage-security-bypass-ko.md) | CI 복원력이 맹목적 보안 우회를 유도해서는 안 됨 | 2026-08-27 | CI 복원력, CI 보안 |
| [0012](https://github.com/dasomel/openforge/blob/main/docs/adr/0012-document-and-time-bound-intentional-exceptions-ko.md) | 의도적 예외를 문서화하고 시한을 둠 | 2026-08-27 | 보안 예외, 거버넌스 |
| [0013](https://github.com/dasomel/openforge/blob/main/docs/adr/0013-bind-agent-authority-to-canonical-resolved-invocations-ko.md) | 에이전트 권한·승인·샌드박스·증거를 하나의 정규 해석 호출에 결속 | 2026-09-07 | 에이전트 실행 보안, AI 보안 |
| [0014](https://github.com/dasomel/openforge/blob/main/docs/adr/0014-standardize-kubernetes-zero-trust-security-baseline-ko.md) | 노출·호스트·워크로드·LSM·신원·egress에 걸친 계층형 Kubernetes Zero Trust 표준화 | 2026-09-09 | Kubernetes 보안, 보안 프로필 |
| [0015](https://github.com/dasomel/openforge/blob/main/docs/adr/0015-use-short-lived-change-packages-for-high-risk-work-ko.md) | 고위험 작업에 리스크 비례 단기 Change Package 사용 | 2026-09-18 | 변경 관리, 에이전트 엔지니어링, 템플릿 |
| [0016](https://github.com/dasomel/openforge/blob/main/docs/adr/0016-agent-skill-registry-ko.md) | 에이전트 스킬 레지스트리를 참조 카탈로그로 운영하고 MCP는 보류 | 2026-12-07 | 에이전트 스킬, 플러그인 공급망, 포트폴리오 거버넌스 |

## ADR이 필요한 경우

다음 중 하나에 해당하면 ADR을 만들거나 갱신합니다.

- 여러 저장소에 적용될 규칙을 바꿀 때
- 아키텍처, 보안, 공급망, 릴리스, 호환성, 에이전트 엔지니어링, 디자인 시스템, 거버넌스, 저장소 정책을 바꿀 때
- 신빙성 있는 대안을 의도적으로 기각할 때
- 신뢰/접근 경계를 넓히거나 좁힐 때
- 호환성이나 마이그레이션 의무가 생길 때
- 하위 저장소가 상속할 기본값을 바꿀 때
- 나중에 다시 검토할 가능성이 높아 역사적 근거가 필요할 때

오타 수정, 문구만 바꾸는 개선, 정책을 바꾸지 않는 일상적 의존성 갱신, 이미 승인된 ADR이 정한 구현 세부 사항에는 ADR을 만들지 않습니다.

## 상태

- `Proposed` — 논의 중, 아직 규범 아님
- `Accepted` — 현재 결정
- `Superseded` — 다른 ADR로 대체됨, 이력으로 보존
- `Deprecated` — 직접 대체 없이 더 이상 권장하지 않음
- `Rejected` — 검토했으나 의도적으로 채택하지 않음

승인된 ADR은 불변의 이력 기록입니다. 결정이 실질적으로 바뀌면 이전 ADR을 고쳐 쓰지 않고 새 ADR을 만들고 이전 것을 `Superseded`로 표시합니다.

## ADR 형식

상태와 날짜, 배경(Context), 결정, 검토한 대안, 근거, 결과와 트레이드오프, 영향받는 표준/템플릿/프로젝트, 해당 시 마이그레이션·채택 메모, 관련 이슈·채택 기록·대체 링크를 담습니다. 템플릿은 `templates/ADR.md`와 `templates/ADR-ko.md`이며, CI의 `adr-validation` job이 `validate-adrs.sh`로 형식을 검사합니다.

## 표준·채택 기록과의 관계

```text
ADR                     왜 그 결정이 존재하는가
  ↓
Standard                현재 규범 규칙
  ↓
Template / CI / Policy  규칙을 재사용하거나 강제
  ↓
Adoption record / Issue / PR  어디에 어떻게 적용했는가
```

자세한 판단 기준은 [의사결정 관리 표준](/oss/openforge/standards/decision-management)을 참고하세요.

## 원문 및 권위 소스 (Canonical Source)

- [OpenForge ADR index](https://github.com/dasomel/openforge/blob/main/docs/adr/README.md)

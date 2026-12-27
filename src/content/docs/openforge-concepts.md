---
title: 핵심 개념
description: OpenForge의 핵심 원칙, 엔지니어링 운영 모델, 증거 등급과 ADR 기반 의사결정 이력 구조.
project: OpenForge
path: openforge/concepts
order: 1001
lastModified: 2026-12-28
---

# 핵심 개념 (Concepts)

> 기준 버전: OpenForge main 43620b3 (2026-12-27) · 2026-12-28 확인

OpenForge는 저장소를 단순한 소스 보관소가 아니라 **엔지니어링 실행 컨텍스트**로 봅니다. 저장소의 엔지니어링 운영 모델 문서 표현으로는 "엔지니어링 의도를 재현 가능하고, 테스트 가능하고, 리뷰 가능하고, 복구 가능한 시스템으로 바꾸는 것"이 목표입니다.

## 표준·템플릿·레퍼런스

| 계층 | 목적 | 예시 |
|---|---|---|
| **[Standards](/oss/openforge/standards)** | 달성해야 할 엔지니어링 결과와 규칙 | 공급망 보안, 문서 최신성, 에이전트 실행 보안 |
| **[Templates](/oss/openforge/templates)** | 프로젝트에 맞게 조정하는 구현 시작점 (그대로 붙여 넣는 설정이 아님, ADR-0010) | `AGENTS.md`, Change Package, 워크플로, Kubernetes 보안 베이스라인 |
| **[Reference projects](/oss/openforge/reference)** | 실제 OSS 적용 사례와 측정 | Narwhal(Portal 포함), Beluga(Manager 포함), KubeMetal, kube-ready-box, nfs-quota-agent, ldapium, ClusterDeck, eGovFrame Launcher |

## 핵심 원칙

저장소 README의 Core Principles를 요약하면 다음과 같습니다.

1. 영어가 정식 프로젝트 언어이고 한국어는 1급 번역입니다. 사용자 대상 Markdown은 `<name>.md`와 `<name>-ko.md` 쌍을 따릅니다.
2. 프로젝트는 기본적으로 재현 가능하고, 문서화되고, 테스트 가능하고, 관측 가능하고, 접근성을 갖추고, 안전해야 합니다.
3. GitHub Issue와 PR이 기본 변경 관리 수단입니다. Class C/D와 복잡한 Class B 변경은 넓은 구현 전에 리뷰된 단기 Change Package를 사용합니다.
4. 아키텍처와 장기적인 교차 프로젝트 결정은 ADR로 기록하고, 승인된 ADR은 고쳐 쓰지 않고 대체(supersede)합니다.
5. CI가 병합 전에 품질을 검증하고, 보안·공급망 통제는 생명주기에 내장합니다.
6. 의존성 호환성만으로 최신 릴리스 즉시 채택을 정당화하지 않으며, 의존성/런타임/툴체인 변경은 워크플로 전수 영향 분석을 요구합니다.
7. AI 에이전트와 저장소 로컬 지침, 외부 플러그인·스킬은 잠재적으로 신뢰할 수 없는 실행 입력으로 다룹니다.
8. 보안 통제는 리스크 기반으로 설계해 1인 메인테이너 프로젝트에서도 현실적으로 유지합니다. CI 장애가 보안 게이트를 맹목적으로 우회하게 만들어서는 안 됩니다.
9. UI의 의미와 접근성은 공유하되 프로젝트의 개성, 밀도, 플랫폼 관례는 의도적으로 달라질 수 있습니다.
10. 기준에서의 의도적 이탈은 시한을 두고 문서화합니다.
11. 교차 프로젝트 완료는 증거 기반입니다. OpenForge가 코드 활동에서 추측하지 않고, 하위 저장소가 검증된 상태를 PR로 게시합니다.

## 엔지니어링 운영 모델

[운영 모델](https://github.com/dasomel/openforge/blob/main/docs/engineering-operating-model.md)은 개별 표준을 대체하지 않고, 기존 통제가 하나의 생명주기로 결합되는 방식을 설명합니다.

```text
Intent
  -> Constraints
  -> Repository Context / Instructions
  -> Human or Agent Implementation
  -> Executable Checks
  -> Evidence
  -> Human Review / Stewardship
  -> Release / Rollback
  -> Observe
  -> Learning Loop
```

- **의도를 명세로**: 목표, 범위와 비목표, 제약, 수용 기준, 리스크, 검증/증거 등급, 릴리스·롤백 영향을 리뷰 가능하게 만듭니다.
- **제약을 정책으로**: 선언적(가이드), 실행 가능(lint, 테스트, 스키마, policy-as-code, CI 게이트), 판단(아키텍처 일관성, 사용자 가치) 계층으로 나눕니다. 판단 규칙을 거짓 초록불 자동화로 바꾸지 않습니다.
- **구현은 권한이 아님**: 에이전트나 사람이 변경을 만들 수 있다고 거버넌스 권한이 넘어가지 않습니다. 호스트, 클러스터, 신원, 데이터를 바꾸는 도구는 [에이전트 실행 보안 계약](/oss/openforge/standards/agent-execution-security)을 따릅니다.
- **주장보다 증거**: "테스트 통과"는 증거에 대한 메타데이터일 뿐입니다. unit/stub/mock, integration, 실제 런타임, 정적 분석·정책, 빌드/패키지, SBOM/provenance/서명, 사후 상태 검증을 구분하고 낮은 등급으로 더 강한 속성을 주장하지 않습니다.
- **실패도 설계 대상**: 실패 조건, 부분/불확정 결과, timeout·재시도, 멱등성, 실패 증거, 롤백 경로, 수동 개입 지점을 정의합니다. 에이전트 워크플로에서 `partially succeeded`는 성공이나 깔끔한 실패와 같지 않습니다.
- **학습 루프는 사람이 통제**: 운영 결과와 피드백은 다음 의도나 표준으로 이어지지만, OpenForge가 프로젝트 목표를 자율적으로 재정의하지 않습니다.

### 운영 모델의 성숙도 단계

| 단계 | 의미 | 최소 강조점 |
|---|---|---|
| 0 | Repository | 소스, README, 라이선스 |
| 1 | Structured Project | 기여/보안 문서, 기본 CI |
| 2 | Automated Engineering | 빌드/테스트/린트/보안/릴리스 자동화 |
| 3 | Agent-Ready Repository | 간결한 지침, 명시적 경계, 결정론적 진입점 |
| 4 | Evidence-Driven Engineering | provenance, 런타임 증거, 롤백/복구, 실행 가능한 거버넌스 |
| 5 | Human-Governed Learning System | 운영 피드백과 개선 제안이 표준에 연결됨 |

5단계는 자율 저장소를 뜻하지 않으며, 사람의 책임과 승인 경계가 여전히 권위를 가집니다. 이 단계 구분은 CLI의 L0–L5 점수 등급과는 별개입니다([성숙도 평가 CLI](/oss/openforge/assessment) 참고).

## 의사결정 이력 구조

OpenForge는 장기적인 근거, 규범적 표준, 적용 이력을 분리합니다.

```text
ADR -> Standard -> Template / CI / Policy -> Adoption record / Issue / PR
```

자세한 내용은 [ADR](/oss/openforge/adr)과 [의사결정 관리 표준](/oss/openforge/standards/decision-management)을 참고하세요.

## 원문 및 권위 소스 (Canonical Source)

- [README — Core Principles](https://github.com/dasomel/openforge/blob/main/README.md)
- [Engineering Operating Model](https://github.com/dasomel/openforge/blob/main/docs/engineering-operating-model.md)
- [About OpenForge](https://github.com/dasomel/openforge/blob/main/docs/about.md)

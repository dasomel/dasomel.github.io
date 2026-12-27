---
title: 포트폴리오 감사 메트릭 카탈로그
description: audit-portfolio.py가 평가하는 38개 메트릭의 ID, 목표, 우선순위, 적용 조건과 점수·성숙도 계산, 메트릭 세트 버전.
project: OpenForge
path: openforge/reference/audit-metrics
order: 1060
lastModified: 2026-12-28
---

# 포트폴리오 감사 메트릭 카탈로그

> 기준 버전: OpenForge main 43620b3 (2026-12-27) · 2026-12-28 확인

`templates/scripts/audit-portfolio.py`가 포트폴리오 저장소마다 평가하는 메트릭 목록입니다. 기준 버전 코드에는 `METRIC_DEFINITIONS` 36개에 등록 모듈 `agent_behavior_metric.py`(AGENT-004)와 `agent_operational_metric.py`(AGENT-005)가 더해져 38개가 정의되어 있습니다. `portfolio/projects.json`과 커밋된 scorecard·감사 보고서는 이전 실행 기준인 35개를 표시합니다.

## 점수 계산

- 각 메트릭은 0, 1, 2 또는 `N/A`로 채점합니다. 모든 메트릭의 기본 가중치는 1입니다.
- 저장소 점수는 적용 가능한 메트릭의 (점수 × 가중치) 합을 (2 × 가중치) 합으로 나눈 백분율이며, `N/A`는 분모에서 빠집니다.
- 점수가 2 미만인 적용 메트릭은 gap이 되어 이슈 초안에 들어갑니다.

| 점수 | 성숙도 |
|---|---|
| 90% 이상 | Production-ready OSS foundation |
| 75% 이상 | Healthy / minor gaps |
| 60% 이상 | Developing / improvement recommended |
| 60% 미만 | Foundation work required |

로컬 경로가 없는 저장소는 `unavailable` 상태로 0점·모든 메트릭 `N/A`를 받습니다.

## 저장소 설정과 적용성

포트폴리오 설정의 저장소 항목은 적용성을 바꾸는 값을 가질 수 있습니다.

| 키 | 설정하지 않았을 때 | 영향 |
|---|---|---|
| `ui` (또는 `is_ui`) | `profile`이 `desktop`/`platform`이고 ID에 `portal`이 들어 있으면 참 | DESIGN-001/002, I18N-001 |
| `container` (또는 `has_container`) | `profile`이 `controller`/`platform`이면 참 | SEC-003 (Dockerfile·Containerfile이 있으면 설정과 무관하게 적용) |
| `env` (또는 `uses_env`) | `profile`이 `documentation`/`lab`이 아니면 참 | SEC-005 |
| `documentation_freshness` | 거짓 | DOC-010 (참일 때만 적용) |
| `agent_behaviors` | 미설정 | AGENT-004 (참인데 `.agents/behaviors/`가 없으면 0점) |
| `agent_evals` | 미설정 | AGENT-005 (참인데 `.agents/evals/`가 없으면 0점) |

## 메트릭 목록

| ID | 이름 | 목표 | 우선순위 | 관련 ADR | N/A 조건 |
|---|---|---|---|---|---|
| DOC-001 | 영어 README | 루트 `README.md` | P1 | ADR-0002 | - |
| DOC-002 | 한국어 README | 루트 `README-ko.md` | P1 | ADR-0002 | - |
| DOC-003 | 한국어 파일명 규칙 | `<name>-ko.md` 형식, 레거시 `_ko.md`·`.ko.md` 없음 | P2 | ADR-0002 | - |
| DOC-004 | 언어 쌍 문서 비율 | `docs/` 사용자 문서의 한국어 쌍 | P2 | ADR-0002 | `docs/` 문서 없음 |
| DOC-005 | 아키텍처 문서 | `docs/architecture*.md` 또는 `ARCHITECTURE.md` | P1 | ADR-0001 | - |
| DOC-006 | 개발 가이드 | `docs/development*.md`, `DEVELOPMENT.md`, `CONTRIBUTING.md` 중 하나 | P2 | ADR-0001 | - |
| DOC-007 | 릴리스 가이드·변경 이력 | `CHANGELOG.md`와 `RELEASING.md` | P1 | ADR-0006 | - |
| DOC-008 | 버전 인벤토리 | `VERSIONS.md` 또는 매니페스트의 버전 | P3 | ADR-0005 | - |
| DOC-009 | 교훈·실수 기록 | lessons/mistakes 로그 | P3 | ADR-0009 | - |
| DOC-010 | 문서 최신성 스냅샷 | 옵트인 저장소의 날짜 있는 `docs/IMPLEMENTATION-STATUS.md` | P2 | - | `documentation_freshness: true`가 아님 |
| ARCH-001 | ADR 프로세스 | 번호 붙은 ADR이 있는 `docs/adr/` 또는 `adr/` | P1 | ADR-0001 | - |
| ARCH-002 | ADR 언어 쌍 | 사용자용 ADR 100%의 `-ko.md` 쌍 | P1 | ADR-0002 | ADR 없음 |
| ARCH-003 | 의사결정 관리 표준·맵 | `docs/decision-management*.md` 또는 `docs/decision-map*.md` | P3 | ADR-0001 | - |
| ARCH-004 | DESIGN.md 계약 | 아키타입과 토큰 매핑을 선언한 `DESIGN.md` | P1 | ADR-0007 | - |
| GH-001 | PR 템플릿 | `.github/pull_request_template.md` | P2 | ADR-0003 | - |
| GH-002 | 이슈 템플릿 | `.github/ISSUE_TEMPLATE/` | P2 | ADR-0003 | - |
| GH-003 | 기여 가이드(이중 언어) | `CONTRIBUTING.md`와 `CONTRIBUTING-ko.md` | P2 | ADR-0002 | - |
| GH-004 | 행동 강령 | `CODE_OF_CONDUCT.md` | P2 | ADR-0003 | - |
| GH-005 | 라이선스 | 오픈소스 `LICENSE` | P0 | ADR-0003 | - |
| CI-001 | CI 워크플로 | `.github/workflows/*.yml` | P0 | ADR-0011 | - |
| CI-002 | CI 포맷·린트 | CI의 포맷·린트 검증 | P1 | ADR-0008 | - |
| CI-003 | CI 자동 테스트 | CI의 단위·통합 테스트 | P0 | ADR-0009 | - |
| CI-004 | CI 자동 빌드 | CI의 빌드·패키지 | P0 | ADR-0006 | - |
| CI-005 | CI 문서·ADR 검증 | CI의 마크다운 명명·ADR 쌍·문서 drift 검사 | P2 | ADR-0002 | - |
| CI-006 | CI 공급망·보안 게이트 | CI의 SBOM·공급망·정책 검사 | P0 | ADR-0006 | - |
| SEC-001 | 의존성 업데이트 자동화 | `.github/dependabot.yml` 또는 Renovate | P0 | ADR-0006 | - |
| SEC-002 | 보안 정책(이중 언어) | `SECURITY.md`와 `SECURITY-ko.md` | P0 | ADR-0003 | - |
| SEC-003 | 컨테이너 보안 스캔 | CI의 Trivy·Hadolint 등 컨테이너 스캐너 | P1 | ADR-0006 | 컨테이너 파일 없음(`container` 설정 거짓) |
| SEC-004 | 정적 코드 스캔/SAST | CI의 CodeQL·SAST 또는 정책 강제 | P1 | ADR-0003 | - |
| SEC-005 | .env.example 템플릿 | 플레이스홀더만 담은 `.env.example` | P1 | ADR-0003 | `env` 설정 거짓 |
| AGENT-001 | 에이전트 루트 계약 | 간결한 `AGENTS.md` 또는 `CLAUDE.md` | P1 | ADR-0008 | - |
| AGENT-002 | 계층형 지침 모델 | 루트 계약과 `CODING_STANDARDS.md` 분리 | P2 | ADR-0008 | - |
| AGENT-003 | 증거·수렴 규칙 | A/B/C 중단 조건과 버그 재현 요구 | P1 | ADR-0009 | - |
| AGENT-004 | 에이전트 행동 명세 프로필 | `.agents/behaviors/*/BEHAVIOR.md` frontmatter·디렉터리 이름 일치 | P2 | ADR-0009 | `agent_behaviors: false`, 또는 미설정이면서 `.agents/behaviors/` 없음 |
| AGENT-005 | 운영 에이전트 평가 프로필 | strict trace, 신뢰 baseline, 실검증 결합, 회귀 게이트, CI 연결 | P2 | ADR-0009 | `agent_evals: false`, 또는 미설정이면서 `.agents/evals/` 없음 |
| DESIGN-001 | 제품 아키타입 선언 | `DESIGN.md`의 OpenForge 아키타입 선언 | P1 | ADR-0007 | 비 UI 저장소이고 `DESIGN.md` 없음 |
| DESIGN-002 | 시맨틱 토큰 매핑 | `DESIGN.md`의 시맨틱 토큰 매핑 | P2 | ADR-0007 | 비 UI 저장소이고 `DESIGN.md` 없음 |
| I18N-001 | UI i18n(en-US·ko-KR) | UI의 en-US·ko-KR 로케일 리소스 | P2 | ADR-0002 | 비 UI 저장소 |

AGENT-005는 `.agents/evals/`에 `evaluate.py`, `gate.py`, `baseline.eval.json`, 검증 결합 스크립트(`bind-verification.py` 또는 `bind-agent-verification.py`)와 `traces/*.json` 하나 이상이 있어야 합니다. 그중 `consistencyMode=strict` trace에 검증 상태·타입 증거·완료 주장·task outcome이 있고, CI가 검증 결합과 회귀 게이트를 연결해야 2점입니다. 타입 있는 증거 접두사는 `ci:`, `test:`, `runtime:`, `artifact:`, `policy:`입니다. 세부 운영 계약은 [에이전트 평가 표준](/oss/openforge/standards/agent-evaluation)을 참고하세요.

## 메트릭 세트 버전

감사 보고서는 `metricSetVersion`과 `metricSetChange`를 기록합니다. 기준 이후 단계는 모두 옵트인 메트릭만 더하는 additive 변경입니다.

| 버전 | 추가 메트릭 |
|---|---|
| `2026.08` | 기준 세트 |
| `2026.09` | AGENT-004 |
| `2026.10` | AGENT-005 |
| `2026.11` (현재) | DOC-010 |

`--baseline`으로 이전 보고서와 비교할 때 버전이 같으면 `compatible`, baseline 버전이 이력에 있는 이전 버전이면 `additive-compatible`로 보고 추가 메트릭 목록을 경고로 남깁니다(추가 메트릭이 `N/A`인 저장소는 점수를 그대로 비교할 수 있음). 그 밖의 버전 차이는 `incompatible`입니다.

관련 페이지: [스크립트 레퍼런스](/oss/openforge/reference/scripts), [포트폴리오 컨트롤 플레인](/oss/openforge/portfolio), [레퍼런스 구현 메트릭](/oss/openforge/reference/metrics)

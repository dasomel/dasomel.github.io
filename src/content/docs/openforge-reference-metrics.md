---
title: 레퍼런스 구현 메트릭
description: dasomel OSS 저장소에서 도출한 저장소 성숙도 매트릭스, 2/1/0/N/A 채점과 해석, 자동화된 포트폴리오 준수 감사.
project: OpenForge
path: openforge/reference/metrics
order: 1030
lastModified: 2026-12-27
---

# 레퍼런스 구현 메트릭 (Reference Metrics)

> 기준 버전: OpenForge main 3bd605d (2026-12-22) · 2026-12-27 확인

이 메트릭은 기존 dasomel OSS 저장소에서 쓰이는 패턴을 바탕으로 만든 가벼운 성숙도 점검표입니다. **필수 보편 기준이 아니라 레퍼런스 목표**이며, 해당되지 않는 항목은 N/A로 표시하고 의도적 이탈은 ADR로 기록합니다.

## 저장소 성숙도 매트릭스

| 영역 | 메트릭 | 목표 | 확인할 증거 |
|---|---|---|---|
| 문서화 | 영문 README | 1 | `README.md` |
| 문서화 | 한국어 README | 1 | `README-ko.md` |
| 문서화 | 언어 쌍 문서 | 해당 문서 100% | CI/문서 감사 |
| 문서화 | 아키텍처 문서 | 1 | `docs/architecture*.md` |
| 문서화 | 개발 가이드 | 1 | `docs/development*.md` |
| 문서화 | 릴리스 가이드 | 1 | `RELEASING*.md` |
| 문서화 | 버전 인벤토리 | 플랫폼 프로젝트 1 | `VERSIONS.md` |
| 문서화 | 교훈/실수 기록 | 권장 | `lessons-log*.md` / `mistakes-log*.md` |
| 문서화 | 최신성 스냅샷 | 1 (opt-in) | `docs/IMPLEMENTATION-STATUS.md` |
| 아키텍처 | ADR 프로세스 | 1 | `docs/adr/` |
| 아키텍처 | 의사결정 관리 표준 | 다중 프로젝트 표준에 권장 | `docs/decision-management*.md` |
| 아키텍처 | ADR 영/한 쌍 | 사용자 대상 ADR 100% | ADR CI 검증 |
| 아키텍처 | 결정 지도/추적성 | 표준 저장소에 권장 | `docs/decision-map*.md` |
| GitHub | PR 템플릿 | 1 | `.github/pull_request_template.md` |
| GitHub | 버그 템플릿 | 1 | `.github/ISSUE_TEMPLATE/` |
| GitHub | 기능 템플릿 | 1 | `.github/ISSUE_TEMPLATE/` |
| GitHub | 아키텍처 템플릿 | 권장 | `.github/ISSUE_TEMPLATE/` |
| CI | 자동화된 CI | 1 | `.github/workflows/` |
| CI | 포맷 검사 | 1 | workflow |
| CI | 테스트 | 1 | workflow |
| CI | 빌드 | 1 | workflow |
| CI | 문서 검증 | 권장 | workflow |
| CI | ADR 쌍/인덱스 검증 | 이중 언어 ADR이면 권장 | `validate-adrs.sh` |
| 보안 | 의존성 업데이트 자동화 | 1 | `.github/dependabot.yml` |
| 보안 | 컨테이너 스캔 | 컨테이너가 있으면 필수 | CI |
| 보안 | 코드 스캔 | 권장 | CI |
| 보안 | Scorecard/공급망 검사 | 공개 OSS에 권장 | workflow |
| 보안 | 보안 정책 | 1 | `SECURITY*.md` |
| 개발 | 포매터 | 언어당 1 | tooling matrix |
| 개발 | Go 포매터 | `gofumpt` | `gofumpt` check |
| 개발 | Go 정적 분석 | `go vet` + 권장 분석기 | CI |
| 개발 | 테스트 명령 | 문서화된 명령 1 | `make test` 등 |
| 개발 | 통합 태스크 러너 | 권장 | `Makefile` |
| 개발 | 코드 그래프 | 복잡한 코드베이스에 권장 | 생성 그래프 |
| 개발 | AI 에이전트 지침 | 권장 | `AGENTS.md`, `CLAUDE.md` |
| 릴리스 | 변경 이력 | 1 | `CHANGELOG.md` |
| 릴리스 | 버전 정책 | 1 | `VERSION*` / release docs |
| 릴리스 | 릴리스 워크플로 | 권장 | `.github/workflows/` |
| 릴리스 | 산출물 검증 | 권장 | digest/SBOM/provenance |
| 설정 | `.env.example` | 환경 설정이 있으면 필수 | `.env.example` |
| 현지화 | UI i18n | UI 프로젝트 필수 | locale resources |
| 현지화 | `en-US` | 1 | locale resources |
| 현지화 | `ko-KR` | 1 | locale resources |

## 채점

해당되는 각 메트릭을 다음과 같이 채점하고, 해당 메트릭만으로 비율을 계산합니다.

- **2** — 구현되어 있고 가능한 곳은 자동화됨
- **1** — 수동 또는 부분 구현
- **0** — 없음
- **N/A** — 해당 없음

| 점수 | 해석 |
|---:|---|
| 90–100% | Production-ready OSS 기반 |
| 75–89% | 양호 / 작은 격차 |
| 60–74% | 발전 중 / 개선 권장 |
| 60% 미만 | 기반 작업 필요 |

## 레퍼런스 저장소

원문은 openforge(교차 프로젝트 ADR 거버넌스), narwhal(플랫폼 아키텍처, 버전, 교훈 기록), nfs-quota-agent(이중 언어 문서), kube-ready-box(이중 언어 README, AI/스킬 지침), kubemetal(Makefile, 릴리스 워크플로, 실수 기록), ldapium(보안/릴리스 파일, `.env.example`, Scorecard 지향 검사), clusterdeck(전용 아키텍처 문서와 ADR), dasomel.github.io(UI 로케일 리소스와 ADR)를 레퍼런스로 듭니다. 아키텍처 문서 목표의 레퍼런스는 ClusterDeck·nfs-quota-agent, ADR 프로세스는 OpenForge·KubeMetal이며, UI i18n 항목은 dasomel.github.io 관행과 OpenForge i18n 표준을 근거로 합니다.

## 사용 방법

1. OpenForge 프로젝트 기반을 복사합니다.
2. 이 체크리스트를 실행해 각 메트릭을 `2`, `1`, `0`, `N/A`로 표시합니다.
3. 해당되는 `0` 항목마다 이슈를 만듭니다.
4. 의도적 이탈은 ADR로 기록합니다.
5. 공유 기본값은 ADR → Standard → enforcement → adoption evidence로 연결합니다.
6. 첫 안정 릴리스 전에 다시 점검합니다.

## 자동화된 포트폴리오 준수 감사

`templates/scripts/audit-portfolio.py`는 포트폴리오 저장소를 감사해 scorecard와 GitHub 이슈 manifest를 생성합니다. 기준 버전 코드는 AGENT, ARCH, CI, DOC, GH, SEC, DESIGN, I18N 계열의 38개 메트릭 ID를 정의하며(대시보드·scorecard는 이전 실행 기준 35개), 전체 목록과 점수 계산은 [포트폴리오 감사 메트릭 카탈로그](/oss/openforge/reference/audit-metrics)에 있습니다.

```bash
python3 templates/scripts/audit-portfolio.py
python3 templates/scripts/audit-portfolio.py --repo /path/to/repo
```

저장소의 `docs/portfolio-scorecard.md`는 특정 시점의 스냅샷이며, 대시보드의 채택률(`portfolio/projects.json` 기준 61.6%, 목표 70%)과는 별도 수치입니다. 자세한 흐름은 [포트폴리오 컨트롤 플레인](/oss/openforge/portfolio)을 참고하세요.

## 원문 및 권위 소스 (Canonical Source)

- [Reference Implementation Metrics](https://github.com/dasomel/openforge/blob/main/docs/reference-metrics.md)
- [Portfolio Scorecard](https://github.com/dasomel/openforge/blob/main/docs/portfolio-scorecard.md)

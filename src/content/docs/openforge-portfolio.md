---
title: 포트폴리오 컨트롤 플레인
description: 하위 저장소가 PR로 게시한 검증 상태를 공식 포트폴리오 상태로 만드는 OpenForge 레지스트리, 생명주기, 관계 그래프, 유지보수·외부 기여·보안 준비도 데이터.
project: OpenForge
path: openforge/portfolio
order: 1041
lastModified: 2026-12-27
---

# 포트폴리오 컨트롤 플레인

> 기준 버전: OpenForge main a192156 (2026-12-27) · 2026-12-27 확인

OpenForge는 OSS 포트폴리오의 엔지니어링 상태를 **리뷰 가능하고 증거에 기반한 컨트롤 플레인**으로 관리합니다. 각 저장소는 자신의 구현에 대한 권위 소스로 남고, OpenForge는 상태 업데이트가 리뷰·병합된 뒤의 **공식 교차 프로젝트 상태**를 기록합니다.

## 상태 흐름

```text
Downstream repository
  implementation + tests + runtime/security evidence
            ↓
openforge-project-status/v1
            ↓
OpenForge status PR
            ↓
registry / identity / transition / evidence / impact validation
            ↓
merge = official portfolio state
            ↓
dashboard / dependency graph / site data
```

하위 저장소의 코드 병합이 곧 기능 완료는 아닙니다. 해당 기능에 필요한 증거 등급이 통과한 뒤에 상태를 게시합니다. 스키마는 저장소가 실제로 가진 증거를 보고하도록 허용하며, 초록색 상태를 얻으려고 더 강한 증거 등급을 지어내서는 안 됩니다. 하위 저장소는 `templates/workflows/publish-openforge-status.yml`로 상태 PR을 열거나, OpenForge의 재사용 워크플로 `publish-project-status.yml`을 호출할 수 있습니다(입력과 필요한 토큰은 [워크플로·자동화 레퍼런스](/oss/openforge/reference/workflows)). 재사용 워크플로는 프로젝트별로 열린 자동화 PR 하나를 갱신합니다. 반영 단계의 `apply-portfolio-status.py`는 `evidence.ci`가 pass가 아닌 payload를 기본적으로 거부합니다.

## 생명주기

```text
planned → designing → implementing → verifying → implemented → adopted
```

추가 상태로 `maintenance`(기능 개발이 주 모드가 아니지만 유지보수 지속), `blocked`(검증된 차단 요인), `deprecated`(이력으로만 유지)가 있습니다. `implemented`는 저장소가 자기 경계에서 기능을 구현·검증했다는 뜻이고, `adopted`는 공유 OpenForge 표준이나 기능이 포트폴리오 수준 채택을 주장할 만큼 통합되었다는 뜻입니다.

## 권위 파일 (`portfolio/`)

| 파일 | 역할 |
|---|---|
| `projects.json` | 프로젝트 레지스트리와 개발 상태 (`openforge-portfolio/v1`) |
| `relationships.json` | 교차 프로젝트 관계와 영향 간선 |
| `milestones.json` | 포트폴리오 마일스톤과 허용 상태 |
| `status.schema.json` | 하위 저장소 상태 게시 계약 |
| `dashboard.json` | 생성된 대시보드 데이터 (`openforge-dashboard/v1`) |
| `maintenance.json` | 유지보수 소유자, 전략적 역할, 영향 범위, 출구 경로 |
| `capability-ownership.json` | 기능 소유 관계 |
| `version-matrix.json` | 저장소별 버전·Kubernetes 지원 범위·격차 색인 ([업그레이드 표준](/oss/openforge/standards/upgrade-compatibility)) |
| `agent-audit.json` | 저장소별 에이전트 엔지니어링 감사 결과와 스킬 인벤토리 |
| `skill-catalog.json` | 에이전트 스킬 참조 카탈로그 ([에이전트 스킬](/oss/openforge/standards/agent-skills)) |
| `external-contributions.json` | 외부 기여자의 공개 토론·기여 기록 |
| `security-readiness/` | 저장소별 보안 준비도 증거 ([보안 준비도 증거](/oss/openforge/standards/security-readiness-evidence)) |
| `legacy-evidence-catalog.json`, `research-evidence-scope.json` | 연구·레거시 증거 ([연구 증거](/oss/openforge/standards/research-evidence)) |

생성된 대시보드와 다이어그램은 표현 계층이며 독립적인 권위 소스가 되어서는 안 됩니다. 이 블로그의 `/oss` 포트폴리오 페이지는 `dashboard.json`을 주기적으로 가져와 렌더링하므로, `openforge-dashboard/v1`과 `projects[]` 형태는 두 저장소 사이의 호환성 계약입니다.

## 현재 레지스트리 요약

`projects.json`(updated_at 2026-12-27)에는 OpenForge, Narwhal, KubeMetal, Beluga, kube-ready-box, nfs-quota-agent, ldapium, ClusterDeck, eGovFrame Launcher, Siqoq, CKA Lab, dasomel.github.io, Kairos, OSS Agent Toolkit 14개 프로젝트가 등록되어 있습니다. 2026-10-15에 Beluga Manager는 Beluga로, Narwhal Portal은 Narwhal로 통합되었습니다. 포트폴리오 요약 값은 다음과 같습니다.

| 항목 | 값 |
|---|---|
| 표준 메트릭 수 | 35 |
| 표준 성숙도 | 96.9% |
| 채택률 / 목표 | 61.6% / 70.0% |
| ADR 수 | 16 |

이 점수는 **표준 준수 증거**이지 제품 품질이나 인기도가 아닙니다.

## 생성 뷰와 증거 최신성

`generate-portfolio.py`는 레지스트리에서 `docs/portfolio-dashboard.md`, `docs/portfolio-architecture.md`(관계 Mermaid 그래프), `docs/portfolio-impact.md`(영향 순위와 표준별 영향 범위)를 생성하고, CI는 `--check`로 생성물이 낡지 않았는지 확인합니다. 영향 순위의 점수는 관계 간선의 영향도(high 3, medium 2, low 1)를 양 끝 프로젝트에 더한 조정 지표이며 제품 품질 점수가 아닙니다.

`--check-freshness`는 상태와 보안 준비도 증거의 관측일이 90일을 넘으면 낡은 것으로 보고 실패하고, 만료 14일 전부터는 경고만 냅니다. 이 검사는 매주 예약 워크플로로도 돌며, PR CI에서는 경고 전용입니다.

레지스트리와 온톨로지에서 생성한 읽기용 위키는 저장소 `wiki/`에 있습니다. 프로젝트 상태 게시 PR은 위키도 함께 다시 생성합니다([온톨로지](/oss/openforge/ontology)).

## 기능 소유권

`portfolio/capability-ownership.json`은 공유 기능마다 구현 소유자를 하나로 둡니다. 소유한 기능이 필요한 프로젝트는 다시 구현하지 않고 통합·어댑터·소비자 계약 이슈를 만들며, Portal·Manager는 제어 화면을 소유할 뿐 하부 플랫폼 기능을 소유하지 않습니다.

| 기능 | 소유자 |
|---|---|
| 포트폴리오 엔지니어링 거버넌스 | OpenForge |
| Kubernetes 플랫폼 컨트롤 플레인 | Narwhal |
| 데이터 플랫폼 / 레이크하우스 | Beluga |
| 로컬 / 엣지 AI 런타임 | KubeMetal |
| 노드 런타임 기반 | kube-ready-box |
| 디렉터리 신원 데이터 플레인 | ldapium |
| 파일시스템 quota 강제 | nfs-quota-agent |
| 로컬 Kubernetes 운영 클라이언트 | ClusterDeck |
| eGovFrame 개발자 도구 | eGovFrame Launcher |
| 물리 / 엣지 AI 실험 | Siqoq |

## 유지보수와 외부 기여

- **유지보수 인텔리전스**: 구현 완료를 유지보수 생명주기의 시작으로 봅니다. 각 프로젝트는 영향 범위, 유지보수 소유자, 전략적 역할(differentiator, enabler, utility, experiment, temporary-gap), 출구 경로에 답합니다.
- **외부 기여 레지스트리**: 저장소 소유자·메인테이너·봇이 아닌 계정의 공개 GitHub 토론과 기여를 기록합니다. 스레드에서 확인되지 않는 계정은 기록하지 않으며, 품질 평가나 채택 약속이 아닌 관심과 기여 인정의 기록입니다.

## 원문 및 권위 소스 (Canonical Source)

- [Portfolio Governance](https://github.com/dasomel/openforge/blob/main/docs/portfolio-governance.md)
- [Portfolio Dashboard](https://github.com/dasomel/openforge/blob/main/docs/portfolio-dashboard.md)
- [Portfolio Maintenance](https://github.com/dasomel/openforge/blob/main/docs/portfolio-maintenance.md)
- [External Contributions Registry](https://github.com/dasomel/openforge/blob/main/docs/external-contributions.md)
- [`portfolio/`](https://github.com/dasomel/openforge/tree/main/portfolio)

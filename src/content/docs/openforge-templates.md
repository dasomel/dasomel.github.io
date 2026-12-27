---
title: 템플릿 카탈로그
description: OpenForge templates/ 디렉터리의 실제 구조와 프로젝트 계약, 워크플로, 스크립트, 운영 베이스라인 템플릿 안내.
project: OpenForge
path: openforge/templates
order: 1004
lastModified: 2026-12-28
---

# 템플릿 카탈로그 (Templates)

> 기준 버전: OpenForge main 43620b3 (2026-12-27) · 2026-12-28 확인

템플릿은 의도적으로 **보수적인 시작점**입니다. 버전, 권한, 경로, 명령, 도메인, 이미지, 신원, 생태계별 통제를 프로젝트에 맞게 조정해야 하며, 범용 drop-in 설정으로 다루지 않습니다([ADR-0010](https://github.com/dasomel/openforge/blob/main/docs/adr/0010-reusable-templates-are-adaptable-baselines.md)).

## 디렉터리 구조

```text
templates/
├── AGENTS.md / BEHAVIOR.md / CLAUDE.md / SKILL.md
├── CODING_STANDARDS.md / DESIGN.md
├── ADR.md / ADR-ko.md
├── agent-skill-verification.json / documentation-impact.example.json / portfolio.example.yml
├── change/          # Change Package: CHANGE.md, TASKS.md (+ -ko)
├── agent-eval/      # trace 예시, baseline eval, risk policy, harness dataset
├── github/          # PR 템플릿, CODEOWNERS 보안 샘플, agent-contract-gate, 병합 브랜치 정리
├── workflows/       # ci, supply-chain, sbom, release-security, publish-openforge-status, research-evidence-backfill
├── scripts/         # 감사·검증·증거 스크립트
├── policy/          # dependency-policy, plugin-intake-policy
├── container/       # Dockerfile 베이스라인
├── kubernetes/      # base/, bootstrap/, security/
├── gitops/          # Argo CD Application
├── identity/        # OIDC / SSO 계약
├── observability/   # OpenTelemetry 베이스라인
├── backup/          # 백업/복구 런북
├── offline/         # 에어갭 번들 매니페스트, 신뢰 플러그인 카탈로그
├── documentation/   # OSS 문서 포털 blueprint
├── design/          # README 템플릿, 랜딩 페이지, 아키텍처, 상태, 디자인 토큰
├── go/              # Go Makefile
└── portfolio/       # openforge-project-status 예시
```

## 프로젝트 수준 계약

- `AGENTS.md` — 간결한 에이전트 실행 계약. `CLAUDE.md`는 얇은 어댑터, `BEHAVIOR.md`/`SKILL.md`는 행동·스킬 정의 양식입니다([에이전트 엔지니어링](/oss/openforge/standards/agent-engineering)).
- `CODING_STANDARDS.md` — 상세 코딩/리뷰 규칙
- `DESIGN.md` — 프로젝트 디자인 시스템 계약([디자인 시스템](/oss/openforge/standards/design-system))
- `ADR.md` / `ADR-ko.md` — 영어 정식 ADR과 한국어 쌍
- `change/CHANGE.md`, `change/TASKS.md` — Class C/D와 복잡한 Class B 작업의 단기 Change Package([변경 관리](/oss/openforge/standards/change-management))
- `agent-skill-verification.json` — 스킬 검증 기록 예시(`openforge-agent-skill-verification/v1`): 새 세션 여부, 에이전트 런타임, happy path·edge case 시나리오와 증거, 결정론적 검사 명령과 결과, 런타임 증거
- `documentation-impact.example.json` — 변경의 문서/블로그 영향 선언 예시(`validate-doc-impact.py`로 검증, [문서 최신성](/oss/openforge/standards/documentation-freshness))
- `portfolio.example.yml` — `audit-portfolio.py --config`가 읽는 포트폴리오 설정(`openforge-portfolio/v1`). 저장소마다 `id`, `repository`, `path`, `category`, `archetype`, `profile`, `ui`, `container`, `env`를 적고 `workspaceRoot` 기준으로 경로를 풉니다.

## 에이전트 평가 템플릿 (`agent-eval/`)

| 파일 | 내용 |
|---|---|
| `trace.example.json` | `openforge-agent-trace/v1` trace 예시 |
| `baseline.eval.json` | 신뢰 baseline 예시(`openforge-agent-eval/v1`, 행동별 결과와 요약) |
| `risk-policy.json` | `openforge-agent-risk-policy/v1` 경로별 리스크 정책. 기본 `low`, `high`에서 trace 필요, 워크플로·`templates/scripts/`·`templates/agent-eval/`·`.agents/`는 high, `docs/agent-*.md`는 medium |
| `traces/` | 저장소 자체의 운영 trace(`2026-08-risk-based-trace-gate.json`) |
| `harness-dataset.example.json` | 실험적 harness 데이터셋 예시(`openforge-agent-harness-dataset/v1`) |
| `portfolio.pilots.yml` | AGENT-005 파일럿 포트폴리오 설정(Narwhal, KubeMetal, nfs-quota-agent) |

사용법은 [에이전트 행동 평가](/oss/openforge/standards/agent-evaluation)를 참고하세요.

## GitHub와 워크플로

- `github/pull_request_template.md`, `github/CODEOWNERS.security-sample`
- `github/agent-contract-gate.yml` — 에이전트 계약 검증 게이트
- `github/cleanup-merged-branch.yml` — 병합된 브랜치 정리([브랜치 보호 및 정리](/oss/openforge/standards/branch-protection))
- `workflows/ci.yml`, `supply-chain.yml`, `sbom.yml`, `release-security.yml`
- `workflows/publish-openforge-status.yml` — 하위 저장소가 검증 상태를 OpenForge에 PR로 게시([포트폴리오](/oss/openforge/portfolio))
- `workflows/research-evidence-backfill.yml` — 연구 증거 보강

이슈 템플릿은 `templates/github/`에 포함되어 있지 않습니다.

## 스크립트 (`templates/scripts/`)

| 분류 | 예 |
|---|---|
| 공급망·툴체인 | `verify-supply-chain.sh`, `verify-toolchain.sh`, `check-mutable-inputs.py` |
| 브랜치 보호 | `plan-branch-protection.sh`, `check-branch-protection.sh` |
| ADR·문서 | `validate-adrs.sh`, `validate-doc-impact.py` |
| 포트폴리오 | `audit-portfolio.py`, `generate-portfolio.py`, `apply-portfolio-status.py`, `validate-portfolio-maintenance.py`, `validate-external-contributions.py`, `check-version-matrix.py` |
| 에이전트 계약 감사 | `audit-agent-engineering.py`, `audit-agent-skills.py`, `audit-instruction-debt.py`, `swallowed_failure_detector.py`, `generate-agent-audit-matrix.py`, `validate-behaviors.sh`, `audit-agent-behaviors.py`(폐기 예정 호환 진입점) |
| 에이전트 trace·평가 | `record-agent-event.py`, `evaluate-agent-trace.py`, `compare-agent-evals.py`, `agent-eval-gate.py`, `bind-agent-verification.py`, `check-agent-trace-requirement.py`, `check-agent-trace-evidence.py`, `compare-agent-harness-runs.py`, `agent_behavior_metric.py`·`agent_operational_metric.py`(감사 엔진용 모듈) |
| 스킬 | `skill-install.py`, `validate-skill-catalog.py` |
| 보안·연구 증거 | `validate-security-readiness.py`, `import-scorecard.py`, `inventory-legacy-evidence.py`, `check-research-evidence.py`, `record-evidence.py`, `backfill-actions-evidence.py` |

스크립트별 인자와 동작은 [스크립트 레퍼런스](/oss/openforge/reference/scripts)에 있습니다.

## 운영 베이스라인

- `container/Dockerfile` — non-root 사용자(UID 10001), production 전 base image digest 고정 안내
- `kubernetes/base/` — Deployment, ServiceAccount, Service, Ingress, NetworkPolicy, PodDisruptionBudget, Kustomization
- `kubernetes/bootstrap/README.md` — 배포판 중립 클러스터 부트스트랩 체크리스트
- `kubernetes/security/` — Zero Trust 프로필 예시, Pod Security·default-deny 베이스라인, 선택적 Istio Ambient STRICT 매핑, 읽기 전용 호스트 점검 스크립트([Kubernetes Zero Trust](/oss/openforge/standards/kubernetes-zero-trust))
- `gitops/argocd-application.yaml`, `identity/oidc-sso.md`, `observability/otel-baseline.yml`, `backup/restore-runbook.md`, `offline/bundle-manifest.yml`

## 디자인·문서·언어별 템플릿

- `design/README-template.md` — README 골격
- `design/project-landing.html`, `design/project-landing.css` — 프로젝트 랜딩 페이지 시작점
- `design/design-tokens.css` — `--of-bg`, `--of-surface`, `--of-text`, `--of-muted`, `--of-border`, `--of-accent`, `--of-radius` 같은 `--of-*` CSS 변수
- `design/architecture.md` — 아키텍처 문서 양식, `design/status.md` — 현재 릴리스(버전, 날짜, alpha/beta/stable/maintenance)와 기능 매트릭스(기능, 상태, 검증, 비고) 양식
- `documentation/blueprint.md`(+ `-ko`) — OSS 문서 포털 blueprint([아키텍처 블루프린트](/oss/openforge/blueprints))
- `go/Makefile` — `fmt`(`gofumpt -w .`), `lint`(`go vet ./...`), `test`(`go test ./...`), `check`(gofumpt 차이 없음 + vet + test). `GOFUMPT` 변수로 실행 파일을 바꿀 수 있습니다.
- `portfolio/status.example.json` — `openforge-project-status/v1` 게시 payload 예시([포트폴리오](/oss/openforge/portfolio))

## 적용 순서

1. 가장 가까운 생태계 템플릿에서 시작합니다.
2. placeholder를 바꾸고 보안 민감 입력을 고정합니다.
3. 재사용 OpenForge 기본값을 바꾸는 경우 ADR 기준을 넘는지 판단합니다.
4. Class C/D와 복잡한 Class B 작업은 넓은 구현 전에 Change Package를 사용합니다.
5. 프로젝트의 CI, 보안, 호환성 검사를 실행합니다.
6. OSS 문서는 `templates/documentation/blueprint.md`를 계약으로 삼아 공유 `/oss/` 허브로 노출합니다.
7. 기준에서의 의도적 이탈을 문서화합니다.
8. SVG export 같은 파생 자산은 가능하면 소스 관리되는 정의에서 생성합니다.

## 원문 및 권위 소스 (Canonical Source)

- [OpenForge Templates](https://github.com/dasomel/openforge/tree/main/templates)

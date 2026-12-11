---
title: 브랜치 보호 및 정리
description: main 병합 전 필수 상태 검사, 프로젝트 등급별 보호 모델, gh CLI 기반 계획·검증 스크립트와 병합 브랜치 정리 규칙.
project: OpenForge
path: openforge/standards/branch-protection
order: 1050
lastModified: 2026-12-11
---

# 브랜치 보호 및 정리

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

CI는 정식 브랜치(`main`) 병합이 통과한 상태 검사에 묶여 있을 때만 품질을 보장합니다. 이 표준은 OpenForge 정렬 저장소의 기본 필수 상태 검사를 정하고, [ADR-0003](https://github.com/dasomel/openforge/blob/main/docs/adr/0003-risk-based-oss-security-governance.md)의 리스크 기반 거버넌스에 맞춰 보증과 메인테이너 속도의 균형을 잡습니다.

## 필수 상태 검사

| 검사 컨텍스트 | 워크플로/도구 | 범위 |
|---|---|---|
| `markdown` | `markdown.yml` | `-ko.md` 명명 규칙과 루트 이중 언어 쌍 |
| `repository-check` | `ci.yml` | 필수 OSS 파일(`README.md`, `LICENSE`, `SECURITY.md` 등) |
| `adr-validation` | `ci.yml` | ADR 쌍, 상태, 날짜, 인덱스 동기화 (ADR 저장소) |
| `supply-chain` | `ci.yml` | 의존성 인테이크 정책, 불변 action SHA 고정 |
| `compliance-tests` | `ci.yml` | 준수 감사 엔진의 단위·스모크 테스트 |
| `test` / `build` | 프로젝트별 CI | 단위 테스트, 정적 분석, 산출물 빌드 |

## 프로젝트 등급별 모델

- **Tier 1 — 정식 표준·production 라이브러리** (`openforge`, `narwhal`, `ldapium`): `main` 보호, strict 상태 검사, 관리자 직접 push 방지 권장, linear history/squash merge. PR 리뷰는 1인 메인테이너면 선택, 다수 기여자 프로젝트면 권장.
- **Tier 2 — 활성 데스크톱·플랫폼 운영 도구** (`clusterdeck`, `kubemetal`): `main` 보호, 상태 검사 필수, 직접 push 제한.
- **Tier 3 — 실험·랩** (`cka-lab`): 권고/CI 기반, 로컬 검증 후 메인테이너 리뷰로 병합.

## 계획과 검증

```bash
# dry-run: 활성 check run과 준비 상태 확인
bash templates/scripts/plan-branch-protection.sh OWNER/REPO main
# 기준 보호 규칙 적용 (저장소 관리자 권한 필요)
bash templates/scripts/plan-branch-protection.sh OWNER/REPO main --apply
```

`check-branch-protection.sh`로 현재 보호 상태를 감사할 수 있습니다.

## 브랜치 정리

- `main`(기본 브랜치), 보호/릴리스 브랜치, 열린 PR이 있는 브랜치, fork 브랜치는 자동으로 삭제하지 않습니다.
- 같은 저장소의 PR head 브랜치는 `pull_request.merged == true`일 때만 자동 삭제할 수 있습니다.
- 병합되지 않고 닫힌 브랜치는 미공개 작업이 있을 수 있으므로 명시적 검토 후에만 삭제합니다.
- 브랜치 나이만으로 삭제 가능하다고 추론하지 않습니다. 병합된 PR의 head, 더 새로운 정식 PR로 대체된 생성 브랜치, 메인테이너의 명시적 폐기 결정 중 하나를 기록합니다.

| 분류 | 예 | 보존 |
|---|---|---|
| default | `main` | 영구 |
| release | `release/*` | 의도적·리뷰됨 |
| 작업 브랜치 | `feat/*`, `fix/*`, `docs/*`, `refactor/*`, `chore/*` | PR 병합/종료 검토까지 |
| 생성 감사/상태 | `agent-audit/*`, `portfolio-status/*` | 병합/대체 후 삭제 |
| 의존성 자동화 | `dependabot/*` 등 | 제공자/PR 생명주기 |
| 임시 | `tmp`, `test/*` | 필요 없어지는 즉시 |

재사용 템플릿 `templates/github/cleanup-merged-branch.yml`은 같은 저장소의 병합된 PR에서만 실행되고, `contents: write`만 요청하며, 기본 브랜치를 거부합니다.

## 원문 및 권위 소스 (Canonical Source)

- [Branch Protection and Required Status Checks Standard](https://github.com/dasomel/openforge/blob/main/docs/branch-protection.md)
- [Branch Hygiene](https://github.com/dasomel/openforge/blob/main/docs/branch-hygiene.md)

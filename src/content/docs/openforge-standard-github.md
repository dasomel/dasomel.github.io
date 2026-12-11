---
title: GitHub 운영 표준
description: Issue 유형, Pull Request 기준, 단명 브랜치와 Conventional Commits 협업 베이스라인.
project: OpenForge
path: openforge/standards/github
order: 1013
lastModified: 2026-12-11
---

# GitHub 운영 표준

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

OpenForge 프로젝트는 GitHub를 협업과 변경 관리의 기본 시스템으로 사용합니다.

## 기본 규칙

- **Issue**: 큰 변경 전에 요구사항, 결정, 구현 범위를 Issue로 남깁니다. 권장 유형은 Bug, Feature, Architecture, Documentation, Dependency, Security입니다. OpenForge 저장소 자체는 `.github/ISSUE_TEMPLATE/`에 bug report, feature request, architecture 템플릿을 둡니다.
- **Pull Request**: 리뷰나 협업이 예상되는 의미 있는 변경은 PR로 제출합니다. PR은 문제와 해결, 관련 Issue, 테스트, 필요한 문서 갱신을 설명하고 커밋을 집중적으로 유지합니다.
- **브랜치**: `feat/<name>`, `fix/<name>`, `refactor/<name>`, `chore/<name>`, `docs/<name>` 같은 단명 브랜치를 선호합니다. 병합 후 정리 규칙은 [브랜치 보호 및 브랜치 위생](/oss/openforge/standards/branch-protection)에서 다룹니다.
- **커밋**: Conventional Commits(`feat:`, `fix:`, `chore:`, `docs:`)를 선호합니다.

## PR 템플릿

`templates/github/pull_request_template.md`는 변경 유형, 변경 계약, 변경 영향, **Documentation / Blog impact**, 검증 섹션을 포함합니다. 문서·블로그 영향 섹션은 [문서 최신성 표준](/oss/openforge/standards/documentation-freshness)의 PR 계약(`none` / `updated` / `follow-up-required`)을 묻습니다. 보안 민감 경로 소유권 예시는 `templates/github/CODEOWNERS.security-sample`에 있습니다.

## 원문 및 권위 소스 (Canonical Source)

- [GitHub Standard](https://github.com/dasomel/openforge/blob/main/docs/github.md)

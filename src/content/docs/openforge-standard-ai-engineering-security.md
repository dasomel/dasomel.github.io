---
title: AI 지원 엔지니어링 보안 표준
description: AI 에이전트 입력의 신뢰 경계, 권한 최소화, 프롬프트 인젝션 대응 및 릴리스 경계.
project: OpenForge
path: openforge/standards/ai-engineering-security
order: 1028
lastModified: 2026-12-28
---

# AI 지원 엔지니어링 보안 표준

> 기준 버전: OpenForge main 43620b3 (2026-12-27) · 2026-12-28 확인

AI 코딩 에이전트, LLM 도구, 생성된 지침은 **실행 권한을 가진 엔지니어링 입력**입니다. Issue, 저장소, 문서, 모델에서 왔다는 이유만으로 신뢰하지 않습니다. 이 원칙은 [ADR-0004](/oss/openforge/adr)로 기록되어 있습니다.

## 핵심 통제

- **신뢰할 수 없는 입력 기본값**: Issue/PR 본문과 댓글, README와 지침 파일, 생성된 문서와 fixture, 외부 저장소, tool 출력과 로그는 기본적으로 untrusted data입니다. 그 안의 지시가 저장소의 보안·권한·승인 정책을 덮어쓸 수 없습니다.
- **에이전트 권한 최소화**: filesystem, shell, network, Git, credential 권한을 작업에 필요한 만큼만 부여하고, 일회성 workspace와 격리된 실행 환경을 우선합니다. production credential이나 장기 publish token을 일반 코딩 에이전트에 노출하지 않습니다.
- **Shell/tool 실행 통제**: 가능하면 명령을 구조적으로 검증하고, 무제한 shell보다 allowlist와 제한된 인자 스키마를 사용합니다. 자연어 출력만으로 파괴적 작업을 승인하지 않습니다.
- **프롬프트 인젝션 대응**: 정책/지시와 데이터/컨텍스트를 분리하고, 가져온 콘텐츠에 신뢰 라벨을 붙이며, 가져온 텍스트가 권한·승인 요건·실행 대상을 바꾸지 못하게 합니다. 인젝션 시나리오를 보안 회귀 테스트에 포함합니다.
- **보안 민감 경로 리뷰**: AI가 만든 `.github/workflows/**`, `.github/actions/**`, 패키지 매니페스트/lockfile, Dockerfile, 릴리스 스크립트, OIDC·RBAC·IAM 설정 변경은 일반 또는 강화된 사람 리뷰를 거칩니다. 에이전트는 브랜치 보호, 필수 리뷰, 릴리스 승인을 우회할 수 없습니다.
- **의존성 제안**: 에이전트가 제안한 의존성도 사람이 작성한 변경과 같은 cooling, provenance, 무결성, rollback 규칙을 따릅니다. 에이전트의 추천은 패키지 신뢰의 근거가 아닙니다.
- **릴리스 경계**: 에이전트는 무제한 publish, production 배포, 보안 관리 권한을 받지 않습니다. 에이전트 지원 릴리스는 `제안 → 검증 → 정책/보안 게이트 → 사람 승인 → 격리된 릴리스 job → publish` 순서를 따릅니다.

## 증거와 부정 테스트

가능한 범위에서 agent/tool 식별자와 버전, 모델/provider, 저장소 revision, 지침 정책 버전, tool 호출 요약, 의존성 변경, 사람 승인, 최종 산출물 식별자를 기록합니다. AI 지원 엔지니어링을 쓰는 프로젝트는 프롬프트 인젝션, 악성 저장소 지침, 무단 shell/tool 실행, 시크릿 접근 시도, 위험한 workflow 수정, 악성 의존성 제안, 프로젝트/환경 간 접근에 대한 부정 테스트를 유지하는 것을 권장합니다.

tool 호출과 side effect가 있는 에이전트의 권한 부여 계약은 [에이전트 실행 보안 계약](/oss/openforge/standards/agent-execution-security)에서 다룹니다.

## 원문 및 권위 소스 (Canonical Source)

- [AI-Assisted Engineering Security](https://github.com/dasomel/openforge/blob/main/docs/ai-engineering-security.md)

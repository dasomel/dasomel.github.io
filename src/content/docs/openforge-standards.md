---
title: 엔지니어링 표준 체계
description: OpenForge 엔지니어링 표준 42개를 기반, 변경, 보안·공급망, AI·에이전트, 거버넌스 관점으로 탐색합니다.
project: OpenForge
path: openforge/standards
order: 1003
lastModified: 2026-12-28
---

# 엔지니어링 표준 체계 (Standards)

> 기준 버전: OpenForge main 43620b3 (2026-12-27) · 2026-12-28 확인

OpenForge 표준은 특정 기술 스택을 강제하기보다 **검증 가능한 엔지니어링 결과**를 정의합니다. 각 프로젝트는 자신의 환경과 위협 모델에 맞는 구현을 선택하고, 의도적 이탈은 ADR로 기록합니다. 이 포털은 저장소 `docs/`의 표준 42개를 다룹니다.

## 1. 기반 및 저장소 관리 (Foundation & Repository)

- [저장소 표준 (Repository Standard)](/oss/openforge/standards/repository)
- [문서화 표준 (Documentation Standard)](/oss/openforge/standards/documentation)
- [문서 최신성 표준 (Documentation Freshness)](/oss/openforge/standards/documentation-freshness)
- [GitHub 운영 표준 (GitHub Standard)](/oss/openforge/standards/github)
- [브랜치 보호 및 정리 (Branch Protection & Hygiene)](/oss/openforge/standards/branch-protection)
- [개발 표준 (Development Standard)](/oss/openforge/standards/development)
- [엔지니어링 도구 표준 (Engineering Tooling Standard)](/oss/openforge/standards/tooling)
- [엔지니어링 도구 매트릭스 (Engineering Tooling Matrix)](/oss/openforge/standards/tooling-matrix)
- [CI/CD 표준 (CI/CD Standard)](/oss/openforge/standards/ci-cd)
- [릴리스 표준 (Release Standard)](/oss/openforge/standards/release)
- [국제화(i18n) 표준 (Internationalization Standard)](/oss/openforge/standards/i18n)
- [OSS 디자인 시스템 표준 (OSS Design System Standard)](/oss/openforge/standards/design-system)
- [오픈소스 컴플라이언스 표준 (OSS Compliance Standard)](/oss/openforge/standards/oss-compliance)
- [OSS 공개 준비도 (OSS Release Readiness)](/oss/openforge/standards/oss-release-readiness)

## 2. 변경 관리 및 호환성 (Change & Compatibility)

- [변경 관리 및 영향 분석 (Change Management & Impact Analysis)](/oss/openforge/standards/change-management)
- [의사결정 관리 (Decision Management)](/oss/openforge/standards/decision-management)
- [업그레이드 및 호환성 엔지니어링 (Upgrade & Compatibility Engineering)](/oss/openforge/standards/upgrade-compatibility)
- [재현 가능한 빌드 (Reproducible Build)](/oss/openforge/standards/reproducible-build)

## 3. 보안 및 공급망 (Security & Supply Chain)

- [보안 표준 (Security Standard)](/oss/openforge/standards/security)
- [공급망 보안 표준 (Supply Chain Security Standard)](/oss/openforge/standards/supply-chain)
- [패키지 및 산출물 신원 (Package & Artifact Identity)](/oss/openforge/standards/package-identity)
- [플러그인 공급망 인테이크 (Plugin Supply-Chain Intake)](/oss/openforge/standards/plugin-supply-chain)
- [CI/CD 보안 (CI/CD Security)](/oss/openforge/standards/ci-security)
- [CI/CD 복원력 (CI/CD Resilience)](/oss/openforge/standards/ci-resilience)
- [개발 환경 보안 (Developer Environment Security)](/oss/openforge/standards/developer-environment-security)
- [컨테이너, Kubernetes 및 IaC 보안 (Container, Kubernetes & IaC Security)](/oss/openforge/standards/container-iac-security)
- [Kubernetes Zero Trust 보안 베이스라인 (Kubernetes Zero Trust Security Baseline)](/oss/openforge/standards/kubernetes-zero-trust)
- [시크릿 및 머신 신원 (Secrets & Machine Identity)](/oss/openforge/standards/secrets-identity)
- [취약점 관리 (Vulnerability Management)](/oss/openforge/standards/vulnerability-management)
- [보안 준비도 증거 계약 (Security Readiness Evidence Contract)](/oss/openforge/standards/security-readiness-evidence)
- [보안 및 공급망 사고 대응 (Security & Supply-Chain Incident Response)](/oss/openforge/standards/incident-response)
- [릴리스 보안 (Release Security)](/oss/openforge/standards/release-security)
- [보안 예외 및 유예 (Security Exceptions & Waivers)](/oss/openforge/standards/security-exceptions)

## 4. AI 및 에이전트 엔지니어링 (AI & Agent Engineering)

- [에이전트 엔지니어링 표준 (Agent Engineering Standard)](/oss/openforge/standards/agent-engineering)
- [에이전트 실행 보안 계약 (Agent Execution Security Contract)](/oss/openforge/standards/agent-execution-security)
- [에이전트 스킬, 카탈로그와 배포 (Agent Skills, Catalog & Distribution)](/oss/openforge/standards/agent-skills)
- [에이전트 행동 평가 (Agent Behavior Evaluation)](/oss/openforge/standards/agent-evaluation)
- [AI 보조 엔지니어링 보안 (AI-Assisted Engineering Security)](/oss/openforge/standards/ai-engineering-security)

## 5. 거버넌스 및 증거 (Governance & Evidence)

- [메인테이너 거버넌스 (Maintainer Governance)](/oss/openforge/standards/maintainer-governance)
- [연구 증거 표준 (Research Evidence Standard)](/oss/openforge/standards/research-evidence)
- [사용자 중심 검증 (User-Centric Validation)](/oss/openforge/standards/user-centric-validation)
- [레퍼런스 관행 감사 (Reference Practices Audit)](/oss/openforge/standards/reference-practices)

## 표준 밖의 실행 도구

- [성숙도 평가 CLI](/oss/openforge/assessment) — 표준을 결정론적 규칙(`rules/maturity-v0.1.json`)으로 평가
- [포트폴리오 컨트롤 플레인](/oss/openforge/portfolio) — 저장소별 검증 상태와 38개 메트릭 표준 감사
- [온톨로지](/oss/openforge/ontology) — 개념·관계 그래프와 영향 질의
- [레퍼런스 구현 메트릭](/oss/openforge/reference/metrics) — 레퍼런스 프로젝트 채점표
- [Portfolio Upgrade System](https://github.com/dasomel/openforge/blob/main/docs/upgrade-system.md) — 포트폴리오 버전 매트릭스와 업그레이드 절차([업그레이드 표준](/oss/openforge/standards/upgrade-compatibility) 참고)

## 원문 및 권위 소스 (Canonical Source)

- [OpenForge `docs/`](https://github.com/dasomel/openforge/tree/main/docs)
- [README — Standards](https://github.com/dasomel/openforge/blob/main/README.md)

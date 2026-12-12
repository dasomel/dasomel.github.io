---
title: 문서 개요
description: 오픈소스 프로젝트 Blueprint와 엔지니어링 표준, 재사용 템플릿, 실행 가능한 성숙도 평가, 포트폴리오 컨트롤 플레인 안내.
project: OpenForge
path: openforge/overview
order: 1000
lastModified: 2026-12-11
---

# OpenForge 문서 개요

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

**OpenForge**는 오픈소스 프로젝트를 일관된 엔지니어링 기준으로 만들고, 발전시키고, 배포하고, 유지보수하기 위한 **Project Blueprint + Engineering Standards**입니다. 프레임워크가 아니며 특정 언어, 클라우드, 런타임, 애플리케이션 아키텍처를 강제하지 않습니다.

현재 저장소는 다음 다섯 가지 형태로 쓰이도록 설계되어 있습니다.

- **저장소 Blueprint**: 디렉터리 구조, 문서 쌍, GitHub 운영 규칙
- **엔지니어링 표준**: 문서화, CI/CD, 보안·공급망, 릴리스, 에이전트 엔지니어링, 디자인 시스템 등
- **재사용 템플릿**: `templates/` 아래의 문서·워크플로·스크립트·Kubernetes 베이스라인
- **실행 가능한 성숙도 평가**: 표준을 결정론적 증거 기반 결과로 바꾸는 Rust CLI `openforge`
- **OSS 포트폴리오 컨트롤 플레인**: 하위 저장소가 PR로 게시한 검증 상태를 모으는 `portfolio/` 레지스트리와 대시보드

## 엔지니어링 루프

```text
OpenForge
    ↓
OSS Project
    ↓
Implementation / Incident / Review
    ↓
Lessons / Metrics
    ↓
OpenForge Improvement
    ↺
```

표준은 활성 프로젝트에 적용하며 검증하고, 반복 가능한 관행이나 사고, 리뷰에서 더 나은 방법이 나오면 개선합니다. 의도적인 이탈은 [ADR](/oss/openforge/adr)로 기록하고 시한을 둡니다.

변경 하나의 생명주기는 [엔지니어링 운영 모델](/oss/openforge/concepts)이 다룹니다. 코드가 생성되거나 병합되었다고 완료가 아니라, 의도한 동작이 해당 경계에서 존재하고, 검증이 통과하고, 증거가 남고, 릴리스·복구 영향을 이해했을 때 완료입니다.

## 이 포털의 역할

OpenForge GitHub 저장소가 **권위 소스(Source of Truth)**이고, 이 포털은 그 내용을 한국어·영어로 읽기 쉽게 정리한 문서 공간입니다. 표준의 정확한 문구가 필요하면 각 페이지 끝의 원문 링크를 따라가세요.

## 문서 안내

- **[핵심 개념](/oss/openforge/concepts)** — 핵심 원칙, 운영 모델, 의사결정 이력 구조
- **[시작하기](/oss/openforge/getting-started)** — 가장 작은 유용한 채택부터 시작하는 절차
- **[엔지니어링 표준](/oss/openforge/standards)** — 전체 표준 목록과 분류
- **[성숙도 평가 CLI](/oss/openforge/assessment)** — `openforge assess`와 L1/L2/L3 평가 계층
- **[포트폴리오 컨트롤 플레인](/oss/openforge/portfolio)** — 상태 PR 흐름, 레지스트리, 대시보드
- **[온톨로지](/oss/openforge/ontology)** — 개념·관계 그래프와 영향 질의
- **[템플릿 카탈로그](/oss/openforge/templates)** — `templates/` 구조
- **[아키텍처 블루프린트](/oss/openforge/blueprints)** — Kubernetes·오프라인·관측성 베이스라인 조합
- **[운영 가이드](/oss/openforge/operations)** — 관측성, 백업/복구, 운영 증거
- **[참조 자료 및 소스 맵](/oss/openforge/reference)** — 저장소 디렉터리별 권위 소스
- **[성숙도 평가 메트릭](/oss/openforge/reference/metrics)** — 레퍼런스 구현 채점표
- **[CLI 레퍼런스](/oss/openforge/reference/cli)** — `openforge` 명령·플래그·종료 코드·입력 파일 형식
- **[평가 규칙 카탈로그](/oss/openforge/reference/assessment-rules)** — DOC·GOV·SEC·CI·REL·PLT·WEB·EXE·RT 규칙 전체
- **[스크립트 레퍼런스](/oss/openforge/reference/scripts)** — `templates/scripts`와 `scripts/`의 감사·검증 도구
- **[워크플로·자동화 레퍼런스](/oss/openforge/reference/workflows)** — 재사용 워크플로, 보정, 예약 작업, 이슈 자동화 초안
- **[포트폴리오 감사 메트릭 카탈로그](/oss/openforge/reference/audit-metrics)** — 38개 감사 메트릭, 적용 조건, 점수·성숙도, 메트릭 세트 버전
- **[문제 해결 가이드](/oss/openforge/troubleshooting)** — 증상-증거-원인-조치 모델
- **[ADR](/oss/openforge/adr)** — ADR 0001–0016

## 단일 진실 공급원

- **저장소**: [dasomel/openforge](https://github.com/dasomel/openforge)
- **표준**: [docs/](https://github.com/dasomel/openforge/tree/main/docs)
- **템플릿**: [templates/](https://github.com/dasomel/openforge/tree/main/templates)
- **평가 규칙**: [rules/](https://github.com/dasomel/openforge/tree/main/rules)
- **포트폴리오 상태**: [portfolio/](https://github.com/dasomel/openforge/tree/main/portfolio)
- **레퍼런스 프로젝트**: Narwhal(Portal 포함), nfs-quota-agent, kube-ready-box, KubeMetal, ldapium, Beluga(Manager 포함) 등. 이 프로젝트들은 OpenForge의 의존성이 아니라 레퍼런스입니다.

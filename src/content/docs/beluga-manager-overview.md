---
title: 매니저 개요
description: beluga 모노레포 manager/ 디렉터리의 통합 컨트롤 플레인 — 도메인 모델과 v0.3.0 기준 클러스터 배포·실상태 연동 범위.
project: Beluga
path: beluga/manager-overview
order: 1505
lastModified: 2026-12-28
---

# 매니저 개요

> 기준 버전: Beluga v0.3.0 (2026-12-28 릴리스) · 2026-12-28 확인

**Beluga Manager**는 Beluga 데이터 플랫폼의 여러 OSS를 하나의 도메인 모델로 연결하는 통합 컨트롤 플레인입니다. 원래 별도 저장소 `dasomel/beluga-manager`였으나 2026-10-15 [ADR-0005](https://github.com/dasomel/beluga/blob/main/docs/adr/0005-consolidate-beluga-manager-into-monorepo-ko.md)에 따라 `dasomel/beluga`의 **`manager/` 디렉터리**로 전체 히스토리와 함께 옮겨졌고, 이전 저장소는 같은 날 아카이브되었습니다. 코드, 이슈(`area:manager` 라벨), CI, 이미지 게시는 모두 [beluga 저장소](https://github.com/dasomel/beluga/tree/main/manager)에서 이어집니다. Manager 변경은 별도 버전이 아니라 플랫폼 릴리스(v0.1.0, v0.2.0, v0.3.0)의 CHANGELOG에 함께 기록됩니다.

Kafka, Flink, Iceberg, Trino, Airflow는 계속 자기 리소스의 원천이고, Manager는 이들의 API를 읽어 플랫폼 수준의 질문에 답합니다. OSS UI를 대체하는 포털이 아닙니다.

## 도메인

- **Service**: 각 OSS를 플랫폼 capability로 표현(identity, version, health, dependency)
- **Pipeline**: Kafka → Flink → Iceberg → Trino 흐름의 서비스 간 상관
- **Data Asset**: 카탈로그·네임스페이스·테이블과 쿼리 컨텍스트
- **Operations**: 헬스, 이벤트, 리소스, 의존 관계를 한 맥락으로 묶음

## v0.3.0에서 달라진 점

- **데이터 카탈로그**: 테이블에 선언된 거버넌스 정보(담당 팀, 민감도, 신선도 목표, 보존 기간, 계보)와 마지막 dbt 검사 결과를 보여 줍니다. 검사 결과는 `gold_shop.dbt_run_audit` 한 테이블만 조회할 수 있는 서비스 신원 `svc-manager-quality-reader`가 읽으며 `managerQualityReader.enabled`로 끌 수 있습니다. 기존 클러스터는 Secret `keycloak-manager-quality-reader-secret`을 먼저 만들어야 합니다.
- **플랫폼 경보 화면**: Alertmanager가 보낸 경보를 manager-db에 저장해 보여 줍니다.
- **쿼리 워크스페이스**: 시작 SQL을 Superset SQL Lab에서 여는 링크가 생겼고, 전용 신원으로 Trino 쿼리 이력을 켰습니다.
- **화면**: 아키텍처에 "현재 구성" 관점, 파이프라인 싱크 테이블 신선도, 서비스 버전 호환성 지표.

라이브 증거는 32 GB 프로필 Vagrant 실습 환경 한 대뿐입니다. `tests/25`의 PR 단계(GitHub App Secret 없음), 수동 UI 호환성 확인, 업그레이드·롤백·부하 시험은 실행하지 않았습니다.

## v0.2.0에서 달라진 점

v0.1.0 시점의 Manager는 저장소 fixture로 응답하는 read-first 단계였고, 인증 미들웨어와 클러스터 배포 차트가 없었습니다. v0.2.0에서는 다음이 실제로 동작합니다.

- **클러스터 배포**: `beluga-platform` 차트가 `platform-system`에 domain-api와 web을 배포하고 APISIX가 `manager.<baseDomain>` 한 호스트로 노출합니다. 이미지는 GHCR에 게시되고 차트에서 digest로 고정됩니다.
- **로그인과 인가**: SPA가 Keycloak 공개 클라이언트 `beluga-manager`로 PKCE 로그인을 하고, domain-api가 Bearer JWT를 직접 검증합니다. 로그인하지 않은 사용자는 바로 SSO 로그인으로 이동하고, 사용자 메뉴는 `GET /api/v1/me`로 토큰의 그룹을 보여 줍니다. 쓰기와 감사 기록 조회는 `admins` 그룹만 가능합니다.
- **실상태 조회**: 서비스 헬스·이벤트·워크로드·리소스는 Kubernetes API에서, 파이프라인은 Flink REST에서, 데이터 자산 이름은 Lakekeeper에서 읽습니다. Grafana·VictoriaMetrics 헬스도 포함됩니다.
- **SSO 변경 요청**: SSO 화면은 `gitops/values/sso.yaml`을 읽기 전용으로 보여 주고, 관리자는 엔드포인트의 `allowedGroups` 변경을 미리 보고 GitHub pull request로 제출할 수 있습니다. Manager는 PR을 열 뿐 병합하지 않습니다(ADR-0009).

현재(v0.3.0) 웹 콘솔은 Overview, Services, Pipelines, Architecture, Operations, Alerts(플랫폼 경보), Data Catalog, Query Workspace, Policy, SSO 화면을 영문/한글로 제공합니다([화면별 안내](/oss/beluga/manager-console)).

## 아직 없는 것

- Kafka, Debezium(CDC), Airflow 전용 어댑터. Kafka 토픽 → Flink 잡 연결은 Flink REST가 노출하지 않아 비어 있습니다.
- 사용자별 Trino 쿼리 이력. Manager의 이력 패널은 자기 서비스 신원의 쿼리만 보므로, 각자의 이력은 Superset SQL Lab에서 확인합니다.
- 데이터 자산의 노드 단위 인가 필터링. 클러스터의 Lakekeeper 조회는 이름만 읽는 서비스 identity로 동작합니다.
- 범용 변경(mutating) 작업. Safe Actions, 관측성 통합, Argo CD 연동은 Proposed ADR 단계입니다.

## 어디서 이어 읽을까

- [컨트롤 플레인 아키텍처](/oss/beluga/manager-architecture) — 데이터 소스, 인증, SSO 변경 흐름
- [로컬 개발 가이드](/oss/beluga/manager-development) — `cd manager && npm install`
- [배포 및 운영](/oss/beluga/manager-operations) — 차트 구성과 라이브 테스트
- [Domain API 레퍼런스](/oss/beluga/manager-api) — 엔드포인트, 오류 코드, 환경변수
- [Manager 웹 콘솔 가이드](/oss/beluga/manager-console) — 화면별 기능과 `config.json`

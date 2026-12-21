---
title: 포털 개요
description: Narwhal IDP 통합 관리 포털의 설계 원칙, 기능 범위와 narwhal 모노레포 내 위치.
project: Narwhal Portal
path: narwhal-portal/overview
order: 1200
lastModified: 2026-12-21
---

# 포털 개요

> 기준 버전: Narwhal Portal portal/v1.2.0 (2026-12-20, narwhal 저장소 portal/) · 2026-12-21 확인

**Narwhal Portal**은 Narwhal Kubernetes IDP의 클러스터·배포·보안·비용·관측 데이터를 하나의 도메인 중심 UI로 보여 주는 운영자·개발자용 관리 포털입니다. 클러스터 내부에서 APISIX 게이트웨이를 통해 `https://portal.local.narwhal.internal`로 제공됩니다.

포털 코드는 2026-10-15부터 별도 저장소가 아니라 [narwhal 저장소의 `portal/` 디렉터리](https://github.com/dasomel/narwhal/tree/main/portal)에 있습니다(narwhal ADR-0001). 버전은 `portal/vX.Y.Z` 태그로 관리하고, 컨테이너 이미지 이름은 `ghcr.io/dasomel/narwhal-portal` 그대로입니다.

## 핵심 가치

1. **단일 운영 화면**: Kubernetes, Argo CD, Keycloak, 관측 스택 등 Narwhal이 통합한 컴포넌트의 상태를 개별 대시보드를 오가지 않고 한 화면에서 파악합니다.
2. **원천 시스템 존중**: Kubernetes, Argo CD, ID 공급자, 관측 백엔드가 계속 데이터의 원천(system of record)으로 남고, 포털은 이를 조회·조정해 도메인 모델로 정규화합니다. 관계가 불확실한 상관 데이터는 확정된 사실처럼 표시하지 않고 그렇다고 표시합니다.
3. **명시적인 신뢰 경계**: 브라우저 코드는 Kubernetes 서비스 계정 자격 증명을 받지 않으며, 클러스터·플랫폼 API 연동은 서버 라우트에서만 일어납니다. OIDC로 사용자를 식별하고, 권한은 호출되는 서비스에서도 다시 확인합니다.
4. **장애를 정상으로 가리지 않는 응답**: 상위 시스템을 읽지 못하면 빈 목록이나 0건 대신 `unavailable` 상태와 사유를 돌려줍니다(예: Argo CD 장애 시 503 또는 `dependency` 필드, portal v1.1.43 CHANGELOG). 1.2.0의 노드 튜닝 승인 원장도 같은 원칙이라, Valkey를 쓸 수 없으면 승인을 통과시키지 않고 503 `approval-store-unavailable`로 답합니다.

## 주요 기능 모듈

- **Dashboard**: 클러스터 상태, Argo CD 애플리케이션 상태, 알림 요약
- **Status / Live**: 플랫폼 컴포넌트 상태와 장애 영향, SSE 기반 실시간 이벤트 피드(guest도 접근 가능)
- **Alerts**: 발생 중인 알림과 cluster-admin용 알림 채널 설정
- **Onboarding**: kubeconfig 발급과 시작 가이드
- **Catalog / My Apps**: 배포된 서비스 카탈로그와 사용자별 애플리케이션 뷰
- **Nodes / Cost**: 노드 목록·상태와 네임스페이스 단위 비용 가시화
- **Compliance / Security / Governance**: 정책(Kyverno 1.20 `policies.kyverno.io` CEL 정책과 기존 `kyverno.io` 정책), RBAC, 감사, 취약점(Trivy 보고서), Scorecard·DORA 지표
- **Architecture**: 워크로드 준비 상태, 서비스 그래프, 인프라 뷰
- **Templates / Tools**: 스캐폴딩 템플릿과 플랫폼 도구 진입점
- **Settings**: 알림 채널, 라우트, 사용자, 그룹, 인증서, 정책, 유효 권한, OSS 업데이트 탭
- **Nodes 튜닝 Auto-Fix**: 노드 점검 항목을 서버 발급 1회용 승인을 거쳐 특권 Job으로 적용(cluster-admin). 1.2.0부터 승인 단일 사용을 Valkey 승인 원장으로 확인
- **My permissions**: 내 역할·팀·네임스페이스·ArgoCD 프로젝트를 확인하는 읽기 전용 화면

역할은 Keycloak `groups` 클레임의 `cluster-admin`, `developer`, `viewer`, `guest` 네 가지로 나뉩니다. `developer`가 Sync할 수 있는 Argo CD 프로젝트는 `ARGOCD_DEVELOPER_PROJECTS`와 팀 매핑으로 제한하고, Rollback은 `cluster-admin`만 할 수 있습니다. 비관리자가 볼 수 있는 범위는 `config/role-filter.json` 팀 매핑과 `narwhal.io/team` 네임스페이스 라벨로 정해지며, 어느 쪽에도 해당하지 않으면 접근이 거부됩니다.

화면별 기능은 "화면별 기능 가이드", 권한 모델은 "접근 제어와 멀티 클러스터", 엔드포인트와 설정값은 "API 레퍼런스"와 "설정 레퍼런스" 문서에 정리했습니다.

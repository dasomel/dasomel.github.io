---
title: 아키텍처 결정 기록 (ADR)
description: 모노레포 통합, Skaffold 기반 클러스터 내 개발 워크플로, Cost Insights 비용 산정 기준에 대한 설계 의사결정 기록.
project: Narwhal Portal
path: narwhal-portal/adr
order: 1204
lastModified: 2026-12-21
---

# 아키텍처 결정 기록 (ADR)

> 기준 버전: Narwhal Portal portal/v1.2.1 (2026-12-21, narwhal 저장소 portal/) · 2026-12-22 확인

Narwhal Portal과 관련된 아키텍처 결정 기록(ADR)입니다. 저장소 전체 ADR은 narwhal 저장소 `docs/adr/`에, 포털 내부 ADR은 `portal/docs/`에 있습니다.

## narwhal ADR-0001: narwhal-portal을 narwhal 모노레포로 통합
- **상태**: 승인됨 (Accepted, 2026-10-15, PR #347에서 import 병합)
- **위치**: `docs/adr/0001-consolidate-narwhal-portal-into-monorepo.md`
- **배경**: 포털은 narwhal이 Deployment에 주입하는 환경변수 57개 중 53개를 읽고, 포털 이슈 64건 중 40건이 narwhal 이슈에서 파생되는 등 사실상 Narwhal의 UI였습니다. 두 저장소 사이의 이미지 핀이 뒤처지면서 포털 변경과 그에 필요한 클러스터 변경을 한 번에 반영할 수 없었습니다.
- **결정**: `git-filter-repo`로 커밋 415건의 이력을 보존해 `portal/`로 가져오고(D-MONO-1), 경계 검사는 저장소 안의 `portal/` 트리를 직접 읽으며(D-MONO-2), CI는 `portal-*.yml` 워크플로와 항상 실행되는 `Portal gate` 작업으로 나눕니다(D-MONO-3). 이미지 이름은 `ghcr.io/dasomel/narwhal-portal`을 유지하고 Git 태그만 `portal/vX.Y.Z`로 바꾸며, 포털은 클러스터와 독립적으로 릴리스합니다(D-MONO-4).
- **결과**: 포털 변경과 필요한 클러스터 변경(env, RBAC, 라우트, Valkey)이 하나의 PR로 검토됩니다. 열린 포털 이슈 27건은 narwhal #356~#382로 이전되었고, `dasomel/narwhal-portal` 저장소는 삭제하지 않고 아카이브되었습니다.

## 포털 ADR-001: Skaffold 기반 in-cluster 개발 워크플로
- **상태**: 승인됨 (Accepted, 2026-04-22). dev TLS 전략(`NODE_TLS_REJECT_UNAUTHORIZED=0`)은 `NODE_EXTRA_CA_CERTS`로 클러스터 CA를 신뢰하는 방식으로 대체되었습니다.
- **위치**: `portal/docs/adr-skaffold-dev-workflow.md`
- **결정**: 6~8개 클러스터 내부 인프라에 의존하는 포털을 클러스터 안에서 실행하며 개발하도록 Skaffold + Kaniko 워크플로를 채택하고, Skaffold 파일 동기화와 Next.js HMR로 반복 주기를 줄입니다. 이미지 태그는 `dev-{USER}-{YYYYMMDD-HHMMSS}`로 매 빌드 고유하게 만듭니다. Tilt, DevSpace, 전용 dev 네임스페이스 등은 대안으로 검토 후 기각했습니다.
- **효과**: ADR은 코드 변경이 파일 동기화와 HMR로 2~3초 안에 반영되고, 이미지 빌드가 필요할 때는 첫 빌드 5~10분, 이후 레이어 캐시로 1~2분이 걸린다고 기록합니다.
- **현재 구현과의 차이**: `skaffold dev`의 `dev` 프로필은 작은 VM 노드에서 Kaniko가 OOM으로 죽는 문제 때문에 로컬 Docker로 빌드해 Harbor에 push하며(`skaffold.yaml`), ArgoCD 공존은 `gitops/apps/idp-portal.yaml`의 ignoreDifferences 대신 `narwhal-portal-dev` field manager와 argocd-cm `managedFieldsManagers`로 처리합니다(`portal/docs/LIVE-DEV-container-reload.md`).

## 포털 ADR: Cost Insights 비용 산정 기준 — 온프레미스 실원가 방식
- **상태**: 초안 (Draft, 검토 대기, 2026-06-12)
- **위치**: `portal/docs/adr-cost-basis.md`
- **배경**: Cost Insights의 기본 단가(`COST_CPU_HOURLY=0.04`, `COST_MEM_GB_HOURLY=0.005`, `COST_STORAGE_GB_HOURLY=0.0001`)는 산출 근거가 없는 placeholder였습니다.
- **제안**: 비용 표시는 청구(chargeback)가 아닌 인식·비교용 showback으로 정의하고, 하드웨어·스토리지 감가상각(36개월 정액법)과 전력비로 월 원가를 구합니다. 공유 호스트의 클러스터 귀속분은 할당 비율 β로 나누고, CPU와 메모리 가중치는 0.65 : 0.35, 월 환산 계수는 730시간, 통화는 KRW로 둡니다.

## narwhal ADR-0002: 에이전트 실행 증거 체인 (포털 1.2.0과의 관계)
- **상태**: 제안됨 (Proposed, 2026-10-17)
- **위치**: `docs/adr/0002-agent-execution-evidence-chain.md`
- **내용**: 에이전트 도구 실행의 intent·result 기록을 서명된 해시 체인으로 남기는 설계입니다. 결과 기록 없이 intent만 남은 실행은 "consumed, outcome unknown"으로 보고하고, D-EV-8은 재시작 이후에도 승인(grant)이 한 번만 소비되도록 요구합니다.
- **포털 1.2.0과의 관계**: 이 ADR 자체는 포털을 위한 결정이 아니지만, 1.2.0의 노드 튜닝 승인 원장(`src/lib/approval-ledger.ts`)이 그 의미를 따릅니다. Job timeout이나 실행 중 예외로 결과를 모르는 승인은 `reserved`(소비됨, 결과 불명)로 남겨 다시 쓸 수 없게 합니다. 다만 포털 Valkey는 영속성이 없어 재시작 후 소비 이력이 사라지므로 D-EV-8은 아직 충족하지 못하며, 원장 전용 영속 저장소나 HMAC 서명 grant는 #971로 미뤄져 있습니다. 같은 맥락의 `domain/agent-invocation.ts`는 1.2.0에서도 라우트에 연결되지 않았습니다.

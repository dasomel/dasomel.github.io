---
title: 에이전트 실행 보안 계약
description: 외부 시스템을 읽거나 바꾸는 에이전트·자동화를 위한 정규 해석, 권한 축소, 승인 결속, 샌드박스 강제, 사후 상태 검증, 재계산 가능한 증거 계약.
project: OpenForge
path: openforge/standards/agent-execution-security
order: 1044
lastModified: 2026-12-28
---

# 에이전트 실행 보안 계약

> 기준 버전: OpenForge main 43620b3 (2026-12-27) · 2026-12-28 확인

이 계약은 AI/LLM 에이전트, MCP 도구, 자동화 워커 등 외부 시스템을 읽거나 바꿀 수 있는 소프트웨어 행위자를 위한 재사용 보안 계약입니다. 특정 에이전트 프레임워크, 정책 엔진, 샌드박스, 증명(attestation) 제품을 지정하지 않고 **인가, 권한 축소(capability attenuation), 승인 결속, 샌드박스 강제, 검증, 재계산 가능한 증거**를 표준화합니다. 핵심 결정은 [ADR-0013](https://github.com/dasomel/openforge/blob/main/docs/adr/0013-bind-agent-authority-to-canonical-resolved-invocations.md)입니다.

## 핵심 생명주기

```text
request
  -> context
  -> tool selection
  -> parameter resolution
  -> canonical resolution artifact
  -> validation
  -> authorization
  -> session authority ceiling
  -> invocation/phase grant
  -> approval when required
  -> runtime decision assertion / revalidation
  -> sandboxed execution
  -> post-state verification
  -> recomputable evidence
  -> expiry / revocation
```

기본 규칙은 **한 번 해석하고, 이후의 모든 결정을 같은 해석된 호출에 결속한다**입니다.

## 신뢰 경계

사람 신원, 에이전트 신원, 워크로드/서비스 신원, 정책 결정, capability grant, 사람의 승인, 실행기, 샌드박스/런타임 강제, 증거 기록·검증자를 분리합니다. 사람이 세션을 시작했다는 이유만으로 에이전트가 무제한 관리자 자격증명을 상속해서는 안 됩니다(MUST NOT). 모델 출력, 검색 문서, RAG 컨텍스트, 도구 출력, 외부 콘텐츠는 데이터 입력이지 인가 정책이 아닙니다.

## 주요 요소

- **정규 해석 산출물(Resolution Artifact)**: 실행기에 도달할 수 있는 정확한 작업을 정규화된 형태로 표현합니다.
- **세션 grant와 호출/단계 grant**: 세션 권한 상한 아래에서 호출별로 범위가 제한되고 만료되는 권한을 발급합니다.
- **사람의 승인**: `approved=true` 플래그가 아니라 1급 인가 객체입니다. 고위험 승인은 에이전트 신원, 세션, 정책 버전, 도구와 계약 버전, 해석된 대상, 정규화된 인자를 포함한 digest로 정확한 호출에 결속하고(SHOULD), 부수 효과 직전에 digest와 만료·폐기 상태를 재검증합니다(SHOULD).
- **Grant와 증거의 경계**: 실행 시점에 강제해야 하는 것은 grant나 결속된 해석 산출물에, 설명·검증·상관·감사에만 필요한 것은 증거에 둡니다. 증거가 강제를 대신하지 않습니다.

## 최소 리스크 등급

읽기 전용/관찰, 제한된 부수 효과가 있는 진단, 변경, 파괴적/되돌릴 수 없음, 특권/호스트 수준, 반출/외부 egress. 등급이 높을수록 범위, 자격증명, 승인, 샌드박스, 검증이 단계적으로 강해집니다.

## 필수 보안 속성

- 기본적으로 어떤 에이전트 경로도 무제한 관리자 권한을 상속하지 않음
- 모든 실행 가능한 도구에 명시적 범위와 리스크 분류
- 선언된 의도가 아니라 완전히 해석된 호출을 인가
- 고위험 호출은 제한되고 만료되는 권한 사용
- 승인이 필요하면 정확한 호출 신원에 결속
- 신뢰할 수 없는 모델/RAG/도구 콘텐츠가 인가 정책을 덮어쓰지 못함
- 샌드박스/실행기 인계 전에 요청 측 거부
- 샌드박스 강제는 negative probe로 별도 검증
- 재시도가 안전하지 않은 부수 효과를 조용히 중복하지 않음
- 성공은 종료 코드가 아니라 기대한 실제 상태로 판단
- 증거는 재계산 가능하고 인가 체인에 연결됨
- 지원하지 않는 기능은 fail-closed하거나 명시적으로 보고

## 검증 프로필

대표 테스트 10가지: 교차 테넌트/클러스터/금지 대상 거부, 승인 후 인자 변경, 읽기 의도가 변경으로 해석되는 경우, 다음 부수 효과 경계에서 만료·폐기된 하위 grant, 샌드박스 인계 전 요청 측 거부, 별도 샌드박스 negative probe, 인가와 샌드박스 렌더러 사이의 해석 산출물 불일치, 비멱등 작업의 중복 재시도, 명령 성공이지만 사후 상태 불일치, 고정된 정책/도구/정규화 버전으로 오프라인 재생.

## 채택 프로필

| 프로필 | 예 | 적용 |
|---|---|---|
| 컨트롤 플레인/포털 | Narwhal, Narwhal Portal | 플랫폼 변경과 특권 작업에 전체 생명주기 구현 |
| 로컬 AI/에이전트 런타임 | KubeMetal | ChatOps, remediation, 로컬 에이전트 도구, 호스트/Kubernetes 작업 |
| 데이터/운영 에이전트 | Beluga | 데이터 플랫폼 작업, 통제된 외부 동작, 데이터 egress |
| 샌드박스/노드 기반 | kube-ready-box | 정책 권위 소스가 되지 않고, 상위 인가 시스템이 소비할 샌드박스 기능·강제 증거 제공 |
| 서비스별 변경 | nfs-quota-agent, ldapium, ClusterDeck | 서비스별 고위험 변경 중심의 축소 프로필 |

## 비목표

LLM/에이전트 프레임워크 구현, 특정 정책 엔진·샌드박스(gVisor/Kata/Vetto 등)·증명 제품 요구, 임의 자연어 명령 승인, 감독 없는 파괴적 자율성 허용은 목표가 아닙니다. Narwhal의 에이전트 실행 설계는 레퍼런스 입력일 뿐이며, 이식 가능한 계약의 권위 소스는 OpenForge이고 구체 구현과 런타임 증거는 각 저장소가 소유합니다.

## 원문 및 권위 소스 (Canonical Source)

- [Agent Execution Security Contract](https://github.com/dasomel/openforge/blob/main/docs/agent-execution-security.md)

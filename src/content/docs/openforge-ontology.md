---
title: 포트폴리오 온톨로지
description: 포트폴리오 레지스트리에 공유 의미를 부여하는 OpenForge 온톨로지 — 개념, 통제 어휘, 관계 의미론, 그래프 검사, 영향 질의와 Rust 엔진.
project: OpenForge
path: openforge/ontology
order: 1042
lastModified: 2026-12-11
---

# 포트폴리오 온톨로지

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

온톨로지는 포트폴리오 레지스트리에 **공유된 의미**를 부여합니다. 어떤 개념이 있는지, 각 필드가 어떤 값을 가질 수 있고 그 값이 무엇을 뜻하는지, 레지스트리 필드가 어떤 개념에 대응하는지를 정의합니다. 데이터는 `ontology/`에, 엔진은 Rust 크레이트 `crates/openforge-ontology`에 있고 CI에서 검증됩니다.

## 구현 상태

- **구현됨**: Phase 1(어휘, 스키마 검증, baseline), Phase 2(관계 의미론, 그래프 검사, 영향 질의), 관계 공리·데이터 공리 규칙·파생 간선 provenance·remedy 힌트·외부 정렬
- **미구현**: Phase 3–4는 로드맵입니다. 예를 들어 bitemporal 모델과 후보 용어 흐름은 설계만 기록되어 있습니다.
- Rust가 유일한 엔진이며, 이전 Python 스크립트는 은퇴했습니다.

## 범위

- OpenForge가 포트폴리오 수준 의미의 권위 소스입니다. 온톨로지는 `portfolio/*.json`을 읽기만 하고 다시 쓰지 않습니다.
- 의미와 연결만 관리합니다. 하위 저장소는 자체 도메인 모델을 유지합니다.
- RDF/OWL, JSON-LD, 그래프 데이터베이스가 아니라 **JSON + JSON Schema**입니다.

## 파일

| 경로 | 역할 |
|---|---|
| `ontology/concepts.json` | 개념, 정의, 링크, 매핑, 인증 상태 |
| `ontology/vocabularies/*.json` | 값 집합마다 하나의 통제 어휘 |
| `ontology/relations.json` | 관계 유형의 의미(방향, 역관계, 영향) |
| `ontology/known-issues.json` | 현재 허용된 위반의 baseline |
| `ontology/schemas/*.schema.json` | 네 가지 파일 종류의 계약 |

개념에는 Project, Capability, Role, Category, Relationship, Standard, Decision(ADR), SecuritySignal, LegacyEvidence, ExternalContribution, Milestone, ProjectStatus, Maintainer 등이 있습니다.

## 관계 의미론

| 유형 | 의미 | 사용 |
|---|---|---|
| `consumes` / `provides` | 한 관계를 양 끝에서 본 것. 영향은 제공자에서 소비자로 흐름 | active |
| `standardizes` | 출발점이 대상에 영향을 줄 규칙을 게시 | active |
| `reference-implementation` | 출발점의 경험이 대상 표준의 재사용 규칙으로 이어짐 | active |
| `shared-contract` | 강한 의존 없이 공유하는 이식 가능한 계약(대칭) | active |
| `depends-on`, `implements`, `security-impact`, `control-surface` | 예약됨, 현재 간선 없음 | reserved |

## 명령

```bash
openforge ontology validate --format json
openforge ontology graph
openforge ontology impact narwhal --min-impact medium
```

- `validate`: 정의 간 모순을 먼저 검사하고(`ontology-inconsistent`는 baseline 불가), 레지스트리 값이 어휘에 없으면 `unknown-term`으로 실패합니다.
- `graph`: `relationships.json` 간선과 `capability-ownership.json` 소유 관계로 그래프를 만들고, 정의되지 않은 유형, 알 수 없는 끝점, 소유-간선 누락, 자기 루프·비대칭 위반·전이 순환을 검사합니다. 역방향 간선은 저장하지 않고 파생하며 provenance(`via`, `premises`)를 붙입니다.
- `impact`: 한 프로젝트의 변경이 영향 전파 간선을 따라 닿는 프로젝트와 경로를 나열합니다. 경로의 강도는 가장 약한 간선의 영향도입니다.
- 공통 플래그: `--source-root`, `--today YYYY-MM-DD`(재현 가능한 결과), `--format text|json`, `--ontology-dir`. 종료 코드: 0 통과/질의 응답, 1 위반, 2 사용 오류나 사용할 수 없는 입력.

## 인증과 baseline

- 모든 개념과 용어는 `proposed`로 시작합니다. `certified`로 바꾸는 것은 리뷰된 PR을 통해 메인테이너만 할 수 있고, AI가 인증하지 않습니다.
- `known-issues.json`의 각 항목은 소유자, 사유, `review_by`를 가집니다. CI는 새 위반, 더 이상 재현되지 않는 항목, 만료된 항목에서 실패하고, `review_by` 14일 이내는 경고만 냅니다.

## 원문 및 권위 소스 (Canonical Source)

- [Portfolio Ontology](https://github.com/dasomel/openforge/blob/main/docs/ontology.md)
- [`ontology/`](https://github.com/dasomel/openforge/tree/main/ontology)

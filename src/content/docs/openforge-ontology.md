---
title: 포트폴리오 온톨로지
description: 포트폴리오 레지스트리에 공유 의미를 부여하는 OpenForge 온톨로지 — 개념, 통제 어휘, 관계 의미론, 그래프 검사, 영향 질의와 Rust 엔진.
project: OpenForge
path: openforge/ontology
order: 1042
lastModified: 2026-12-30
---

# 포트폴리오 온톨로지

> 기준 버전: OpenForge main d275f05 (2026-12-28) · 2026-12-30 확인

온톨로지는 포트폴리오 레지스트리에 **공유된 의미**를 부여합니다. 어떤 개념이 있는지, 각 필드가 어떤 값을 가질 수 있고 그 값이 무엇을 뜻하는지, 레지스트리 필드가 어떤 개념에 대응하는지를 정의합니다. 데이터는 `ontology/`에, 엔진은 Rust 크레이트 `crates/openforge-ontology`에 있고 CI에서 검증됩니다.

## 구현 상태

- **구현됨**: Phase 1(어휘, 스키마 검증, baseline), Phase 2(관계 의미론, 그래프 검사, 영향 질의), 관계 공리·데이터 공리 규칙·파생 간선 provenance·remedy 힌트·외부 정렬, 포트폴리오 위키 export(`wiki/`)와 신선도 검사
- **미구현**: Phase 3–4는 로드맵입니다. 예를 들어 bitemporal 모델과 후보 용어 흐름은 설계만 기록되어 있습니다. Phase 4(AI/MCP 의미 질의)의 첫 소비자는 위키이며, 그 이상의 질의는 시작하지 않았습니다.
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

개념에는 Project, Capability, Role, Category, Relationship, Standard, Decision(ADR), SecuritySignal, LegacyEvidence, ExternalContribution, Milestone, ProjectStatus, Maintainer 등이 있습니다. `Domain`은 통제 어휘 `domain`의 주제 태그이며, 어휘에 없는 값은 `unknown-term`으로 실패합니다. `SecuritySignal`은 EARL `TestResult`에 `close`로 정렬되어 있습니다.

## 관계 의미론

| 유형 | 의미 | 사용 |
|---|---|---|
| `consumes` / `provides` | 한 관계를 양 끝에서 본 것. 영향은 제공자에서 소비자로 흐름 | active |
| `standardizes` | 출발점이 대상에 영향을 줄 규칙을 게시 | active |
| `reference-implementation` | 출발점의 경험이 대상 표준의 재사용 규칙으로 이어짐 | active |
| `shared-contract` | 강한 의존 없이 공유하는 이식 가능한 계약(대칭) | active |
| `depends-on`, `implements`, `security-impact`, `control-surface` | 예약됨, 현재 간선 없음 | reserved |

예약 유형 중 `implements`는 대상이 게시한 사양·인터페이스·기능 계약을 따르며 호출하지 않고 자체 구현을 만드는 관계이고, `control-surface`는 사람이 대상의 상태를 보거나 바꾸는 UI·CLI·운영 콘솔 관계입니다. `relations.json`의 `transitive`는 영향 경로가 간선을 지나 이어질 수 있다는 뜻이며, OWL 전이 속성 주장이 아닙니다.

## 명령

```bash
openforge ontology validate --format json
openforge ontology graph
openforge ontology impact narwhal --min-impact medium
openforge ontology export --check
```

- `validate`: 정의 간 모순을 먼저 검사하고(`ontology-inconsistent`는 baseline 불가), 레지스트리 값이 어휘에 없으면 `unknown-term`으로 실패합니다.
- `graph`: `relationships.json` 간선과 `capability-ownership.json` 소유 관계로 그래프를 만들고, 정의되지 않은 유형, 알 수 없는 끝점, 소유-간선 누락, 자기 루프·비대칭 위반·전이 순환을 검사합니다. 역방향 간선은 저장하지 않고 파생하며 provenance(`via`, `premises`)를 붙입니다.
- `impact`: 한 프로젝트의 변경이 영향 전파 간선을 따라 닿는 프로젝트와 경로를 나열합니다. 경로의 강도는 가장 약한 간선의 영향도입니다.
- `export [--out <dir>] [--check]`: 포트폴리오 위키를 생성합니다(아래 절).
- 공통 플래그: `--source-root`, `--today YYYY-MM-DD`(재현 가능한 결과), `--format text|json`, `--ontology-dir`. 종료 코드: 0 통과/질의 응답, 1 위반, 2 사용 오류나 사용할 수 없는 입력.

## 위키 export

`openforge ontology export`는 에이전트와 사람이 JSON 대신 읽는 Markdown 위키를 `wiki/`(기본 `--out`은 `<source-root>/wiki`)에 씁니다. 프로젝트·기능·관계 유형·개념마다 한 페이지와 `index.md`이며, 저장소에는 README를 제외하고 54쪽이 커밋되어 있습니다.

- 각 페이지는 **facts 블록**(레지스트리·`graph`·`impact`에서 생성, 손으로 고치지 않음)과 **narrative 블록**(사람과 LLM 초안의 산문, export가 그대로 보존)으로 나뉩니다. facts에는 날짜, commit hash, 자주 바뀌는 레지스트리 필드(`status`, `adoption_percent`)를 넣지 않습니다.
- `--check`는 아무것도 쓰지 않고 바뀔 페이지가 있으면 종료 코드 1입니다. 대응 항목이 없는 낡은 페이지는 보고만 하고 지우지 않습니다. 종료 코드는 0 최신, 1 drift·낡은 페이지, 2 사용할 수 없는 입력입니다.
- CI(`rust-quality`)가 `export --check`를 실행하므로 `portfolio/`나 `ontology/` 변경은 같은 변경에서 `wiki/`를 다시 생성해야 합니다.
- [온톨로지 연구 워크플로](/oss/openforge/reference/workflows)가 프로젝트 페이지의 narrative를 `> **Draft (proposed):**` 줄이 붙은 초안으로 제안할 수 있고, 리뷰어가 근거를 확인한 뒤 그 줄을 지웁니다. 리뷰된 본문은 덮어쓰지 않습니다.
- 현재 narrative 상태: `index.md`를 뺀 53쪽 중 50쪽에 리뷰를 마친 narrative가 있고, 초안 줄이 남은 페이지는 없습니다. 프로젝트·기능·관계 유형·개념 페이지를 다섯 쪽 안팎씩 묶어 초안 PR과 리뷰 표시 PR을 번갈아 올리는 방식으로 채웠습니다(#244–#265). 최근 등록된 `kairos`, `cka-lab`, `oss-agent-toolkit` 프로젝트 페이지는 아직 narrative가 비어 있습니다.
- `scripts/ontology/check_wiki_freshness.py`는 초안이 14일 넘게 방치되었거나, 리뷰된 narrative보다 facts가 나중에 바뀌었거나, 180일 넘게 그대로인 경우 경고합니다(git 이력 기준, CI에서는 경고 전용).

## 외부 표준 정렬

개념은 `alignments[]`로 널리 쓰이는 외부 어휘와 연결됩니다. `match`는 `exact|close|broader|narrower|related` 중 하나이며 개념 쪽에서 읽습니다(`broader`는 외부 용어가 더 넓다는 뜻). 외부 용어 데이터는 내려받거나 가져오지 않고 IRI만 기록하며, 형식은 스키마가 검사합니다. 2026-12 재검토에서 용어 정의와 매핑을 이 외부 표준들과 대조해 다듬었습니다(#266, #268–#271).

| 개념 | 외부 용어 | match |
|---|---|---|
| Project | `http://usefulinc.com/ns/doap#Project` | close |
| Project | `https://schema.org/SoftwareSourceCode` | related |
| Maintainer | `http://xmlns.com/foaf/0.1/Agent`, `http://www.w3.org/ns/prov#Agent` | broader |
| Decision, LegacyEvidence, SecurityFinding | `http://www.w3.org/ns/prov#Entity` | broader |
| Standard | `http://purl.org/dc/terms/Standard` | close |
| SecuritySignal | `http://www.w3.org/ns/earl#TestResult` | close |

## 인증과 baseline

- 모든 개념과 용어는 `proposed`로 시작합니다. `certified`로 바꾸는 것은 리뷰된 PR을 통해 메인테이너만 할 수 있고, AI가 인증하지 않습니다. `scripts/ontology/certify_terms.py`는 검토를 마친 메인테이너가 인증 필드를 일괄 기입하는 도구이며, commit이나 PR 생성은 하지 않습니다. 2026-12-27 커밋 `69c4f59`로 검토 대상 147개 항목이 `certified`(인증 일자 2026-12-22)가 되었고, 예약 관계 유형 4종은 `relations.json`과 `relationship-type` 어휘에서 `proposed`로 남아 있습니다.
- `known-issues.json`의 각 항목은 소유자, 사유, `review_by`를 가집니다. CI는 새 위반, 더 이상 재현되지 않는 항목, 만료된 항목에서 실패하고, `review_by` 14일 이내는 경고만 냅니다.

## 원문 및 권위 소스 (Canonical Source)

- [Portfolio Ontology](https://github.com/dasomel/openforge/blob/main/docs/ontology.md)
- [`ontology/`](https://github.com/dasomel/openforge/tree/main/ontology)

---
title: 시작하기
description: 가장 작은 유용한 채택부터 시작해 OpenForge 표준을 검증하며 적용하고, 성숙도 평가 CLI로 격차를 확인하는 방법.
project: OpenForge
path: openforge/getting-started
order: 1002
lastModified: 2026-12-11
---

# 시작하기 (Getting Started)

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

OpenForge 채택 가이드의 첫 문장은 다음과 같습니다. **"모든 템플릿을 한 번에 복사할 때가 아니라, 한 저장소가 표준 하나를 채택하고 검증하고 격차를 이해할 때 OpenForge가 성공한다."**

## 1. 가장 작은 유용한 채택

문서 구조, 보안 정책, ADR 거버넌스, 에이전트 행동, CI/공급망 정책, 디자인 시스템 거버넌스처럼 **구체적인 필요 하나**를 고릅니다.

1. 해당 표준/템플릿을 읽습니다.
2. 저장소 하나에 가장 작은 일관된 변경을 적용합니다.
3. 관련 validator/audit을 실행합니다.
4. 증거와 격차를 리뷰합니다.
5. 실제 저장소 필요를 해결할 때만 다음 표준을 채택합니다.

문서 개수보다 **Time to First Verified Success**(첫 검증 성공까지의 시간)를 우선합니다. 저장소가 유지할 수 없는 통제를 대량으로 복사하지 않고, 저장소별 런타임·보안·증거 경계를 유지한 채 채택합니다.

## 2. 템플릿을 시작점으로 쓰기

템플릿은 그대로 붙여 넣는 설정이 아니라 조정 가능한 기준선입니다([ADR-0010](https://github.com/dasomel/openforge/blob/main/docs/adr/0010-reusable-templates-are-adaptable-baselines.md)).

```bash
git clone https://github.com/dasomel/openforge.git

# 예: 저장소 지침과 PR 템플릿
cp openforge/templates/AGENTS.md AGENTS.md
mkdir -p .github
cp openforge/templates/github/pull_request_template.md .github/

# 예: README 골격 (한국어 쌍은 직접 README-ko.md로 작성)
cp openforge/templates/design/README-template.md README.md

# 예: CI 워크플로 시작점
mkdir -p .github/workflows
cp openforge/templates/workflows/ci.yml .github/workflows/ci.yml
```

`templates/github/`에는 이슈 템플릿이 없고 PR 템플릿, 보안 CODEOWNERS 샘플, 에이전트 계약 게이트, 병합 브랜치 정리 워크플로가 있습니다. 전체 구조는 [템플릿 카탈로그](/oss/openforge/templates)를 참고하세요.

## 3. 성숙도 평가로 격차 확인

`openforge` CLI는 표준을 결정론적 규칙으로 평가합니다. 아직 릴리스 태그가 없으므로 소스에서 빌드합니다.

```bash
cd openforge
cargo build --locked --release --bin openforge
./target/release/openforge assess /path/to/repo --format json --output assessment.json
./target/release/openforge assess /path/to/repo --fail-under 70
```

L2 실행 프로브(`--run-execution`)와 L3 Kubernetes 런타임 증거(`--runtime`)는 명시적으로 켜야 합니다. 자세한 내용은 [성숙도 평가 CLI](/oss/openforge/assessment)를 참고하세요.

## 4. 포트폴리오 점수를 읽는 법

OpenForge 포트폴리오 점수는 **표준 준수 증거**이지 제품 성숙도, 품질, 인기도, 외부 채택 점수가 아닙니다. 점수가 낮다는 것은 표준이 해당되지 않거나 아직 채택하지 않았다는 뜻일 수 있습니다.

## 5. 에이전트 엔지니어링 경로

```text
Instructions -> Skills -> Behaviors -> Evidence -> Traces -> Evals -> CI/Policy
```

행동/평가 도구는 관찰 가능한 구조화된 증거를 평가하며, 숨겨진 추론 과정을 요구하거나 검사하지 않습니다. 시작점은 [에이전트 엔지니어링 표준](/oss/openforge/standards/agent-engineering)입니다.

## 원문 및 권위 소스 (Canonical Source)

- [OpenForge Adoption Guide](https://github.com/dasomel/openforge/blob/main/docs/ADOPTION-GUIDE.md)
- [Maturity Assessment](https://github.com/dasomel/openforge/blob/main/docs/maturity-assessment.md)

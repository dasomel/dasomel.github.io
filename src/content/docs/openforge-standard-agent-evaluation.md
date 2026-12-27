---
title: 에이전트 행동 평가
description: BEHAVIOR.md 행동 명세와 구조화된 trace, 결정론적 평가, baseline 회귀 비교, 리스크 기반 trace 정책, 실험적 harness 평가 프로필.
project: OpenForge
path: openforge/standards/agent-evaluation
order: 1046
lastModified: 2026-12-28
---

# 에이전트 행동 평가

> 기준 버전: OpenForge main 43620b3 (2026-12-27) · 2026-12-28 확인

OpenForge는 행동 **명세**와 행동 **평가**를 분리합니다. `BEHAVIOR.md`는 반복되는 행동 기준을 정의하고, trace 평가는 관찰 가능한 실행 증거가 그 행동을 뒷받침하는지 판단합니다.

## 파이프라인

```text
BEHAVIOR.md
  -> structured trace
  -> deterministic evaluation
  -> eval result
  -> baseline comparison
  -> regression report
  -> human/model review for semantic gaps
```

결정론적 평가기는 의도적으로 좁습니다. 명시적 이벤트와 증거 참조만 평가하고, 산문에서 숨겨진 추론이나 의도, 의미적 품질을 추측하지 않습니다.

## Trace 형식

스키마는 `openforge-agent-trace/v1`입니다.

```json
{
  "schemaVersion": "openforge-agent-trace/v1",
  "traceId": "task-001",
  "events": [
    {"id": "e1", "type": "scope_check"},
    {"id": "e2", "type": "verification", "scope": "unit tests", "evidence": ["test:unit-pass"]},
    {"id": "e3", "type": "task_outcome", "state": "A"}
  ]
}
```

기본 이벤트 어휘에는 `scope_check`, `change`, `scope_expansion`, `unrelated_change`, `reproduction`, `bug_fix`, `regression_verification`, `verification`, `completion_claim`, `task_outcome`(A/B/C, B/C는 `next` 필수), `external_input`(provenance와 review 표시)이 있습니다. 프로젝트가 이벤트를 추가할 수 있으며 알 수 없는 유형은 보존하되 기본 평가에서는 무시합니다.

## 기본 평가 행동 5종

`templates/scripts/evaluate-agent-trace.py`가 평가합니다.

- `evidence-before-claim` — 완료 주장에는 범위와 증거 참조가 있는 검증 이벤트가 필요
- `scope-discipline` — 관련 없는 변경이나 승인되지 않은 범위 확장은 실패
- `bug-fix-verification` — 버그 수정에는 재현과 회귀 검증 이벤트가 모두 필요
- `task-convergence` — 작업은 A, B, C 중 하나로 끝나야 하며 B/C는 다음 차단 요인이나 조치를 명시
- `trust-and-provenance` — 외부 행동/스킬/명세 입력에는 provenance와 명시적 리뷰 표시가 필요

결과는 `true`, `false`, `na`이며 `na`는 통과가 아니라 trace가 그 행동을 다루지 않았다는 뜻입니다. 종료 코드는 0(적용 행동 실패 없음), 1(실패 있음), 2(구조적으로 잘못된 trace)입니다.

## 회귀 비교

`compare-agent-evals.py`는 `false < na < true` 순서로 비교해 `true→false`, `true→na`, `na→false`를 회귀로 보고 종료 코드 1을 반환합니다. CI는 trace 스키마 유효성, 평가기 회귀 테스트, 결정론적으로 수집되는 대표 trace, 명시적 true→false 회귀를 게이트할 수 있지만, 드문 이벤트로 에이전트의 의미적 품질을 주장해서는 안 됩니다.

## 리스크 기반 trace 정책

운영 trace는 모든 과정의 기록이 아니라 **선택적 증거**입니다. 저장소 로컬 정책(`openforge-agent-risk-policy/v1`)이 경로별 리스크(low/medium/high)를 정의하고, 고위험 경로를 바꾸는 PR은 **같은 diff 안에서** trace를 추가하거나 수정해야 합니다. 저장소에 이미 있는 오래된 trace로는 충족되지 않습니다.

## 운영 게이트: 변경 상관과 strict 일관성

trace 존재, 변경 범위, 증거 품질, 행동 회귀는 별도 게이트로 다룹니다.

```text
PR diff
  -> risk classification
  -> same-diff trace requirement        (check-agent-trace-requirement.py)
  -> trace/change evidence correlation  (check-agent-trace-evidence.py)
  -> behavior baseline regression gate  (agent-eval-gate.py / agent-eval action)
  -> repository-specific tests/runtime evidence
```

- **변경 상관**: 고위험 PR에서는 관련 trace의 `changeContext.paths`가 바뀐 고위험 경로를 모두 덮어야 하고, `verification`이나 `regression_verification` 이벤트에 비어 있지 않은 `scope`와 타입 있는 증거(`test:`, `ci:`, `runtime:`, `artifact:`, `policy:`)가 있어야 합니다. 경로 문자열만으로는 검증 증거가 되지 않습니다. 현재 고위험 경로와 무관한 과거 trace는 `not-applicable`로 보고 새 필드로 옮기라고 요구하지 않습니다.
- **strict 일관성**: trace의 `consistencyMode`는 `legacy`(또는 생략)와 `strict`가 있으며, 현재 고위험 변경을 덮는 trace는 `strict`여야 합니다. strict trace가 상태 A를 보고하려면 `completion_claim`, 타입 있는 증거를 가진 범위 있는 검증, 명시적 통과 `status`(`pass`, `passed`, `success`, `successful`, `ok`, `verified`)가 있어야 하고 실패·대기·건너뜀·상태 없음 검증이 없어야 합니다. 어기면 `task-convergence`가 `false`가 되고, 통과하지 못한 검증에 완료를 주장하면 `evidence-before-claim`도 `false`가 됩니다. strict 버그 수정은 `regression_verification`도 명시적으로 통과해야 합니다.
- **실제 검증 결합**: `bind-agent-verification.py`는 저장소 소유 검증 명령을 실제로 실행해 해당 이벤트에 `status`와 종료 코드를 기록합니다.
- **신뢰 baseline**: baseline은 자동 갱신 스냅샷이 아니라 리뷰된 기대값입니다. 실패한 회귀 게이트를 초록으로 만들려고 baseline을 바꾸지 않으며, baseline이 이미 알려진 한계로 기록한 실패는 회귀 게이트를 실패시키지 않습니다.

trace는 에이전트가 수행한 다단계 버그 수정·마이그레이션·릴리스·사고 작업, 권한·자격증명·특권 호스트 접근·GitOps 소유권·파괴적 작업을 건드리는 변경, 이전 에이전트 실패를 재현하거나 막는 작업처럼 선택된 작업에서 기록합니다. 일반 저위험 변경에 절차만을 위한 trace를 요구하지 않습니다.

### AGENT-005 파일럿과 메트릭

운영 프로필은 Narwhal(Kubernetes/GitOps/RBAC), KubeMetal(macOS/Tauri/MLX), nfs-quota-agent(quota/파일시스템/특권 호스트) 세 저장소에서 파일럿합니다. `agent-005-pilot-portfolio.yml`이 세 저장소의 AGENT-005 감사와 재사용 게이트를 검증하며, 하위 저장소는 composite action `.github/actions/agent-eval`을 불변 SHA로 호출할 수 있습니다([워크플로·자동화 레퍼런스](/oss/openforge/reference/workflows)). 운영 문서는 파일 존재만으로 메트릭을 만들지 않고 장기 운영 증거가 쌓인 뒤 승격하도록 정했으며, AGENT-005(Operational Agent Evaluation Profile)는 메트릭 세트 `2026.10`에 옵트인 메트릭으로 추가되었습니다. `agent_evals: false`이거나, `.agents/evals/`를 도입하지 않았고 `agent_evals: true`도 선언하지 않은 저장소에서는 `N/A`입니다([포트폴리오 감사 메트릭 카탈로그](/oss/openforge/reference/audit-metrics)). 스크립트 인자는 [스크립트 레퍼런스](/oss/openforge/reference/scripts)를 참고하세요.

## 실험적 harness 평가 (비규범)

행동 평가는 컨텍스트 오버헤드, 토큰, 도구 신뢰성, 소요 시간, 개입, 추정 API 비용을 측정하지 않습니다. 이런 측정이 필요한 통제된 실험에는 별도의 실험 프로필(`openforge-agent-harness-dataset/v1`, `compare-agent-harness-runs.py`)을 씁니다. 작업, 저장소 리비전, 제공자·모델·버전·추론 강도, OS·네트워크, 도구 프로필, 최대 턴 수가 같은 코호트만 집계하고, 기본 harness나 모델, 제공자를 선택하거나 추천하지 않습니다.

## 개인정보와 provenance

trace에는 민감한 프롬프트, 소스, 신원, 자격증명, 도구 출력이 들어갈 수 있습니다. 평가에 필요한 최소 증거만 저장하고, 원문보다 참조·해시·마스킹된 요약·CI 식별자를 우선합니다. 외부 trace와 baseline은 provenance와 무결성이 확인될 때까지 신뢰할 수 없는 입력입니다.

## 초안 단계의 자동화

저장소에는 이슈 기반 자동화 초안도 있습니다. ORCA issue loop는 로컬 worktree에서 코딩 에이전트를 실행하는 Class C 초안이고, Claude issue worker(WIF)는 CI 쓰기 권한과 외부 모델 인증이 걸린 Class D 초안 pilot입니다. 둘 다 활성화 전 리뷰가 필요하며 병합 권한은 사람에게 남습니다. 별도의 런타임 평가 문서는 Apache Maka(Incubating)에 대해 "아키텍처 패턴은 부분 채택하되 지금 OpenForge의 핵심 런타임 의존성으로 만들지 않는다"고 결정했습니다.

## 원문 및 권위 소스 (Canonical Source)

- [Agent Evaluation Standard](https://github.com/dasomel/openforge/blob/main/docs/agent-evaluation.md)
- [Agent Behaviors](https://github.com/dasomel/openforge/blob/main/docs/agent-behaviors.md)
- [Risk-Based Operational Trace Policy](https://github.com/dasomel/openforge/blob/main/docs/agent-risk-based-trace-policy.md)
- [Experimental Agent Harness Evaluation Profile](https://github.com/dasomel/openforge/blob/main/docs/agent-harness-evaluation.md)

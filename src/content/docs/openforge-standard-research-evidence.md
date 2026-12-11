---
title: 연구 증거 수집
description: 일상 개발 중 재현 가능한 엔지니어링 증거를 보존하는 표준 — 신규 증거와 레거시 증거의 2트랙, 기록 규칙, 공개 증거 게이트, v1 스키마, 레코더·백필 도구.
project: OpenForge
path: openforge/standards/research-evidence
order: 1054
lastModified: 2026-12-11
---

# 연구 증거 수집

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

OpenForge 프로젝트는 일상 개발 중에 재현 가능한 엔지니어링 증거를 보존해, 나중의 실증 분석·기술 보고서·논문을 사후 재구성이 아니라 이력 데이터로 만들 수 있게 합니다.

## 핵심 증거

가능하면 자동으로 수집합니다.

- **Git 이력**: 커밋, PR, 이슈, 릴리스, 기여자, 변경 크기, 리드/사이클 타임
- **검증**: test/lint/build 수, pass/fail/skip 합계, 소요 시간, 재시도, flaky 실패, 정확한 revision과 환경
- **배포/설치**: 시작·종료 시각, 소요 시간, 성공/실패 단계, 재시도, 환경 프로필, 버전
- **신뢰성**: 장애 분류, 탐지·복구 시각, 롤백/재시도 결과, MTTR 계산이 가능한 타임스탬프
- **런타임**: CPU, 메모리, 스토리지, 네트워크, 시작/응답 지연
- **에이전트 보조 개발**: 제품/버전 수준의 에이전트·도구·모델 식별자, 작업 유형, 시도 횟수, 성공/실패, 사람 개입, 리뷰 수정, CI 재시도, 최종 검증 결과
- **릴리스/채택**: 릴리스 주기, 업그레이드/마이그레이션 결과, 호환성 검사

## 신규 + 레거시 증거 2트랙

모든 구현·버그 수정·검증·릴리스·실험·문서 작업은 두 트랙을 따릅니다.

1. **신규 증거**: 현재 작업이 만든 측정과 결과를 가능하면 기록합니다.
2. **발견 시 레거시 증거**: 기존 QA 보고서, 테스트 출력, 벤치마크, CI 결과, lessons log, 호환성 매트릭스 등을 만나면 원본을 보존하고 분석용으로 등록·분류합니다.

포트폴리오 수준 레거시 카탈로그는 `portfolio/legacy-evidence-catalog.json`(스키마 `openforge-legacy-evidence-catalog/v1`)입니다. 기준 시점에 항목 204개가 있고 `pending_repositories`는 비어 있습니다. 각 항목은 `repository`, `path`, `evidence_date`, `evidence_class`, `evidence_strength`, `environment_scope`, `metrics_or_facts`, `limitations`, `future_paper_use`, `privacy_review`, `availability`를 가집니다. 후보 목록은 `templates/scripts/inventory-legacy-evidence.py`로 만들고 `--validate`로 검증합니다. 원본 아티팩트는 옮기거나 다시 쓰지 않으며, 기록되지 않은 값(소요 시간, 자원 사용, 에이전트 개입, 토큰 사용 등)을 채워 넣지 않습니다.

## 기록 규칙

1. 수작업 주장보다 기계가 만든 구조화 레코드(JSON/JSONL/CSV, CI 아티팩트)를 우선합니다.
2. 모든 새 측정은 타임스탬프, revision, 테스트/워크로드 정의, 스키마 버전, 환경 메타데이터로 추적 가능해야 합니다.
3. 실패한 시도와 부정적 결과도 보존합니다.
4. 메트릭 정의를 안정적으로 유지하고, 바뀌면 스키마/메트릭 버전을 올립니다.
5. 관찰하지 않은 과거 값을 만들거나 추정하지 않습니다.
6. 작업이 명시적으로 요구하지 않는 한 개발을 크게 늦추는 측정은 피합니다.
7. 대량 원시 로그는 CI 아티팩트 보존 기간을 쓰고, 지속 레코드는 작으면 커밋합니다.
8. 장기 레코드는 append-only JSONL을 선호하고, 정정은 새 레코드로 연결합니다.

## 공개 증거 게이트

공개 저장소에 올리는 증거에는 비밀번호, 토큰, 쿠키, 개인 키, 인증 헤더, 비밀이 담긴 kubeconfig, 우발적 개인정보가 없어야 합니다. 공개 전에 다음을 수행합니다.

1. 정식 스키마를 쓰는 경우 버전 스키마로 검증
2. 자격 증명·키·토큰·개인정보 패턴 검사
3. 자유 형식 필드가 무제한 로그 저장소가 되지 않았는지 검토
4. 제3자/비공개 환경 증거는 추가 공개 검토
5. 안전하게 검토할 수 없으면 원본 대신 안전한 요약만 보존

## 정식 스키마 (v1)

```text
schema_version, timestamp, repository, revision, event_type, task_or_test,
result, duration_ms, environment, attempt, human_interventions,
review_corrections, ci_retries, metadata
```

`event_type`은 `build`, `test`, `install`, `deploy`, `runtime`, `recovery`, `agent_task`, `release`, `benchmark` 같은 통제된 값이고, `result`는 `pass`, `fail`, `partial`, `cancelled`, `skipped` 중 하나입니다. `duration_ms`는 측정값이며 추정하지 않습니다. 스키마는 `schemas/research-evidence-v1.schema.json`에 있습니다. 명시적 하네스 실험에는 별도의 Experimental Agent Harness Evaluation Profile을 씁니다.

## 도구

- **레코더와 검증기**: `templates/scripts/record-evidence.py`, `check-research-evidence.py`를 프로젝트의 `scripts/research/`로 복사합니다. 검증기는 v1 스키마, UTC 타임스탬프, 비밀 패턴, revision이 로컬 커밋으로 존재하는지를 확인합니다. 알려진 과거 무효 라인은 `research/evidence/known-invalid.json`에 `{file, line, sha256, reason}`으로 등록합니다.
- **GitHub Actions 백필**: `templates/scripts/backfill-actions-evidence.py`가 완료된 워크플로 실행을 읽어 staging에 기록합니다. 이때 `duration_ms`는 `updated_at - run_started_at` 간격이며 작업 실행 시간과 같지 않습니다.
- **주간 백필**: `templates/workflows/research-evidence-backfill.yml`이 매주 월요일 00:17 UTC에 실행됩니다. 전달 방식은 저장소별 `EVIDENCE_DELIVERY`(`push` 또는 `pr`)로 명시합니다. `GITHUB_TOKEN`으로 만든 PR은 다른 워크플로를 트리거하지 않으므로 소유자가 병합합니다.

```text
research/
  README.md
  evidence/YYYY-MM.jsonl
  experiments/<experiment-id>/
```

## 범위 제외

`portfolio/research-evidence-scope.json`은 포트폴리오 제외 항목을 기록합니다. 소유자 요청에 따라 `dasomel/cka-lab`은 증거 수집, 백필, 완전성 감사에서 제외되며, 기존 과거 아티팩트는 그대로 둡니다.

## 원문 및 권위 소스 (Canonical Source)

- [Research Evidence Collection Standard](https://github.com/dasomel/openforge/blob/main/docs/research-evidence.md)
- [Legacy Evidence Catalog](https://github.com/dasomel/openforge/blob/main/docs/legacy-evidence-catalog.md)
- [연구 증거 수집 (한국어)](https://github.com/dasomel/openforge/blob/main/docs/research-evidence-ko.md)

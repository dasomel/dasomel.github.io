---
title: 성숙도 평가 CLI
description: 표준을 결정론적 증거 기반 결과로 바꾸는 openforge Rust CLI — L1 저장소, L2 실행, L3 런타임 평가와 프로필, 정책, 비교, baseline, 보정.
project: OpenForge
path: openforge/assessment
order: 1040
lastModified: 2026-12-28
---

# 성숙도 평가 CLI

> 기준 버전: OpenForge main 43620b3 (2026-12-27) · 2026-12-28 확인

OpenForge Maturity Assessment는 **재현 가능한 규칙과 관찰 가능한 증거**로 OSS·플랫폼 엔지니어링 성숙도를 측정합니다. 결정론적 평가는 AI 모델, 외부 SaaS, 주관적 채점에 의존하지 않으며, 같은 입력과 같은 버전의 규칙 세트에서는 같은 결과가 나와야 합니다.

## 설치

Rust CLI(`openforge` 패키지, edition 2024, rust-version 1.85)이며 바이너리는 `openforge`, `openforge-baseline`, `openforge-cli`입니다. `release-rust.yml`이 `v*` 태그에서 linux/darwin amd64/arm64 tarball과 sha256을 게시하도록 구성되어 있지만, 2026-12-11 기준 릴리스 태그가 없으므로 소스에서 빌드합니다.

```bash
git clone https://github.com/dasomel/openforge.git
cd openforge
cargo build --locked --release --bin openforge
```

## 명령

```bash
openforge assess . --format json --output openforge-assessment.json
openforge assess . --fail-under 70                      # 기준 미달 시 종료 코드 2
openforge assess . --run-execution --format json        # L2
openforge assess . --runtime --kube-context my-cluster  # L3
openforge compare baseline.json current.json --fail-on-regression
openforge calibrate assessment.json expectations.json --require-complete
openforge baseline create current.json
openforge baseline check .openforge/baseline.json current.json --require-compatible
openforge ontology validate
```

하위 명령 없이 `openforge .` 형태로 호출하는 기존 방식도 계속 지원합니다. `--rules`, `--namespace`, `--post-restore-spec`, `--output`을 포함한 전체 플래그와 정책·보정·복구 검증 파일 형식, `OPENFORGE_NOW` 환경 변수는 [CLI 레퍼런스](/oss/openforge/reference/cli)에, 규칙별 ID·가중치·판정 기준은 [평가 규칙 카탈로그](/oss/openforge/reference/assessment-rules)에 정리했습니다.

## 평가 계층

| 계층 | 내용 | 활성화 |
|---|---|---|
| L1 Repository | 문서, 거버넌스, 보안, CI/CD, 릴리스, 플랫폼 패키징 등 저장소 증거. `rules/maturity-v0.1.json`의 20개 규칙(Platform 6, Documentation 3, Governance 3, Security 3, CI/CD 3, Release 2)과 웹 자산 규칙 `WEB-001`~`WEB-007` | 기본 |
| L2 Execution | 신뢰된 내장 프로브. Rust `EXE-RUST-001`~`003`(cargo check, test, clippy `-D warnings`), Go `EXE-GO-001`~`003`(go build, test, vet) | `--run-execution` |
| L3 Runtime | 읽기 전용 `kubectl get` 기반 Kubernetes 증거. `RT-000`~`RT-036`: 가용성, probe·리소스, PDB/NetworkPolicy 적용률, deprecated API, RBAC·Pod 보안, PVC·CSI, cert-manager 인증서, Velero 백업·복구, Prometheus·타깃·Alertmanager, Argo CD/Flux, 사후 복구 검증, 스케줄링·용량·안정성, HPA·롤아웃, 워크로드 | `--runtime` |
| Web 런타임 | 불변 캐시 정책 `WEB-008`, 캐시 효과 `WEB-009` | `--web-cache-url`, `--web-cache-effectiveness-url` |

런타임 API가 없거나 권한이 없으면 점수를 임의로 낮추지 않고 `SKIP`으로 기록합니다. 저장소 성숙도와 런타임 성숙도는 섞으면 증거 경계가 가려지는 곳에서는 별도 차원으로 유지합니다.

## 점수와 등급

| 점수 | 등급 | 수준 |
| ---: | :---: | --- |
| 90–100 | A | L5 Optimizing |
| 80–89.9 | B | L4 Resilient |
| 70–79.9 | C | L3 Production |
| 55–69.9 | D/E | L2 Managed |
| 35–54.9 | E | L1 Repeatable |
| 0–34.9 | E | L0 Initial |

이 등급은 인증이 아니라 특정 규칙 세트 버전이 관찰한 엔지니어링 증거를 설명합니다. 증거 강도는 `Declared < Configured < Executed < Runtime Verified` 방향으로 발전하는 것을 목표로 합니다. 판정 상태는 `PASS`, `FAIL`, `SKIP`, `NOT_APPLICABLE`, `WAIVED`이며 마지막 세 상태는 점수 분모에서 제외됩니다.

## 프로필과 정책

- 내장 프로필 `--profile`: `production`, `kubernetes-platform`, `repository`(런타임 제외), `oss-library`(Kubernetes 플랫폼/런타임 규칙 기본 제외)
- `--policy` 파일: `include_rules`/`exclude_rules` glob으로 적용 범위를 정하고, 규칙 ID·사유·만료일이 있는 **시한부 waiver**를 둡니다.
- 프로필은 가중치를 바꾸지 않고 적용 여부만 정합니다. 그래서 같은 프로필과 정책 fingerprint 사이의 비교가 의미를 가집니다.

## 비교, baseline, 보정

- `compare`: 규칙별로 `IMPROVED`, `REGRESSED`, `ADDED`, `REMOVED`, `UNCHANGED`와 그 밖의 상태 변화인 `CHANGED`로 분류하고, `--fail-on-regression`이면 회귀 시 종료 코드 2를 반환합니다.
- `baseline`: 평가 JSON을 리뷰 가능한 baseline으로 저장하고 비교합니다. 종료 코드는 0(통과), 2(`--fail-on-regression` 지정 시 회귀), 3(`--require-compatible`인데 스키마·규칙 세트·정책 신원이 바뀜), 1(입력 오류)입니다.
- `calibrate`: 실패 판정을 `true_finding`, `false_positive`, `not_applicable`, `accepted`로 라벨링해 규칙 정확도를 측정합니다. `--require-complete`는 분류되지 않은 활성 PASS/FAIL 규칙이 남으면 종료 코드 2를 반환합니다.

## AI 분석은 선택 사항

AI는 완료된 평가 결과를 해석하고, 영향 분석과 우선순위, 후속 검증, 규칙 개선을 제안할 수 있습니다. 그러나 점수나 PASS/FAIL을 바꾸거나, 증거를 만들어내거나, 대체 점수를 생성해서는 안 됩니다. 제공자 중립 프롬프트는 `prompts/detailed-assessment.md`이며, 기본 평가는 API 키나 네트워크를 요구하지 않습니다.

## 출력 형식

현재는 터미널 텍스트와 JSON입니다. SARIF, Markdown, HTML, GitHub Job Summary는 계획 단계입니다.

## 원문 및 권위 소스 (Canonical Source)

- [Maturity Assessment](https://github.com/dasomel/openforge/blob/main/docs/maturity-assessment.md)
- [Assessment Profiles](https://github.com/dasomel/openforge/blob/main/docs/assessment-profiles.md) · [Policy](https://github.com/dasomel/openforge/blob/main/docs/assessment-policy.md) · [Comparison](https://github.com/dasomel/openforge/blob/main/docs/assessment-comparison.md) · [Baseline](https://github.com/dasomel/openforge/blob/main/docs/assessment-baseline.md) · [Calibration](https://github.com/dasomel/openforge/blob/main/docs/assessment-calibration.md)
- [Ruleset `rules/maturity-v0.1.json`](https://github.com/dasomel/openforge/blob/main/rules/maturity-v0.1.json)

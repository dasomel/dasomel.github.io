---
title: 평가 규칙 카탈로그
description: openforge assess가 만드는 L1 저장소(DOC·GOV·SEC·CI·REL·PLT), 웹 자산(WEB), L2 실행(EXE), L3 런타임(RT) 규칙의 ID, 제목, 가중치와 판정 기준.
project: OpenForge
path: openforge/reference/assessment-rules
order: 1057
lastModified: 2026-12-28
---

# 평가 규칙 카탈로그

> 기준 버전: OpenForge main 43620b3 (2026-12-27) · 2026-12-28 확인

`openforge assess`가 판정하는 규칙 전체를 계층별로 정리했습니다. L1 규칙은 `rules/maturity-v0.1.json`에, 나머지는 바이너리 코드(`src/web_*.rs`, `src/execution.rs`, `src/runtime*.rs`)에 있습니다. 명령과 플래그는 [CLI 레퍼런스](/oss/openforge/reference/cli), 점수와 등급 해석은 [성숙도 평가 CLI](/oss/openforge/assessment)를 참고하세요.

## L1 저장소 규칙 (`maturity-v0.1`)

| ID | 카테고리 | 제목 | 가중치 | 검사 방식 |
|---|---|---|---:|---|
| `DOC-001` | Documentation | README 존재 | 8 | 파일 존재 |
| `DOC-002` | Documentation | 기여 가이드 존재 | 5 | 파일 존재 |
| `DOC-003` | Documentation | 변경 이력 유지 | 4 | 파일 존재 |
| `GOV-001` | Governance | 행동 강령 존재 | 4 | 파일 존재 |
| `GOV-002` | Governance | 이슈 템플릿 존재 | 4 | 파일 존재 |
| `GOV-003` | Governance | PR 템플릿 존재 | 4 | 파일 존재 |
| `SEC-001` | Security | 보안 정책 존재 | 8 | 파일 존재 |
| `SEC-002` | Security | 의존성 업데이트 자동화 설정 | 5 | 파일 존재 |
| `SEC-003` | Security | CI에 보안 스캔 존재 (`codeql`, `trivy`, `gosec`, `govulncheck`, `grype`, `semgrep`, `dependency-review-action`) | 7 | 내용 포함 |
| `CI-001` | CI/CD | CI 워크플로 존재 | 8 | 파일 존재 |
| `CI-002` | CI/CD | 자동 테스트 참조 | 7 | 내용 포함 |
| `CI-003` | CI/CD | lint 또는 정적 검증 참조 | 5 | 내용 포함 |
| `REL-001` | Release | 릴리스 자동화 존재 | 6 | 내용 포함 |
| `REL-002` | Release | 버전 정책 문서화 | 4 | 내용 포함 |
| `PLT-001` | Platform | Kubernetes 패키징 존재 | 5 | 파일 존재 |
| `PLT-002` | Platform | health probe 정의 | 5 | 내용 포함 |
| `PLT-003` | Platform | 리소스 requests/limits 정의 | 5 | 내용 포함 |
| `PLT-004` | Platform | 네트워크 격리 정책 존재 | 5 | 내용 포함 |
| `PLT-005` | Platform | 중단 보호(PDB 등) 존재 | 5 | 내용 포함 |
| `PLT-006` | Platform | 관측성 설정 존재 | 5 | 내용 포함 |

"파일 존재"는 `any_file`, "내용 포함"은 `contains` 검사입니다. 정확한 glob과 needle은 규칙 파일에 있습니다.

## 웹 자산 규칙 (WEB)

| ID | 제목 | 가중치 | 판정 |
|---|---|---:|---|
| `WEB-001` | 이미지 지연 로딩 | 4 | 이미지 사용처 중 해당 기능을 갖춘 비율로 부분 점수 |
| `WEB-002` | 이미지 크기 명시 | 5 | 같음 |
| `WEB-003` | 반응형 이미지 전략 | 6 | 같음 |
| `WEB-004` | 최신 이미지 형식 참조 | 4 | 같음 |
| `WEB-005` | 외부 이미지의 최적화/CDN 경로 사용 | 6 | 같음 |
| `WEB-006` | 외부 이미지 origin 제한 | 6 | 설정된 허용 origin과 외부 이미지 호스트 비교 |
| `WEB-007` | 이미지 불변 캐시 전략 증거 | 5 | 소스·설정에 `immutable`과 `max-age=31536000`(또는 `s-maxage`)가 있거나 `/_next/static/` 경로 |
| `WEB-008` | 런타임 이미지 엔드포인트의 불변 캐시 헤더 | 6 | `--web-cache-url`에 HEAD 1회. 성공 상태와 `immutable`, `max-age`/`s-maxage` 86,400초 이상 |
| `WEB-009` | 런타임 캐시 효과 관측 | 6 | `--web-cache-effectiveness-url`에 HEAD 2회. 두 번째 응답의 `Age`, `X-Cache-Hits`, `Cache-Status`, `CF-Cache-Status`, `X-Cache` 중 hit 신호 |

이미지 사용처는 `html`, `jsx`, `tsx`, `vue`, `svelte`, `astro`, `md`, `mdx` 등 텍스트 파일의 `<img>`, `<Image>`, Markdown 이미지에서 찾습니다. 해당 이미지가 없으면 `SKIP`입니다. `WEB-008`/`WEB-009`는 사용자가 준 `http`/`https` URL만 요청하며, URL의 사용자 정보는 거부하고, 리다이렉트를 따르지 않으며, 연결 5초·전체 10초 timeout을 둡니다. 옵션이 없으면 `SKIP`입니다.

## L2 실행 규칙 (EXE, `--run-execution`)

| ID | 감지 조건 | 명령 | 가중치 |
|---|---|---|---:|
| `EXE-RUST-001` | `Cargo.toml` | `cargo check --all-targets --all-features` | 8 |
| `EXE-RUST-002` | `Cargo.toml` | `cargo test --all-targets --all-features` | 8 |
| `EXE-RUST-003` | `Cargo.toml` | `cargo clippy --all-targets --all-features -- -D warnings` | 6 |
| `EXE-GO-001` | `go.mod` | `go build ./...` | 8 |
| `EXE-GO-002` | `go.mod` | `go test ./...` | 8 |
| `EXE-GO-003` | `go.mod` | `go vet ./...` | 6 |

`Cargo.toml`이 있으면 Rust 프로브만 씁니다. 각 판정에는 명령, 종료 코드, stdout/stderr의 마지막 8줄이 증거로 남습니다. 실행을 켜지 않으면 `SKIP`, 지원 생태계가 없으면 EXE 판정 자체가 없습니다.

## L3 런타임 규칙 (RT, `--runtime`)

| ID | 카테고리 | 제목 |
|---|---|---|
| `RT-000` | Runtime | 런타임 평가가 꺼져 있을 때 남는 `SKIP` 자리표시 |
| `RT-001` | Runtime Availability | 모든 노드 Ready |
| `RT-002` | Runtime Availability | 워크로드가 원하는 가용성 충족 |
| `RT-003` | Runtime Reliability | 컨테이너 health probe 정의 |
| `RT-004` | Runtime Operations | 컨테이너 requests/limits 정의 |
| `RT-005` | Runtime Reliability | PodDisruptionBudget 워크로드 적용률 |
| `RT-006` | Runtime Security | NetworkPolicy 워크로드 적용률 |
| `RT-007` | Runtime Compatibility | 실제 요청되는 deprecated API 없음 (apiserver `/metrics`) |
| `RT-008` | Runtime Security | 시스템 외 주체의 `cluster-admin` 바인딩 없음 |
| `RT-009` | Runtime Security | 시스템 외 주체에 와일드카드·RBAC 상승 권한 없음 |
| `RT-010` | Runtime Security | 고위험 Pod 보안 설정 없음 (`privileged`, `allowPrivilegeEscalation`, `hostNetwork`/`hostPID`/`hostIPC`, `hostPath`, 위험 capability 등) |
| `RT-011` | Runtime Storage | PVC가 정상 바인딩 |
| `RT-012` | Runtime Reliability | cert-manager 인증서 잔여 기간 30일 이상 |
| `RT-013` | Runtime Recovery | 168시간(7일) 이내 성공한 Velero 백업 |
| `RT-014` | Runtime Observability | Prometheus 인스턴스 가용 |
| `RT-015` | Runtime GitOps | Argo CD Application `Synced`/`Healthy`, Flux Kustomization·HelmRelease `Ready` |
| `RT-016` | Runtime Recovery | 30일 이내 완료된 Velero 복구 |
| `RT-017` | Runtime Observability | Prometheus scrape target 정상 |
| `RT-018` | Runtime Observability | Alertmanager 가용 |
| `RT-019` | Runtime Storage | CSI 드라이버 등록과 VolumeAttachment 정상 |
| `RT-020` | Runtime Storage | Ready 노드 전반에 CSI 노드 플러그인 등록 |
| `RT-021` | Runtime Recovery | 선언된 사후 복구 기능 프로브 성공 |
| `RT-022` | Runtime Scheduling | 스케줄러 제약으로 막힌 Pod 없음 |
| `RT-023` | Runtime Capacity | 노드에 활성 리소스 pressure 조건 없음 |
| `RT-024` | Runtime Availability | 복제 워크로드의 topology 분산 보호 선언 |
| `RT-025` | Runtime Stability | 재시작 5회 이상이나 `OOMKilled` 컨테이너 없음 |
| `RT-026` | Runtime Saturation | 컨테이너 CPU·메모리 사용량이 limit의 90% 미만 |
| `RT-027` | Runtime Capacity | 노드 CPU·메모리 사용량이 allocatable의 85% 미만 |
| `RT-028` | Runtime Autoscaling | HPA 제어 루프 정상 |
| `RT-029` | Runtime Autoscaling | HPA 현재 replica가 desired 충족 |
| `RT-030` | Runtime Autoscaling | HPA가 `maxReplicas` 아래 여유 유지 (`ScalingLimited` 아님) |
| `RT-031` | Runtime Rollout Safety | Deployment 롤아웃 진행 중 정체 없음 |
| `RT-032` | Runtime Rollout Safety | Deployment에 unavailable replica 없음 |
| `RT-033` | Runtime Rollout Safety | Deployment가 rolling update 예산을 명시 |
| `RT-034` | Runtime Workload Health | Deployment가 관측된 롤아웃 리비전을 노출 |
| `RT-035` | Runtime Workload Health | StatefulSet 롤아웃 수렴·Ready |
| `RT-036` | Runtime Workload Health | Job·CronJob 실행 상태 정상 |

- `--namespace`는 워크로드·Pod·PVC·인증서·백업 같은 네임스페이스 단위 검사에 적용되고, 노드·RBAC·CSI·GitOps·관측성·복구(`RT-016`)처럼 클러스터 단위 검사에는 적용되지 않습니다.
- CRD(cert-manager, Velero, Prometheus Operator, Argo CD, Flux)나 `metrics.k8s.io`가 없으면 해당 규칙은 점수를 깎지 않고 `SKIP`으로 남습니다.
- `RT-001`~`RT-030`의 healthy/degraded 기대값은 `examples/calibration/runtime-*.json`과 `examples/runtime-fixtures/`의 기록된 응답으로 CI에서 보정합니다([워크플로·자동화 레퍼런스](/oss/openforge/reference/workflows)).

## 원문 및 권위 소스 (Canonical Source)

- [`rules/maturity-v0.1.json`](https://github.com/dasomel/openforge/blob/main/rules/maturity-v0.1.json)
- [Web Asset / Image Delivery](https://github.com/dasomel/openforge/blob/main/docs/web-asset-image-delivery.md) · [Runtime Web Cache Verification](https://github.com/dasomel/openforge/blob/main/docs/web-cache-runtime-verification.md) · [Runtime Cache Effectiveness](https://github.com/dasomel/openforge/blob/main/docs/web-cache-effectiveness.md)
- [Runtime CSI Health](https://github.com/dasomel/openforge/blob/main/docs/runtime-csi-health.md) · [Alertmanager Health](https://github.com/dasomel/openforge/blob/main/docs/runtime-alertmanager-health.md) · [Post-Restore Verification](https://github.com/dasomel/openforge/blob/main/docs/runtime-post-restore-verification.md)
- [`src/`](https://github.com/dasomel/openforge/tree/main/src)

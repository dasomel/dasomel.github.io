---
title: 회귀 검증 & 카오스
description: 사건 기록에서 나온 정적 회귀 검사, 라이브 클러스터·SSO·백업 검증과 스크립트 옵션, Chaos Mesh 실험·k6 부하 시험과 v1.6.0 검증 결과.
project: Narwhal
path: narwhal/testing
order: 1108
lastModified: 2026-12-28
---

# 회귀 검증 & 카오스

> 기준 버전: narwhal v1.6.0 (2026-12-21 릴리스) · 2026-12-28 확인

Narwhal은 통합 과정의 장애를 `docs/common/lessons-log.md`에 날짜별로 남기고, 그 판별자를 회귀 검사로 바꿉니다. v1.6.0 소스의 lessons-log에는 날짜 행이 704개 있습니다.

<Mermaid chart={`flowchart LR
  INC["사건"] --> LES["교훈 · 판별자\nlessons-log.md"]
  LES --> REG["회귀 검사\nregression-check-kakao.sh"]
  REG --> CI["CI static gate\n(push · PR)"]
  REG --> RT["--runtime\n라이브 클러스터"]`} />

## 1. 검증 계층

| 계층 | 스크립트 | 대상 |
|---|---|---|
| CI 회귀 (정적) | `scripts/test/regression-check-kakao.sh --static` | 저장소 파일만 검사, 클러스터 불필요 |
| 클러스터 검증 | `scripts/test/verify-cluster.sh` | 17개 섹션(노드, VIP, etcd, Cilium, CNPG, Keycloak, 모니터링, GitOps, 메시 등) |
| SSO 검증 | `scripts/test/test-sso.sh` | Keycloak 클라이언트 스코프, 토큰 흐름, 앱별 OIDC 설정 |
| 백업 검증 | `scripts/test/verify-backup.sh` | Velero·SeaweedFS·CNPG WAL, `--restore` 시 복원 시뮬레이션 |
| 격리 검증 | `scripts/test/verify-isolation.sh` | 폐쇄망 설치에서 라우트·직접 egress·APT 소스 |

정적 회귀는 `.github/workflows/lint.yml`이 main push와 PR마다 실행합니다. v1.6.0 스크립트에는 R1~R499 번호의 정적 검사가 590여 개 있습니다(R211b 같은 접미사 변형을 따로 센 값). 각 검사는 lessons-log의 날짜 행에 매핑되며, 여러 사건이 한 검사로 묶이거나 라이브에서만 관찰 가능한 사건은 클러스터·SSO 스위트로 가기 때문에 사건 수와 검사 수는 일치하지 않습니다.

### 스크립트 옵션

| 스크립트 | 옵션 |
|---|---|
| `regression-check-kakao.sh` | `--static`, `--runtime`, `--all`(기본). `--json-report <path>`, `--md-report <path>`로 검사 ID·결과·시각·실행 ID·저장소 커밋을 담은 리포트를 함께 씀 |
| `verify-cluster.sh` | `--stage=phase1`(nodes, kube-vip, etcd, cilium, core), `--stage=phase2-infra`(nodes, network, tls, dns), `--stage=phase2-apps`(nodes, database, keycloak, monitoring, platform, istio, gitops, routes, podhealth), `--section=<이름>`, `--quick`. 실패가 있으면 1로 종료 |
| `test-sso.sh` | `--section=`: `tls`, `keycloak`, `scopes`, `clients`, `token`, `apps`, `rbac`, `acl`, `endpoints` |
| `verify-backup.sh` | `--section=`: `velero`, `seaweedfs`, `cnpg`, `openbao`, `restore`. `--restore`는 복원 시뮬레이션이지만 v1.6.0에서는 잘못된 필드(`namespaceMappings`) 때문에 복원 요청이 거부되어 검증 근거로 쓸 수 없음(main에서 수정, [PR #1208](https://github.com/dasomel/narwhal/pull/1208), 미릴리스) |
| `verify-isolation.sh` | `local` 또는 `kakao`. 노드별로 route, networkd drop-in, 직접 egress, 미러 응답, APT 소스, (kakao) 메타데이터 라우트를 확인. `EXPECT=open`이면 직접 egress가 성공해야 통과. 종료 코드는 실패한 노드 수 |

Kakao 클러스터에서는 `verify-cluster.sh`에 `PROVIDER=kakao DOMAIN=kakao.narwhal.internal`을, `regression-check-kakao.sh`에 `DOMAIN=kakao.narwhal.internal`을 넘깁니다. 같은 검사를 `make test`(정적 + JSON 리포트)와 `make e2e`(전체)로도 실행할 수 있습니다. 단일 항목만 보는 점검 스크립트(`scripts/verify/`)는 [운영 도구 레퍼런스](/oss/narwhal/reference)에 정리했습니다.

## 2. v1.6.0 검증 결과

CHANGELOG에 기록된 로컬 single 토폴로지 결과입니다.

| 실행 | ArgoCD 앱 | `verify-cluster.sh` | `test-sso.sh` |
|---|---|---|---|
| 라이브 업그레이드 (2026-12-17, v1.36.8 → v1.37.4 → v1.38.0) | 62/62 Synced/Healthy | 기록 없음 | FAIL 0 |
| 신규 설치 리허설 (2026-12-21) | 62/62 Synced/Healthy | 133 PASS / 0 FAIL / 3 WARN | 144/144 |

- 리허설은 일회용 single VM(NFS 디스크 60GB)에서 `up.sh`로 설치했고 1시간이 걸리지 않았습니다. Portal 1.2.0의 `/api/health/ready`는 200이었습니다.
- `verify-cluster.sh` 결과는 Trivy DB를 Harbor에 복사한 뒤의 값입니다. 복사 전에는 `trivy-server` 때문에 FAIL 2건이 납니다.
- `verify-backup.sh`는 16 PASS / 1 FAIL / 4 WARN이었고, FAIL은 클러스터마다 따로 활성화하는 OpenBao 스냅샷 수신자입니다.
- `make test`는 병합 전 커밋에서 604 PASS / 0 FAIL이었고 병합 커밋에서는 다시 돌리지 않았습니다.
- HA(3+3), 폐쇄망 설치, CNCF conformance는 실행하지 않았습니다.

## 3. Chaos Mesh 실험

Chaos Mesh(차트 2.8.10)는 ArgoCD 앱으로 배포되며 실험은 `tests/chaos/experiments/`에 7개 있습니다.

| 실험 | 종류 | 대상 |
|---|---|---|
| `istiod-kill` | PodChaos | `istio-system` istiod |
| `openbao-kill` | PodChaos | `storage` OpenBao (auto-unseal 복구) |
| `keycloak-kill` | PodChaos | `iam` Keycloak |
| `cnpg-primary-kill` | PodChaos | `database` CNPG primary (failover) |
| `headlamp-kill` | PodChaos | `devtools` Headlamp |
| `coredns-latency` | NetworkChaos | CoreDNS 1개에 500ms 지연, 60초 |
| `worker-cpu-stress` | StressChaos | 워커 CPU 부하, 60초 |

```bash
./tests/chaos/run-chaos.sh istiod-kill
```

`tests/chaos/RUNBOOK.md`에는 headlamp-kill을 제외한 6개 실험의 PASS 기록(2026-07-17)이 있습니다. `docs/common/test-strategy.md`는 그 뒤 재검증이 막혀 있고 장애 주입 카탈로그의 절반 이상이 미구현이라고 적고 있습니다. 부하 시험은 `tests/k6/`(로그인 흐름, 게이트웨이 fan-out, 포털 탐색)에 있습니다.

```bash
./tests/chaos/run-chaos.sh list                 # 실험 목록
./tests/k6/run-k6.sh login-flow                 # login-flow | portal-browse | gateway-fanout | all
./tests/k6/run-k6.sh all --prom                 # Prometheus remote write로 결과 전송
```

두 러너 모두 먼저 `scripts/test/preflight-host.sh`로 호스트 부하·메모리와 노드 상태를 확인합니다. `--prom`은 Prometheus remote write로 결과를 보내며, Grafana의 k6 Load Test 대시보드에서 볼 수 있습니다.

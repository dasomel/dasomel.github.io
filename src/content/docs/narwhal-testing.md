---
title: 회귀 검증 & 카오스
description: 사건 기록에서 나온 정적 회귀 검사, 라이브 클러스터·SSO·백업 검증과 스크립트 옵션, CNCF 적합성 러너, Chaos Mesh 실험·k6 부하 시험과 v1.6.0 검증 결과.
project: Narwhal
path: narwhal/testing
order: 1108
lastModified: 2026-12-21
---

# 회귀 검증 & 카오스

> 기준 버전: narwhal v1.6.0 (2026-12-21 릴리스) · 2026-12-21 확인

Narwhal은 통합 과정의 장애를 `docs/common/lessons-log.md`에 날짜별로 남기고, 그 판별자를 회귀 검사로 바꿉니다. v1.6.0 소스의 lessons-log에는 날짜 행이 704개 있습니다(v1.5.0 문서 기준 532개).

<Mermaid chart={`flowchart LR
  INC["사건"] --> LES["교훈 · 판별자\nlessons-log.md"]
  LES --> REG["회귀 검사\nregression-check-kakao.sh"]
  REG --> CI["CI static gate\n(push · PR)"]
  REG --> RT["--runtime\n라이브 클러스터"]`} />

## 1. 검증 계층

| 계층 | 스크립트 | 대상 |
|---|---|---|
| CI 회귀 (정적) | `scripts/test/regression-check-kakao.sh --static` | 저장소 파일만 검사, 클러스터 불필요 |
| 컴포넌트 계약 (T2) | `scripts/test/t2-component.sh <keycloak\|cnpg>` | 오프라인 desired-state 렌더링 검사. keycloak은 선택적 로컬 컨테이너 OIDC 계약 포함, cnpg는 render만 |
| 클러스터 검증 | `scripts/test/verify-cluster.sh` | 16개 섹션(노드, VIP, etcd, Cilium, CNPG, Keycloak, 모니터링, GitOps, 메시 등) |
| SSO 검증 | `scripts/test/test-sso.sh` | Keycloak 클라이언트 스코프, 토큰 흐름, 앱별 OIDC 설정 |
| 백업 검증 | `scripts/test/verify-backup.sh` | Velero·SeaweedFS·CNPG WAL·OpenBao 스냅샷, `--restore` 시 복원 시뮬레이션 |
| 격리 검증 | `scripts/test/verify-isolation.sh` | 폐쇄망 설치에서 라우트·직접 egress·APT 소스 |
| CNCF 적합성 | `scripts/test/conformance/run-conformance.sh` | Sonobuoy 기반 Certified Kubernetes 실행과 제출 디렉터리 조립 (아래 4절) |

정적 회귀는 `.github/workflows/lint.yml`이 main push와 PR마다 실행합니다. v1.6.0 스크립트의 정적 부분에는 R1~R499 번호의 검사가 592개 있습니다(R211b 같은 접미사 변형을 따로 센 값). 각 검사는 lessons-log의 날짜 행에 매핑되며, 여러 사건이 한 검사로 묶이거나 라이브에서만 관찰 가능한 사건은 클러스터·SSO 스위트로 가기 때문에 사건 수와 검사 수는 일치하지 않습니다. 많은 검사가 일부러 틀린 입력(mutation)을 넣어 검사기가 그 입력을 기대한 이유로 거부하는지도 확인합니다.

v1.6.0에서 추가된 정적 검사의 예는 다음과 같습니다.

| 범위 | 검사 |
|---|---|
| 버전 고정 | R488(`versions/*.yaml` 매니페스트와 각 사용처 검증), R489(`VERSIONS.md` 생성 영역이 새 생성 결과와 같은지), R496(CNCF 적합성 고정값), R497(이미지·차트·바이너리 고정값이 `VERSIONS.md`에 있는지), R498(Compliance 수락 사유의 버전과 kubeadm 고정값), R499(떠다니는 `targetRevision`과 고정되지 않은 설치 소스 거부) |
| 시크릿 | R477(kcadm 비밀번호 플래그 금지), R478(`--from-literal` Secret과 `patch secret -p` 금지) |
| 테넌트 | R474(테넌트 네임스페이스 계약, 50개 mutation) |
| 경보 | R468(경보의 런북 링크), R470(CoreDNS SLI), R472(인증서 만료 단계), R473(admission webhook), R458(감사 로그 보존·경보). promtool이 있으면 경보 식을 시나리오별로 평가 |
| 정책 | R480(Kyverno CEL 정책). `check-kyverno-cel-policies.py`가 `scripts/test/fixtures/kyverno/`의 픽스처를 Kyverno CLI(1.19 이상)로 실행 |
| 프로비저닝 | R462(지원 OS 가드), R475(kubeadm 이미지 태그), R476(Phase 1 완료 표식) |

### 스크립트 옵션

| 스크립트 | 옵션 |
|---|---|
| `regression-check-kakao.sh` | `--static`, `--runtime`, `--all`(기본). `--json-report <path>`, `--md-report <path>`로 검사 ID·결과·시각·실행 ID·저장소 커밋을 담은 리포트를 함께 씀 |
| `verify-cluster.sh` | `--stage=phase1`(nodes, kube-vip, etcd, cilium, core), `--stage=phase2-infra`(nodes, network, tls, dns), `--stage=phase2-apps`(nodes, database, keycloak, monitoring, platform, istio, gitops, routes, podhealth), `--section=<이름>`, `--quick`. 실패가 있으면 1로 종료 |
| `test-sso.sh` | `--section=`: `tls`, `keycloak`, `scopes`, `clients`, `token`, `apps`, `rbac`, `acl`, `endpoints` |
| `verify-backup.sh` | `--section=`: `velero`, `seaweedfs`, `cnpg`, `openbao`, `restore`. `--restore`는 복원 시뮬레이션 실행 |
| `verify-isolation.sh` | `local` 또는 `kakao`. 노드별로 route, networkd drop-in, 직접 egress, 미러 응답, APT 소스, (kakao) 메타데이터 라우트를 확인. `EXPECT=open`이면 직접 egress가 성공해야 통과. 종료 코드는 실패한 노드 수 |
| `t2-component.sh` | `<keycloak\|cnpg> [--mode render\|runtime\|all] [--template <path>]`. runtime 단계는 이미지를 pull하지 않고, 필요한 로컬 이미지가 없으면 실패. cnpg의 runtime·all은 미구현으로 2를 반환 |

Kakao 클러스터에서는 `verify-cluster.sh`에 `PROVIDER=kakao DOMAIN=kakao.narwhal.internal`을, `regression-check-kakao.sh`에 `DOMAIN=kakao.narwhal.internal`을 넘깁니다. 같은 검사를 `make test`(정적 + JSON 리포트)와 `make e2e`(전체)로도 실행할 수 있습니다. 단일 항목만 보는 점검 스크립트(`scripts/verify/`)는 [운영 도구 레퍼런스](/oss/narwhal/reference)에 정리했습니다.

## 2. v1.6.0 검증 결과

v1.6.0 CHANGELOG의 Verification 절(2026-12-17, 2026-12-21 측정)입니다. 각 결과는 해당 실행에만 해당합니다.

| 실행 | 결과 |
|---|---|
| 라이브 업그레이드 (2026-12-17, 장기 운영 로컬 single 노드) | `upgrade-k8s.sh`로 v1.36.8 → v1.37.4 → v1.38.0, 두 단계 모두 PASS. 노드 v1.38.0, etcd 3.7.3-0, CoreDNS v1.15.0, Argo CD 앱 62/62 Synced/Healthy, Certificate 6/6 Ready, `test-sso.sh` 0 FAIL 0 WARN |
| 신규 설치 리허설 (2026-12-21, 일회용 single 노드 VM, NFS 데이터 디스크 60GB) | `main`의 `fa07f168`에서 `scripts/up.sh`. Phase 1 13분, Phase 2 첫 시도에 완료, 전체 1시간 이내. 노드 v1.38.0 Ready, Cilium v1.20.5, Argo CD 앱 62/62 Synced/Healthy, Portal `narwhal-portal:1.2.0` `/api/health/ready` 200 |
| ↳ `verify-cluster.sh` | 133 PASS / 0 FAIL / 3 WARN (아래 Trivy 단계 후) |
| ↳ `test-sso.sh` | 144 PASS / 0 FAIL |
| ↳ `verify-backup.sh` | 16 PASS / 1 FAIL / 4 WARN |
| 저장소 테스트 | #1102에 기록된 `make test` 전체 실행이 head `4ee4af65`에서 604 PASS, 0 FAIL (머지 커밋에서는 다시 실행하지 않음) |

- `verify-cluster.sh`의 WARN 3건은 kubelet 하드닝 known gap(CIS 4.2.6/4.2.12/4.2.13), single 노드에서 VIP API 엔드포인트가 응답하지 않는 것(노드 로컬 주소로 대체해 확인), OpenBao 스냅샷 수신자입니다.
- `verify-backup.sh`의 FAIL 1건은 클러스터마다 따로 활성화하는 OpenBao 스냅샷 수신자입니다(`docs/runbooks/openbao-snapshot-backup.md`).
- 신규 설치 직후에는 Trivy DB가 Harbor에 들어가기 전까지 `trivy-server`가 CrashLoopBackOff이고 `verify-cluster.sh`가 FAIL 2건을 냅니다. `trivy-db-refresh` Job을 수동 실행하고 `trivy-server`를 재시작한 뒤 통과했습니다.
- 재사용한 번들로 처음 실행했을 때는 예전 차트 파일이 설치되어 Phase 1에서 실패했습니다([Day-2 운영 & 재해복구](/oss/narwhal/operations)의 폐쇄망 번들 절).
- HA(3+3), 폐쇄망 설치, CNCF 적합성 실행, kube-bench는 이 릴리스에서 실행하지 않았습니다.

## 3. Chaos Mesh 실험

Chaos Mesh(v2.8.10, 차트 2.8.10)는 ArgoCD 앱으로 배포되며 실험은 `tests/chaos/experiments/`에 7개 있습니다.

| 실험 | 종류 | 대상 |
|---|---|---|
| `istiod-kill` | PodChaos | `istio-system` istiod |
| `openbao-kill` | PodChaos | `storage` OpenBao (auto-unseal 복구) |
| `keycloak-kill` | PodChaos | `iam` Keycloak |
| `cnpg-primary-kill` | PodChaos | `database` CNPG primary (failover) |
| `headlamp-kill` | PodChaos | `devtools` Headlamp |
| `coredns-latency` | NetworkChaos | CoreDNS 1개에 500ms 지연, 60초 |
| `worker-cpu-stress` | StressChaos | `chaos-testing`의 스트레스 대상 파드, 60초 |

```bash
./tests/chaos/run-chaos.sh istiod-kill
```

`tests/chaos/RUNBOOK.md`에는 headlamp-kill을 제외한 6개 실험의 PASS 기록(2026-07-17)이 있습니다. 그 뒤 Chaos Mesh는 `chaos-testing` 네임스페이스 범위로 좁혀졌습니다(`clusterScoped: false`, D-OWN-CHAOS). 실험 권한과 Secret 읽기가 이 네임스페이스로 한정되고, 컨트롤러는 UID/GID 65532 비root로 돕니다. 2026-11-26 라이브 시험에서는 `chaos-testing`의 PodChaos는 적용되고 `devtools`의 파드 삭제는 거부되었으며, NetworkChaos·StressChaos·Schedule·Workflow는 라이브로 시험하지 않았습니다. 실험 파일 중 `chaos-testing`을 대상으로 하는 것은 `worker-cpu-stress`뿐이므로, 다른 네임스페이스를 겨냥한 실험은 현재 권한 범위에서 다시 확인해야 합니다. `docs/common/test-strategy.md`는 재검증이 막혀 있고 장애 주입 카탈로그의 절반 이상이 미구현이라고 적고 있습니다. 부하 시험은 `tests/k6/`(로그인 흐름, 게이트웨이 fan-out, 포털 탐색)에 있습니다.

```bash
./tests/chaos/run-chaos.sh list                 # 실험 목록
./tests/k6/run-k6.sh login-flow                 # login-flow | portal-browse | gateway-fanout | all
./tests/k6/run-k6.sh all --prom                 # Prometheus remote write로 결과 전송
```

두 러너 모두 먼저 `scripts/test/preflight-host.sh`로 호스트 부하·메모리와 노드 상태를 확인합니다. `--prom`은 Prometheus remote write로 결과를 보내며, Grafana의 k6 Load Test 대시보드에서 볼 수 있습니다.

## 4. CNCF 적합성 입력 고정 (#453)

`scripts/test/conformance/pinned-versions.env`가 Certified Kubernetes 제출에 필요한 값을 한곳에 고정하고, R496이 Kubernetes 기본 버전만 올리고 이 파일을 두고 가는 변경을 막습니다.

| 키 | 값 |
|---|---|
| `K8S_VERSION` | `v1.38.0` (서버가 정확히 이 버전을 보고해야 함) |
| `SONOBUOY_VERSION` | `v0.57.6` (darwin·linux × arm64·amd64 tarball별 SHA256) |
| `CONFORMANCE_IMAGE` | `registry.k8s.io/conformance:v1.38.0`, 멀티 아키텍처 index digest로 고정 |
| `CONFORMANCE_TEST_COUNT` | `467` (제출 검사는 건너뛰지 않고 실행된 테스트가 정확히 이 수여야 함) |
| `SUBMISSION_DIR`, `RUN_MODE` | `v1.38/narwhal`, `certified-conformance` |

```bash
scripts/test/conformance/run-conformance.sh dry-run      # 선택된 테스트만 나열 (E2E_DRYRUN=true), 증거 아님
scripts/test/conformance/run-conformance.sh rehearse     # e2e 플러그인 전체 실행 리허설, 증거 아님
scripts/test/conformance/run-conformance.sh run          # 제출용 실행: 서버 버전이 K8S_VERSION과 같고 Kyverno CRD가 없어야 함
scripts/test/conformance/run-conformance.sh submission --tarball <file>   # 로컬 제출 디렉터리 조립·검증 (제출하지 않음)
```

v1.6.0의 작업은 정적 준비뿐입니다. 적합성 실행은 하지 않았고 cncf/k8s-conformance에 아무것도 제출하지 않았습니다.

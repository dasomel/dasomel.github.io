---
title: 운영 도구 레퍼런스
description: make 타깃, 호스트 스크립트와 부트스트랩 옵션, 읽기 전용 Operations Agent, 라이브 drift 점검, 릴리스 증적·QA·사이징·자산 인벤토리 도구.
project: Beluga
path: beluga/tooling
order: 1512
lastModified: 2026-12-28
---

# 운영 도구 레퍼런스

> 기준 버전: Beluga v0.3.0 (2026-12-28 릴리스) · 2026-12-28 확인

저장소 루트의 `Makefile`과 `scripts/`에 있는 운영자용 도구를 모았습니다. 클러스터를 읽는 도구는 공유 `~/.kube/config`가 아니라 저장소 로컬 또는 격리한 kubeconfig를 쓰는 것이 원칙입니다.

## make 타깃

| 타깃 | 하는 일 | 클러스터 |
|---|---|---|
| `make up` | `scripts/up.sh`: `configs/cluster.env`의 프로파일(기본 32)로 VM·k3s·네트워크·DNS·Argo CD까지 구동 | 만듦 |
| `make down` | `vagrant destroy -f` | 지움 |
| `make status` | `vagrant status`, `.kube/config`가 있으면 노드와 전체 파드 | 읽기 |
| `make test` | `tests/run-all.sh`, 라이브 검증 01~56 | 필요 |
| `make validate` | 렌더·정적 계약·공급망·거버넌스 검사 묶음([검증 게이트](/oss/beluga/validation-gates)) | 불필요 |
| `make lint` | `scripts/`·`tests/`·`demo/`·`csp/`의 shellcheck, 두 차트 `helm lint` | 불필요 |
| `make dbt-check` | dbt DuckDB fixture 빌드와 Gold 차단 게이트, Trino 오프라인 parse. `DBT_BIN` 지정 가능 | 불필요 |
| `make test-agent` | Operations Agent 정책·보안 단위 검증 | 불필요 |
| `make test-qa-report` | 릴리스 QA 보고서 생성기 회귀 검증 | 불필요 |
| `make drift-live` | 라이브 GitOps drift 읽기 전용 점검. `DRIFT_ARGS`로 옵션 전달 | 읽기 |
| `make release-evidence` | 릴리스 증적 번들 생성. v0.3.0부터 GitHub Actions 안에서만 동작(`RELEASE_VERSION`, `RELEASE_COMMIT`, SAST 결과 `RELEASE_SAST_DIR` 필요) | 불필요 |
| `make release-evidence-verify` | 번들을 오프라인 검증. `RELEASE_COMMIT`이 있으면 커밋도 대조 | 불필요 |
| `make release-evidence-dryrun` | 임시 디렉터리에 `v0.0.0` 번들을 만들고 검증한 뒤 버림 | 불필요 |
| `make validate-parallel` | `validate`와 같은 검사를 여러 개씩 동시에 실행(`VALIDATE_JOBS`) | 불필요 |
| `make release-preflight` | `validate` + `RELEASE_REV` 대비 라이브 drift + 인증서·CA 신뢰 검사 | 읽기 |
| `make acceptance-report` | `run-all.sh` 항목을 하나씩 실행해 로그·결과·QA 보고서 생성(`RELEASE_REV`, `KUBECONFIG` 필수) | 필요 |
| `make release-pull-check` | digest로 고정한 모든 이미지가 레지스트리에 남아 있는지 확인(네트워크 필요) | 불필요 |
| `make column-lineage-pr-impact` | `BASE_SHA`와 `HEAD_SHA` 사이의 컬럼 lineage 영향 보고 | 불필요 |
| `make tools-check` | `tools/` Rust 워크스페이스 검사(cargo 필요) | 불필요 |
| `make clean` | `.kube/` 삭제 | 없음 |

`release-evidence`는 `RELEASE_*` 값을 make가 명령줄에 펼치지 않고 레시피 셸의 환경변수로 넘기며, 스크립트가 다시 엄격한 정규식으로 검증합니다. `DRIFT_ARGS`는 따옴표 없이 펼쳐지므로 신뢰하는 로컬 입력만 넣습니다.

## 호스트 스크립트

| 명령 | 옵션 |
|---|---|
| `bash scripts/hosts.sh` | 옵션 없음·`--status`: 상태 출력, `--apply`: `/etc/hosts`에 블록 멱등 등록(sudo, 백업·DNS 플러시), `--on`/`--enable`, `--off`/`--disable`: 블록 주석 토글, `--remove`: 블록 제거, `--print`: 블록 출력 |
| `bash scripts/credentials.sh` | 옵션 없음: 이름·계정·Secret 위치만 출력. `--show <name>`: 하나만, `--show-all`: 전체 요약, `--raw`: `key=value`(뒤 셋은 비밀값 포함). 못 읽으면 1, 알 수 없는 옵션은 2 |
| `bash scripts/kubeconfig.sh` | master-1의 k3s admin kubeconfig를 가져와 서버 주소를 노드 IP로 바꾼 `.kube/config` 생성. `--merge`는 `~/.kube/config`에 `beluga` 컨텍스트로 병합 |
| `bash scripts/generate-sbom.sh` | 실행 중인 클러스터의 실제 컨테이너 이미지를 trivy로 스캔해 `sbom/`에 이미지별 SPDX JSON 생성. `--check`는 스캔 실패가 하나라도 있으면 비정상 종료 |

`hosts.sh`의 블록은 `BASE_DOMAIN`별로 나뉘어, Vagrant(`local.beluga.internal`)와 Kakao(`kakao.beluga.internal`) 블록이 서로 덮어쓰지 않습니다. Kakao용 kubeconfig는 `csp/kakao-cloud/scripts/kakao-kubeconfig.sh`가 만듭니다.

### 부트스트랩 환경과 부분 재실행

| 변수·파일 | 의미 |
|---|---|
| `BELUGA_PROFILE` | `32`·`48`·`64`만 허용. v0.3.0도 `configs/cluster.env`의 `BELUGA_PROFILE=32`가 환경 변수를 덮어쓰므로 파일을 고쳐야 바뀜 |
| `configs/cluster.env` | 프로바이더, 서브넷(`192.168.77.x`), 노드 IP, MetalLB 범위, Vagrant box 고정, `BASE_DOMAIN`, `K3S_DATASTORE`(기본 `etcd`) |
| `BELUGA_ENV_OVERRIDE_FILE` | 노드 override 파일 경로(기본 `/etc/beluga/cluster.override.env`, 클라우드 cloud-init이 씀) |
| `BELUGA_PROXY_ENV_FILE` | 프록시 환경 파일(기본 `/etc/default/beluga-proxy`). 있으면 k3s 서비스 env까지 전파 |
| `BELUGA_APP_OF_APPS` | 루트 Application 파일·디렉터리 지정. 존재하지 않으면 거부 |

`scripts/gitops/01-argocd-bootstrap.sh`에는 부분 재실행 옵션이 있습니다. 대부분 Secret `beluga-credentials`가 이미 있어야 합니다.

- `--argocd-oidc-only`: Argo CD 설치를 건너뛰고 SSO 관련 Secret과 Argo CD OIDC 연동만 다시 맞춥니다. 기존 값은 다시 만들지 않습니다.
- `--manager-db-secrets-only`: `manager-db-owner`, `manager-db-writer`와 백업용 S3 자격을 확인·생성합니다.
- `--airflow-log-secrets-only`: Airflow 원격 로그 자격을 만듭니다.
- `--alert-receiver-secrets-only`: `alertmanager-portal-receiver` Secret을 만듭니다.
- `--shop-generator-secrets-only`: shop CDC 생성기 자격을 만듭니다.

그 밖에 `scripts/gitops/install-barman-cloud-plugin.sh`(Barman Cloud Plugin), `scripts/gitops/apply-infra-limitranges.sh`(인프라 네임스페이스 LimitRange), `scripts/cluster/apply-kubelet-reserve.sh`·`apply-pod-dns.sh`(기본은 계획만 출력)·`apply-coredns-ha.sh`로 기존 클러스터에 노드 설정을 적용합니다.

## Operations Agent (읽기 전용 PoC)

`scripts/agent/operations_agent.py`는 클러스터를 **바꾸지 않고** 진단 근거를 모으는 실행 경계의 첫 구현입니다. 모델이 만든 명령이나 자유 셸을 실행하지 않고, 코드에 고정된 argv만 실행합니다.

| 도구 ID | 실행 명령 | 위험 등급 | 실행 |
|---|---|---|---|
| `cluster.nodes` | `kubectl get nodes -o json` | read-only-diagnostic | 가능 |
| `cluster.pods` | `kubectl get pods -A -o json` | read-only-diagnostic | 가능 |
| `cluster.events` | `kubectl get events -A -o json` | read-only-diagnostic | 가능 |
| `gitops.applications` | `kubectl get applications.argoproj.io -n argocd -o json` | read-only-diagnostic | 가능 |
| `data.mutate` | 없음 | data-mutation | 불가 |
| `external.http` | 없음 | external-egress | 불가 |
| `platform.privileged` | 없음 | privileged-platform-operation | 불가 |

정책 파일은 `configs/operations-agent-policy.json`(`mode: read-only-poc`)입니다. 정책은 알려진 도구를 분류하거나 끌 수 있을 뿐 명령 문자열을 넣을 수 없고, 승인 플래그가 있어도 비활성 등급이 실행 가능해지지 않습니다.

```bash
python3 scripts/agent/operations_agent.py list-tools
python3 scripts/agent/operations_agent.py plan --tool cluster.pods --correlation-id incident-001
kubectl --context=beluga config view --minify --flatten > /tmp/beluga-kubeconfig.yaml
python3 scripts/agent/operations_agent.py run --tool cluster.pods --correlation-id incident-001 \
  --kubeconfig /tmp/beluga-kubeconfig.yaml --evidence-out /tmp/beluga-agent-evidence.json
```

- `plan`은 실행 없이 요청을 고정 도구로 해석하고, 정규화한 호출의 digest와 인가 결정을 출력합니다. 거부되면 종료 코드 3입니다.
- `run`은 `--kubeconfig`가 필수이고 공유 `~/.kube/config`는 거부합니다. 항상 `--context beluga --request-timeout=15s`로 실행하며 실패하면 종료 코드 4, 정책·입력 오류는 2입니다.
- 증적 JSON(`beluga-agent-evidence/v1`)에는 원본 출력 대신 stdout·stderr의 SHA-256과 바이트 수, 종료 코드, 인가 결정이 남습니다. `cluster.pods`는 Failed·Unknown 단계, 대기 사유, 스케줄 실패를 센 요약을 findings로 남깁니다.
- 거부된 요청은 실행기 전에 `denied-before-executor`로 끝납니다. 결과는 관찰이지 근본 원인의 증명이 아니며, 조치는 제안으로만 남습니다.

CI는 `.github/workflows/operations-agent-security.yml`이 이 계약을 계속 검사합니다.

## 라이브 GitOps drift 점검

```bash
KUBECONFIG=.kube/config make drift-live
make drift-live DRIFT_ARGS='--expect-revision <sha> --out /tmp/drift.json'
```

`scripts/ops/check-live-drift.py`는 `kubectl get … -o json`만 호출해 라이브 클러스터를 Git과 비교하고, 각 결과를 `expected`·`tolerated`·`unauthorized`로 분류합니다.

| 종류 | 대상 |
|---|---|
| `sync` | Application이 Synced가 아니거나 기대 리비전이 아닌 커밋에 동기화됨. 기본 기대값은 로컬 `origin/main`이며 `git ls-remote origin main`과 같아야 함 |
| `resource` | 추적 리소스가 OutOfSync. Application의 `ignoreDifferences`에 맞거나 hook처럼 상태가 없으면 `tolerated` |
| `image` | 라이브 Deployment·StatefulSet·DaemonSet·CronJob의 컨테이너 이미지가 차트 렌더 결과와 다름 |
| `missing` | 선언된 Application이나 워크로드가 없음 |
| `undeclared` | Argo가 추적하지만 차트 렌더에 없는 워크로드 |
| `untracked` | GitOps 관리 네임스페이스에 Argo가 추적하지 않는 Service·NetworkPolicy·Role·RoleBinding이 있음. 소유자 참조나 검토된 기준선(`drift-untracked-baseline.yaml`)에 맞으면 허용 |
| `syncpolicy` | Git에는 `prune`/`selfHeal`이 켜져 있는데 라이브에서는 꺼져 있음 |
| `health` | Progressing·Degraded 등. drift가 아니므로 `tolerated` |

종료 코드는 0(무단 drift 없음), 1(무단 drift), 2(클러스터 접근 불가·권한 오류·입력 손상·기대 리비전 확인 불가)입니다. `--skip-if-unreachable`은 접근 불가만 0으로 바꾸며 권한 오류는 건너뛰지 않습니다. 추적 리소스의 Argo sync 상태 외의 내용은 비교하지 않고, ClusterRole과 ConfigMap/Secret 내용, 차트에서 렌더되지도 Argo가 추적하지도 않는 워크로드(오퍼레이터 등, `skipped`)는 다루지 않습니다. 오프라인 분석용으로 `--from-file`, `--apps-file`, `--workloads-file`, `--objects-file`, `--declared-file`도 받습니다.

## 릴리스·보고서 도구

| 도구 | 하는 일 |
|---|---|
| `scripts/release/evidence_bundle.py build` / `verify` | CycloneDX SBOM, 라이선스·자산·사이징 리포트, 데이터·API 계약 목록, SAST 결과, 체크섬을 묶고 오프라인 검증 |
| `scripts/release/verify_required_checks.py` | 릴리스 커밋의 `sast.yml` push 실행이 main에서 성공했는지 확인 |
| `scripts/release/preflight.py` / `certificate_check.py` | `make release-preflight`의 사전 점검과 인증서 검사 |
| `scripts/release/acceptance_run.py` | `make acceptance-report`의 인수 실행과 보고서 |
| `scripts/release/pull_check.py` | 고정 이미지 매니페스트 존재 확인 |
| `scripts/generate_release_license_inventory.py` | `VERSIONS.md`·`NOTICE`·라이선스 정책으로 Markdown·JSON 라이선스 인벤토리 생성 |
| `scripts/generate_release_qa_report.py --input … --output …` | 기록된 검증 근거 JSON에서 결정적 QA 보고서 생성 |
| `scripts/generate_sizing_report.py` | 두 차트를 렌더해 프로파일별 **선언된** requests·limits 합계 보고. `--check`는 용량 초과 시 1, `--json`, `--out`, `--env-file` |
| `scripts/generate_platform_asset_inventory.py` | 선언 상태 자산 인벤토리 생성·드리프트 검사(`--write`, `--check`, `--json`) |

QA 보고서 입력은 `report`(이름, `release`·`periodic` 유형, 40자리 커밋, 날짜, 환경, 담당자)와 `checks`, 선택 `findings`로 구성됩니다. functional·security·data-quality·performance·operations 다섯 범주 근거가 모두 있어야 하고, 적용할 수 없는 범주는 승인자·사유·만료일·정확한 커밋이 붙은 `waived`로 기록합니다. 보고서는 `READY` 또는 `NOT READY`를 계산하지만 릴리스 승인 자체는 아닙니다. 생성기는 검증을 실행하거나 결과를 추정하지 않습니다.

사이징 보고서와 자산 인벤토리는 선언 상태만 다루며 라이브 사용량이나 비용을 측정하지 않습니다.

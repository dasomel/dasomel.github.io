---
title: 성능 최적화 & 운영
description: 메모리 압력·배터리·발열 가드레일과 시작 전 자원 게이트, 메모리별 권장 모델 규모, 헬스 패널·서포트 번들, 클러스터 복구와 품질 게이트.
project: KubeMetal
path: kubemetal/operations
order: 1804
lastModified: 2026-12-11
---

# 성능 최적화 & 운영

> 기준 버전: KubeMetal v0.3.8 (2026-12-07 릴리스) · 2026-12-11 확인

Apple Silicon의 통합 메모리를 K8s VM과 호스트 MLX 작업이 나눠 쓰기 때문에, KubeMetal 운영의 중심은 "자원 상태가 나쁠 때 새 작업을 시작하지 않고, 이미 도는 학습은 멈춰 세운다"는 가드레일입니다.

## 메모리별 권장 모델 규모

모델 허브 가이드 카드가 쓰는 기준입니다(`mlx-community` 4bit instruct 모델 검색 프리셋).

| 호스트 메모리 | 권장 규모 | 앱 권장 VM 크기 |
|---|---|---|
| 16GB급 | 1~4B급 | 4GB / 2CPU |
| 32~48GB | 7~14B급 | 8GB / 4CPU |
| 64GB 이상 | 32B급 이상 | 12GB / 6CPU |

VM에 준 메모리만큼 호스트 MLX가 쓸 수 있는 통합 메모리가 줄어듭니다. 연산은 VM 밖에서 돌기 때문에 VM을 산정값 이상으로 키울 이유가 없습니다.

## 학습 가드레일

학습 프로세스에는 감시 루프가 붙어 조건이 맞으면 자동으로 일시정지(SIGSTOP)합니다. 서빙은 자동으로 멈추지 않으므로, 둘이 동시에 돌 때는 구조적으로 서빙이 우선입니다.

| 신호 | 측정 방법 (sudo 불필요) | 동작 |
|---|---|---|
| 메모리 압력 | `sysctl kern.memorystatus_vm_pressure_level` | `critical`이면 항상 정지, `warn`이면 수동 재개 전까지 정지 |
| 배터리 구동 | `pmset -g batt` | 옵트인 — 켜 두면 배터리에서 정지 |
| 발열 | `NSProcessInfo.thermalState` | 옵트인 — `serious` 이상에서 정지 (`fair`는 부하 중 흔해서 제외) |
| 잠자기 방지 | `caffeinate -dims -w <PID>` | 학습 프로세스가 사는 동안 유지 |

GPU 사용률은 `powermetrics` 대신 sudo 없는 `ioreg -c IOAccelerator` 파싱으로 읽습니다. 읽을 수 없는 GPU 값은 0이 아니라 "사용 불가"로 표시합니다. 가드레일 카드의 최근 이력은 일시정지·재개·깨어남 이벤트를 상관 ID와 함께 보여 주며, 앱 프로세스 메모리에 최근 50건만 보관합니다.

## 시작 전 자원 게이트

이미 상태가 나쁠 때는 새 작업을 아예 띄우지 않습니다.

- **파인튜닝·서빙 시작**: 메모리 압력이 `critical`이거나 측정에 실패(`unknown`)하면 거부합니다(측정 실패는 fail-closed). 발열 정지가 켜져 있으면 `serious`/`critical`에서도 거부합니다.
- **oMLX 모델 로드**: 메모리 압력 `critical`, 발열 `serious`/`critical`(발열 정지 설정과 무관), 예상 모델 메모리가 Metal wired 한도(`iogpu.wired_limit_mb`)의 90% 초과 중 하나면 거부합니다. 메모리 압력 `warn`·측정 불가, 발열 `fair`, 학습 진행 중이면 경고를 붙이고 진행합니다. 자세한 판정표는 [로컬 추론 런타임](/oss/kubemetal/local-inference)에 있습니다.

Metal wired 한도는 읽기만 합니다. 런타임 로그에 한도 충돌이 보이면 진단으로 알려 주지만, KubeMetal은 이 권한 필요한 sysctl을 자동으로 바꾸지 않습니다.

## 상태 확인과 진단

- **헬스 패널 (대시보드)**: 구성 요소별 상태를 보여 주고, 새로고침에 실패하면 오래된 값이라고 표시합니다. 측정되지 않았거나 준비되지 않은 구성 요소를 정상으로 보고하지 않습니다. 판정 규칙은 아래 "헬스 요약 판정" 절에 정리했습니다.
- **서포트 번들**: 헬스 패널에서 생성합니다. 비밀값을 가리고, 파일 매니페스트와 호스트 기능 캡처를 담습니다. 방금 만든 번들이나 경로를 지정한 다른 번들을 패널에서 바로 검증할 수 있고, 오프라인 검증은 `make verify-support-bundle BUNDLE=<디렉터리>`. 구성은 아래 "서포트 번들 구성" 절을 참고하세요.
- **남은 MLX 프로세스**: 앱이 종료된 뒤에도 남은 학습·서빙 프로세스를 찾아 목록으로 보여 주고, 다시 확인한 뒤 하나씩 종료할 수 있습니다. 중지된 학습의 MLflow run은 killed로 표시합니다.
- **GPU 벤치마크**: 행렬곱 처리량을 재며, 학습이나 서빙이 GPU를 쓰는 동안에는 실행을 거부합니다. 결과는 JSON으로 복사·내보내기 합니다.
- **저장소 I/O 측정**: `make -s storage-benchmark STORAGE_BENCH_ARGS='--directory /tmp --size-mib 1'` — 표준 라이브러리만 쓰는 독립 CLI입니다.

### 헬스 요약 판정

헬스 요약은 클러스터 상태, 가드레일 상태, kagent 진단을 동시에 조회해 하나로 묶습니다. 하나가 실패해도 나머지 결과는 그대로 보여 주고, 실패한 항목에는 오류 문구를 남깁니다. 전체 판정은 세 가지뿐입니다.

| 판정 | 조건 |
|---|---|
| `unknown` | 세 조회가 모두 실패 |
| `degraded` | 조회가 하나라도 실패했거나 — 클러스터가 떠 있는데 Kubernetes·MLflow·SeaweedFS 중 하나가 준비되지 않음, 메모리 압력 `critical` 또는 측정 불가, 발열 상태를 읽지 못함, 스택 파드 이상이 있거나 설치된 kagent가 준비되지 않음 |
| `healthy` | 위 어느 것에도 해당하지 않음 |

kagent가 설치되지 않은 것은 이상으로 보지 않습니다(옵트인 설치). 요약마다 상관 ID와 관측 시각이 붙고, 패널에서 상관 ID를 복사할 수 있습니다. 같은 ID가 서포트 번들에 보존되므로 번들을 검증할 때 어느 헬스 요약과 연결되는지(연결됨 / 연결 없음 / 불일치 / 잘못된 연결)를 함께 보여 줍니다.

### 서포트 번들 구성

번들은 앱 데이터 디렉터리 아래 `support-bundles/support-bundle-<시각>`에 만들어집니다.

| 파일 | 내용 |
|---|---|
| `app_info.json` | 앱·OS·버전 정보 |
| `health_summary.json` | 헬스 요약 (조회 실패 시 실패 사실을 기록) |
| `capability_matrix.json` | 하드웨어 스펙과 배포 대상 모드 |
| `logs/…` | `~/.kubemetal/logs/`의 최근 로그 |
| `manifest.json` | 파일 목록과 sha256, 제외된 파일과 사유 |

- 토큰, kubeconfig 키·인증서 데이터, Authorization 헤더, API 키를 가리고 사용자 홈 경로를 `~`로 바꿉니다.
- 바이너리나 UTF-8이 아닌 파일, 10MiB를 넘는 파일은 검사할 수 없으므로 넣지 않고(fail-closed) 매니페스트에 `omitted` 사유로 남깁니다.
- 검증은 매니페스트에 적힌 모든 파일의 sha256을 다시 계산하고 경로 탈출·심볼릭 링크를 거부합니다. `manifest.json` 자체의 해시는 번들에 없으므로, 따로 받아 둔 다이제스트가 있으면 `make verify-support-bundle`에 `MANIFEST_SHA256=<hex>`를 주어 대조합니다.

## 클러스터 운영

```bash
make status                 # 클러스터·파드 상태 요약
make cluster-repair         # 저장된 K3s API 포트가 바뀌어 크래시 루프일 때 kubeconfig 복구
make sim-gpu-up GPUS=2      # 앱 자신의 K3s 노드에 가짜 nvidia.com/gpu 광고 (1..8)
make sim-gpu-verify         # 요청 1 → Running, N+1 → Pending 확인
make sim-gpu-down
```

시뮬레이션 GPU는 스케줄링 테스트 전용입니다. 실제 GPU를 할당하지도, 클러스터 안에서 연산을 돌리지도 않으며 관리 대상 Colima 컨텍스트에서만 허용됩니다.

저장 데이터에 관해 알아 둘 점:

- SeaweedFS는 v0.3.5부터 영구 볼륨(50Gi 요청)에 데이터를 둡니다. 이전 버전에서 올린 데이터는 옮겨지지 않으므로 프로비저닝을 다시 실행해야 적용됩니다.
- MLflow는 아티팩트를 SeaweedFS(`s3://mlflow/`)에 두지만, 백엔드 스토어는 파드의 `emptyDir`에 있는 sqlite입니다. 파드가 다시 만들어지면 실험·run 메타데이터가 유지되지 않는다는 점을 전제로 운영합니다.

## 품질 게이트

`make help`가 진입점입니다. 완료 게이트는 다음과 같습니다.

```bash
make verify              # test + lint(rustfmt·clippy·tsc·DESIGN 토큰·IPC 타입 대조) + license-check + 웹 빌드
make verify-airgap       # 폐쇄망 기동 가능성 프로브 (imagePullPolicy: Never)
make verify-airgap-sbom  # Air-Gap 번들 SBOM의 sha256·digest 잠금 검증 (오프라인)
make vuln-check          # 번들 의존성 HIGH/CRITICAL 취약점 스캔
make supply-chain-check  # Rust 의존성 advisory·소스 정책
```

릴리스는 `.dmg` 하나를 앱 다운로드로 올리고, 라이선스 고지와 SBOM을 별도 자산으로, 모든 자산의 sha256을 `release-manifest.json`으로 함께 올립니다. 라이선스 정책과 HIGH/CRITICAL 취약점이 릴리스 게이트입니다.

## 트러블슈팅

앱이 보여 주는 상태를 의심할 때는 CLI로 직접 확인합니다.

```bash
source scripts/colima-profile.sh
colima --profile "$KUBEMETAL_COLIMA_PROFILE" status --json
kubectl --context "$COLIMA_CONTEXT" get pods -n default
```

- 포트포워드는 부모 프로세스와 함께 종료됩니다. 접근이 갑자기 끊기면 먼저 포워드를 소유한 프로세스가 살아 있는지 확인합니다.
- 최근 모델 서빙이 "Model type … not supported"로 실패하면 예전 시스템 Python 3.9로 만들어진 MLX 환경일 수 있습니다. 환경 카드의 "환경 재구축"을 씁니다 — 학습·서빙 중에는 거부되고, 새 환경을 검증한 뒤에만 교체하며 이전 환경은 백업으로 남깁니다. 재구성 도중 앱이 닫혔다면 다음 설정·재구성 때 이전 환경을 복원합니다.

관련 문서: [아키텍처](/oss/kubemetal/architecture) · [MLOps 파이프라인](/oss/kubemetal/mlops) · [사용법](/oss/kubemetal/usage) · [로컬 추론 런타임](/oss/kubemetal/local-inference) · [Make 타깃·스크립트 레퍼런스](/oss/kubemetal/cli-reference)

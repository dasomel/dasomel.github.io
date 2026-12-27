---
title: "사용법"
description: "KubeMetal 구동 순서, 8개 탭과 MLX 스튜디오·kagent 서브탭의 역할, 모델 다운로드부터 파인튜닝·서빙까지의 워크플로와 실측 성능"
project: "KubeMetal"
path: kubemetal/usage
order: 1805
lastModified: 2026-12-28
---

# 사용법

> 기준 버전: KubeMetal v0.3.9 (2026-12-28 릴리스) · 2026-12-28 확인

## 요구 사항

- macOS 14+ (Apple Silicon)
- Homebrew
- colima, kubectl — `brew install colima kubectl`
- MLX 환경용 Python 3.11 이상
- syft — Air-Gap 번들 생성 시에만(번들 생성에는 `kubectl`도 필요)
- 소스 빌드 시 Node 22+ / pnpm, Rust (rustup)

Apple Silicon 전용입니다. Intel Mac에서는 MLX 연산 경로가 존재하지 않습니다. 설치 방법은 [앱 설치 및 설정](/oss/kubemetal/getting-started)을 참고하세요.

## 앱 구성 — 8개 탭

| 탭 | 역할 |
|----|------|
| **대시보드** | RAM/CPU 실시간 모니터링, 전용 프로필 Colima(vz) K8s 클러스터 시작/정지, MLOps 스택 프로비저닝, 포트포워딩 제어, 배포 대상 카드(외부 클러스터 사전점검), 구성 요소 헬스 패널(정상·기동 중·주의·장애·중지됨·알 수 없음과 원인, 저장한 외부 배포 대상 포함)과 서포트 번들 |
| **kagent 운영** | 클러스터 AIOps — 진단(kubectl 실측) / 특화 모델 아키텍처 / 에이전트 관리 / MLOps E2E 루프 서브탭. security·promql·observability·rca 에이전트 켜고 끄기, kagent UI(8090) 연결. 외부 클러스터의 기본 연동 경로(L1) |
| **파이프라인** | 클러스터 구동 → 프로비저닝 → 모델 다운로드 → 파인튜닝 → MLflow 등록 → 서빙 단계 카드와 오케스트레이션 카드(Prefect 서버·러너, 파인튜닝 실행, lm-eval 평가) |
| **모델 허브** | 메모리별 권장 규모 가이드, Hugging Face 검색 → 스테이징 다운로드(이어받기) → SeaweedFS S3 업로드 → MLflow Model Registry 등록, 스테이징 다운로드 목록(확인 후 시도별 제거), 로컬 모델 목록 |
| **MLX 스튜디오** | 4개 서브탭 — 환경·진단 / 추론 런타임 / 학습 / 서빙·채팅 (아래 표) |
| **데이터** | 수집 DAG(웹·RSS/파일/HF → 청킹 → LanceDB → SeaweedFS S3 백업), RAG 검색(dense·lexical·hybrid·exact·auto), DVC 데이터셋 버전 관리 |
| **접근 콘솔** | MLflow / SeaweedFS Filer 등 프로비저닝된 서비스로 크리덴셜 없이 원클릭 접근, 헬스 상태 조회, S3 API URL과 자격증명 확인 |
| **Air-Gap 관리** | 폐쇄망용 오프라인 번들(이미지·차트·바이너리) 다운로드와 오프라인 설치, 자산 버전 확인 |

### MLX 스튜디오 서브탭

| 서브탭 | 포함된 카드 |
|---|---|
| **환경·진단** | MLX 환경 설치·재구축(Python 버전 점검), GPU 벤치마크(측정한 칩·GPU 코어·macOS·MLX 버전·디바이스 표시), 추론 런타임 준비 상태, 남은 MLX 프로세스, CuMetal(실험적) 감지·설정 안내·스모크 테스트 |
| **추론 런타임** | oMLX 로컬 AI 런타임(시작/정지, 모델 풀), K3s 브리지, 운영(사전점검·캐시), 벤치마크 |
| **학습** | LoRA 파인튜닝(데이터셋 점검, 샘플 데이터셋, 진행률·손실 표시, 체크포인트 재개), 가드레일, 어댑터 스테이징 |
| **서빙·채팅** | `mlx_lm.server` / mlx-vlm 서빙 시작·정지, 최근 시작 이력에서 되돌리기, 응답 없음 알림, 채팅 플레이그라운드(요청 시간 제한) |

MLX 환경이 설치되기 전에는 학습·서빙 카드가 잠긴 미리보기로 표시됩니다.

### 공통 화면 요소

- **상단 헤더**: 호스트 메모리 사용량(사용/전체 GB와 비율), 읽을 수 있을 때 GPU 사용률, `VM: vz + virtiofs` 배지, 한국어/영어 전환 버튼.
- **사이드바**: 탭 목록과 함께 칩 이름, CPU 코어 수, GPU 코어 수(읽은 경우), 메모리를 보여 줍니다. 하드웨어 스펙은 앱 실행 중 한 번만 조회합니다.
- **상태 요약 스트립(대시보드)**: 클러스터·스택·연동이 준비되면 "전체 스택 준비 완료" 문구와 함께 나타나며, 클러스터 / 스택 / 연동 / 포워딩 네 상태를 점으로 보여 줍니다.

## 구동 순서

### 1. 앱 실행

릴리스 `.dmg`로 설치했다면 앱을 열고, 소스에서라면 `pnpm tauri dev`(또는 `make dev`)로 실행합니다.

### 2. 클러스터 시작

**대시보드**의 **Apple vz 기반 K8s 스타트** 버튼을 누르면, 감지된 호스트 RAM 기반으로 산정한 CPU/메모리로 다음과 같이 실행됩니다.

```bash
colima --profile kubemetal start --cpu <N> --memory <M> --vm-type=vz \
  --mount-type=virtiofs --kubernetes --k3s-listen-port 36443
```

colima는 재진입 가능하지 않습니다 — 라이프사이클 작업은 한 번에 하나만 수행되며, 진행 중에 두 번째 클러스터 변경 요청은 거부됩니다. 산정된 프로파일 이상으로 VM을 키우지 않습니다.

### 3. MLOps 스택 프로비저닝

**MLOps 스택 일괄 배포** 버튼을 누르면 대상 컨텍스트·네임스페이스·위험도를 확인한 뒤 MLflow / SeaweedFS(+크리덴셜 Secret) / Prefect / mac-gpu-bridge / NetworkPolicy 매니페스트가 클러스터에 적용됩니다.

### 4. 포트포워딩

**포트포워딩 시작** 버튼을 누르면 아래 주소로 접속할 수 있습니다. 선호 포트가 이미 점유돼 있으면 범위 안의 빈 포트로 자동으로 옮기고 화면에 실제 주소를 보여 줍니다.

- MLflow: `http://127.0.0.1:5001`
- SeaweedFS S3 API: `http://127.0.0.1:8333` (브라우저용이 아니므로 접근 콘솔에서 URL·자격증명만 확인)
- SeaweedFS Filer UI: `http://127.0.0.1:8888`
- Prefect: `http://127.0.0.1:4200`

포트포워드는 부모 프로세스와 함께 죽습니다. 접근이 갑자기 끊기면 먼저 포워드를 소유한 프로세스가 살아 있는지 확인합니다.

### 5. MLX 환경 설치

**MLX 스튜디오 → 환경·진단**에서 호스트 venv(`~/.kubemetal/venv`)를 설치합니다. 설치된 Python 중 3.11 이상인 가장 새 버전을 씁니다.

### 6. 모델 다운로드 → 파인튜닝 → 서빙

**모델 허브**에서 모델을 받고, **MLX 스튜디오 → 학습**에서 파인튜닝, **서빙·채팅**에서 서빙을 실행합니다. 파인튜닝 결과는 스테이징·매니페스트 검증을 통과해야 `~/.kubemetal/adapters/<name>`으로 승격되어 서빙에서 고를 수 있습니다. 전체 흐름은 **파이프라인** 탭에서, 서비스 접근은 **접근 콘솔** 탭에서 확인합니다.

<Mermaid chart={`flowchart LR
  HF["Hugging Face<br/>모델 검색"] --> DL["스테이징 다운로드<br/>(이어받기)"]
  DL --> UP["SeaweedFS S3<br/>업로드"]
  UP --> REG["MLflow<br/>Model Registry 등록"]
  DL --> FT["MLX LoRA<br/>파인튜닝 (호스트)"]
  FT --> STG["어댑터 스테이징<br/>검증 → 승격"]
  FT --> LOG["MLflow<br/>실험 로그"]
  STG --> SRV["mlx_lm.server<br/>서빙 :8080"]

  style HF fill:#f9fafb,stroke:#d1d5db,color:#111
  style DL fill:#eff6ff,stroke:#2563eb,color:#111
  style UP fill:#f0fdf4,stroke:#059669,color:#111
  style REG fill:#f0fdf4,stroke:#059669,color:#111
  style FT fill:#eff6ff,stroke:#2563eb,stroke-width:2px,color:#111
  style STG fill:#eff6ff,stroke:#2563eb,color:#111
  style LOG fill:#f0fdf4,stroke:#059669,color:#111
  style SRV fill:#eff6ff,stroke:#2563eb,color:#111
`} />

단계별 세부 동작은 [MLOps 파이프라인](/oss/kubemetal/mlops) 문서에 정리했습니다.

v0.3.9로 올린 뒤에는 `mlx_lm.server`로 서빙했던 파인튜닝 어댑터를 다시 시험하고, 이전에 기록한 평가를 다시 실행하세요. 이전 버전으로 만든 Air-Gap 번들은 거부되므로 다시 만들어야 합니다.

## 실측 성능 (참고)

Apple M4 Pro / 64GB, 패키징 앱 경유, 2026-07-27~28 측정값입니다(README 기록). 모델·프롬프트·하드웨어에 따라 달라집니다. 비전 학습은 이후 v0.3.6에서 `mlx_vlm.train`(mlx-vlm 0.8.1 이상)으로 바뀌었으므로 아래 학습 수치는 그 이전 경로의 기록입니다.

| 항목 | 실측값 | 조건 |
|------|--------|------|
| VLM 서빙 처리량 | 196–198 tok/s (서버 보고값) | Qwen2-VL-2B-Instruct-4bit, mlx-vlm 0.6.7, 이미지 포함 OCR 요청 |
| VLM 서빙 TTFT | 442–767 ms | 위와 동일 |
| LoRA 파인튜닝 (비전 스택 포함) | 학습 파라미터 674.5M (30.5%), 피크 메모리 8.7GB | Qwen2-VL-2B bf16, `--train-vision` |
| K8s VM 오버헤드 | 호스트 RAM 기반 자동 산정 (64GB 호스트 → VM 12GB/6CPU) | 연산은 VM 밖 호스트에서 실행 |

## 명령줄 게이트

`make help`가 엔트리포인트이며, 레시피가 정본입니다. 이름으로 알아둘 게이트는 둘입니다.

```bash
make verify          # test + lint(rustfmt·clippy·tsc·디자인 린트·IPC 타입 대조·매니페스트 참조 검사) + 라이선스 정책 + 웹 빌드
make verify-airgap   # 오프라인 기동 프로브
```

## 빌드 / 패키징

```bash
make app           # .app 번들만 (키체인에 codesigning 아이덴티티가 있으면 자동 서명)
pnpm tauri build   # .app / .dmg 번들 생성
```

산출물:

- `src-tauri/target/release/bundle/macos/KubeMetal.app`
- `src-tauri/target/release/bundle/dmg/` 아래 `.dmg`

GitHub 릴리스에는 `KubeMetal-<태그>-aarch64.dmg`가 올라갑니다(ad-hoc 서명, 공증 없음). LAN 클러스터에 접근하는 패키징 앱에는 안정된 코드 서명이 필요합니다 — 자세한 이유는 [외부 클러스터 연동](/oss/kubemetal/integration) 문서를 참고하세요.

## 트러블슈팅

앱이 보여주는 상태를 의심할 때는 CLI로 직접 확인합니다.

```bash
source scripts/colima-profile.sh
colima --profile "$KUBEMETAL_COLIMA_PROFILE" status --json
kubectl --context "$COLIMA_CONTEXT" get pods -n default

# 외부 클러스터
kubectl --context <컨텍스트> get pods -n kubemetal
```

관련 문서: [아키텍처](/oss/kubemetal/architecture) · [외부 클러스터 연동](/oss/kubemetal/integration) · [성능 최적화 & 운영](/oss/kubemetal/operations) · [로컬 추론 런타임](/oss/kubemetal/local-inference) · [Make 타깃·스크립트 레퍼런스](/oss/kubemetal/cli-reference)

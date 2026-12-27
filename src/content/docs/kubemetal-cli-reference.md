---
title: Make 타깃·스크립트 레퍼런스
description: KubeMetal 저장소의 make 타깃 전체와 변수, 환경 변수, 앱 밖에서 직접 쓰는 운영·평가 스크립트를 한곳에 모은 레퍼런스.
project: KubeMetal
path: kubemetal/cli-reference
order: 1808
lastModified: 2026-12-28
---

# Make 타깃·스크립트 레퍼런스

> 기준 버전: KubeMetal v0.3.9 (2026-12-28 릴리스) · 2026-12-28 확인

소스에서 KubeMetal을 다룰 때의 진입점은 `make help`이고, Makefile 레시피가 정본입니다. 앱 안의 클러스터 VM 크기는 호스트 RAM에서 산정하지만, Makefile의 `cluster-up`은 64GB 호스트 기준값(6CPU/12GB)을 씁니다. 기본 목표(`make`만 실행)는 `help`입니다.

## 개발·빌드

| 타깃 | 하는 일 |
|---|---|
| `install` | 프론트엔드 의존성 설치(pnpm) |
| `dev` | 앱 개발 모드 실행. vite는 `beforeDevCommand`로 자동 기동 |
| `free-dev-port` | 5173 포트를 잡고 있는 이 프로젝트의 남은 vite만 정리 (`dev`가 먼저 실행) |
| `build` | `.app` + `.dmg` 릴리스 번들 (`pnpm tauri build`) |
| `bin` | 번들 없이 실행 바이너리만(`src-tauri/target/release/kubemetal`). 반드시 tauri CLI 경유로 빌드 |
| `app` | `.app`만 생성(dmg 생략, 헤드리스 셸에서 안전). 키체인에 codesigning 아이덴티티가 있으면 그것으로 서명 |
| `install-app` | `app` 후 `/Applications/KubeMetal.app` 교체 설치 |
| `clean-light` | 프론트 산출물과 kubemetal 크레이트 fingerprint만 제거(의존성 캐시 유지). `build`/`bin`/`app`이 먼저 실행 |
| `clean` | 릴리스 빌드 캐시 전체 제거(풀 리빌드) |

## 테스트·품질 게이트

| 타깃 | 하는 일 |
|---|---|
| `check` | `cargo check` |
| `test-frontend` | TypeScript 컴파일 + Node 프론트엔드 회귀 테스트 |
| `test` | `test-frontend` + Rust 라이브러리 테스트 + Python(RAG·MLX·서포트 번들·CuMetal·kagent) + Air-Gap 번들 매니페스트·SBOM/digest 잠금 + 시뮬레이션 GPU + kubeconfig 포트 복구 테스트 |
| `lint` | rustfmt 검사, clippy(`-D warnings`), tsc, DESIGN.md 토큰 린트, IPC 타입 대조, 앱 버전·Tauri 짝 버전 대조, Colima 프로필 테스트, K8s 매니페스트 객체 간 참조 검사(`scripts/ci/check_manifests.py`, `kubectl`이 있으면 `render.sh` 결과도) |
| `fmt` | rustfmt 적용 |
| `license-check` | 번들 의존성 라이선스 정책 게이트(self-test 포함) |
| `verify` | `test` + `lint` + `license-check` + 웹 빌드 — 완료 게이트 |
| `test-e2e` | 합성 데이터 → 파인튜닝 → kagent 진단 → 코딩 패치 E2E 스위트 |
| `vuln-check` | trivy로 HIGH/CRITICAL 취약점 스캔 (네트워크 필요, `verify`에는 미포함) |
| `supply-chain-check` | cargo-deny로 Rust advisory·소스 정책 검사 (네트워크 필요) |

## 라이선스·의존성 리포트

게이트가 아니라 사람이 검토하는 리포트 도구입니다.

| 타깃 | 하는 일 |
|---|---|
| `dependency-diff [BASE=<ref>] [TARGET=<ref>]` | 업그레이드 전후 의존성·라이선스 diff (기본: 직전 태그..HEAD, git worktree로 실제 빌드하므로 네트워크 필요) |
| `runtime-license-inventory [VENV=<경로>] [OUT_DIR=<디렉터리>]` | 사용자의 MLX venv에 설치된 런타임 패키지 라이선스 인벤토리 |
| `model-license-check MODELS="org/a org/b"` 또는 `MODELS_FILE=<파일>` | 받을 모델 가중치의 라이선스를 Hugging Face API로 조회 (둘 다 없으면 오류) |

## 클러스터

| 타깃 | 하는 일 |
|---|---|
| `cluster-up` | 전용 프로필 Colima 시작 (vz, virtiofs, 6CPU/12GB, K3s API 포트 고정) |
| `cluster-down` | Colima 정지 |
| `cluster-repair` | 저장된 K3s API 포트가 바뀐 kubeconfig를 실행 중인 VM의 측정값으로 다시 쓰고 안정성 확인 |
| `status` | Colima 상태(JSON)와 파드 목록 |
| `forward` | 5001 MLflow / 8333 S3 / 8888 Filer / 8090 kagent UI 포트포워드를 백그라운드로 띄우고 각 주소의 HTTP 상태 출력 |
| `forward-stop` | 위 포트포워드 프로세스 종료 |
| `sim-gpu-up GPUS=<1..8>` | 관리 노드에 스케줄링 전용 가짜 `nvidia.com/gpu` 광고 (기본 1) |
| `sim-gpu-status` | 노드가 실제로 보고하는 `nvidia.com/gpu` 상태 |
| `sim-gpu-verify` | 요청 1 → Running, N+1 → Pending 확인 |
| `sim-gpu-down` | 광고 철회 |

## 배포·연동

| 타깃 | 하는 일 |
|---|---|
| `preflight` | 대상 도달성, StorageClass, 대상 네임스페이스를 소유한 ArgoCD Application, Kyverno Enforce 정책, 노드 서브넷과 겹치는 호스트 인터페이스(브리지 후보) 출력 |
| `render` | 대상에 맞춘 매니페스트를 표준 출력으로만 렌더 |
| `provision` | 네임스페이스 생성 후 렌더 결과 적용 |
| `kagent-up` | kagent CRD 차트 → kagent 차트 설치 (경량 values 적용) |
| `provision-all` | `provision` + `kagent-up` |
| `remote-reader-up REMOTE_CONTEXT=<컨텍스트>` | 외부 클러스터 L0 원격 읽기 연결 |
| `remote-reader-down REMOTE_CONTEXT=<컨텍스트>` | 양쪽 클러스터에서 원격 읽기 연결 제거 |
| `export-gitops NARWHAL_DIR=<경로>` | GitOps 저장소에 렌더된 매니페스트와 ArgoCD Application 파일만 내려놓음 (push 없음, `BRIDGE_HOST` 필수) |

`export-gitops`는 끝나면 GitOps 저장소에서 사람이 해야 할 남은 단계(values에 `kubemetal` 활성화, 폐쇄망 이미지 목록 추가, 푸시)를 출력합니다.

### 배포 변수

| 변수 | 기본값 | 의미 |
|---|---|---|
| `CONTEXT` | `colima-<프로필>` | 대상 kubeconfig 컨텍스트 |
| `NAMESPACE` | 관리 컨텍스트면 `default`, 그 외 `kubemetal` | 대상 네임스페이스 |
| `BRIDGE_HOST` | — | 외부 클러스터에서 필수. 검증된 호스트 브리지 주소 |
| `STORAGE_CLASS` | 대상의 기본 StorageClass | PVC StorageClass 지정 |
| `IMAGE_REGISTRY` | — | Docker Hub 이미지를 재지정할 사내 레지스트리/미러 |
| `KUBEMETAL_COLIMA_PROFILE` | `scripts/colima-profile.txt` 값 | 관리 Colima 프로필. `default`, `colima`, `colima-`로 시작하는 이름은 거부 |

관리 컨텍스트가 대상이면 렌더가 base 브리지(`host.lima.internal`)를 그대로 쓰고, 그 외에는 `BRIDGE_HOST`로 치환합니다.

## 검증·측정

| 타깃 | 하는 일 |
|---|---|
| `verify-airgap` | SBOM 검증 후 `imagePullPolicy: Never` 프로브로 오프라인 기동 확인 |
| `airgap-sbom` | 받아 둔 번들 이미지의 SPDX·digest·라이선스 증거 생성 (syft 필요, pull 없음) |
| `verify-airgap-sbom` | SBOM sha256·digest 잠금 오프라인 검증 |
| `verify-support-bundle BUNDLE=<디렉터리> [MANIFEST_SHA256=<hex>]` | 서포트 번들 오프라인 검증 |
| `storage-benchmark STORAGE_BENCH_ARGS='--directory /tmp --size-mib 1'` | 임시 파일 write+fsync/read 측정, JSON 출력 (`-s`로 레시피 출력 숨김) |

## 선택형 개발 도구 (CodeGraph)

CodeGraph CLI가 설치돼 있을 때만 동작하고, 없으면 설치 안내를 출력하고 멈춥니다.

| 타깃 | 하는 일 |
|---|---|
| `index-code` | 코드베이스 심볼 인덱싱·지식 그래프 갱신 |
| `analyze-code` | 인덱스 상태와 심볼 영향도 리포트 |
| `serve-codegraph` | AI 에이전트용 CodeGraph MCP 서버 시작 |

## 환경 변수

| 변수 | 읽는 곳 | 의미 |
|---|---|---|
| `KUBEMETAL_COLIMA_PROFILE` | 앱, Makefile, 스크립트 | 관리 Colima 프로필 이름 (위 제약 동일) |
| `KUBEMETAL_PYTHON` | 앱 (MLX 환경 설정) | 자동 탐색 대신 쓸 Python 인터프리터 절대 경로. 그래도 버전을 측정하며 3.11 미만이거나 잘못된 값이면 폴백 없이 오류. 자동 탐색이 고르지 않는 사전 릴리스 Python을 일부러 쓸 때의 통로 |
| `AIRGAP_DIR` | Air-Gap 다운로드·설치 스크립트 | 번들 디렉터리 (기본 `~/.kubemetal/airgap`) |
| `AIRGAP_ALLOW_UNVERIFIED=1` | 오프라인 설치 스크립트 | `manifest.sha256`이 없는 번들을 무결성 검증 없이 설치. 기본은 설치 중단이며, `digests.lock`·SBOM 검증은 이 값과 무관하게 필수. v0.3.9보다 이전에 만든 번들(렌더된 `manifests/kubemetal-stack.yaml` 없음)은 이 값과 관계없이 거부하므로, `kubectl`이 있는 인터넷 연결 Mac에서 다시 받아야 함 |

## 앱 밖에서 쓰는 스크립트

앱이 내부적으로 실행하는 스크립트도 직접 돌릴 수 있습니다. 로컬 추론 런타임용 검증 스크립트는 [로컬 추론 런타임](/oss/kubemetal/local-inference) 문서에 정리했습니다.

### RAG·데이터

```bash
# 인덱싱 / 검색 / DVC 커밋 (MLX venv의 Python으로 실행)
python scripts/rag/rag_host.py index --docs-dir <디렉터리> [--collection default] [--chunking fixed|heading|python|source]
python scripts/rag/rag_host.py query --query "<질문>" [--top-k 3] [--mode dense|auto|lexical|hybrid|exact] [--rewrite]   # CLI 기본 모드는 dense
python scripts/rag/rag_host.py dvc-commit --data-dir <디렉터리> [--bucket dvc-repo]

# 수집 파이프라인
python scripts/data/ingest_host.py --source-type web|rss|hf|local --source-path <URL·데이터셋·폴더> \
  [--chunk-size 500] [--chunk-overlap 50] [--dvc-backup] [--overwrite-existing]
```

- 기본 LanceDB 경로는 `~/.kubemetal/lancedb`, 기본 임베딩 모델은 `sentence-transformers/all-MiniLM-L6-v2`, DVC 원격 기본값은 `http://127.0.0.1:8333`(SeaweedFS S3)의 `dvc-repo` 버킷입니다.
- S3 자격증명은 인자가 아니라 `KUBEMETAL_S3_ACCESS_KEY` / `KUBEMETAL_S3_SECRET_KEY` 환경 변수로 받습니다.

검색 품질 평가 도구도 있습니다. 둘 다 모델을 내려받지 않습니다.

| 스크립트 | 용도 |
|---|---|
| `scripts/rag/eval_retrieval.py` | 라벨링된 질의 세트로 recall@k, binary nDCG@k, MRR, 질의 유형별 지연 측정 (표준 라이브러리만. `--ks` 기본 1,3,5, `--chunking`은 fixed·heading·both, `--json` 출력) |
| `scripts/rag/eval_compare.py` | 오프라인 실검색 비교 (`--fixture`, `--model-path`, `--repeats` 기본 5) |

### CuMetal (실험적)

| 스크립트 | 용도 |
|---|---|
| `scripts/cumetal/matrix/run_matrix.sh <out.json> [probe …]` | CUDA 호환성 매트릭스. 각 프로브를 AOT(`cumetalc`)와 JIT(clang CUDA)로 빌드해 3회 실행하고 fail-closed로 분류 (컴파일 성공만으로는 "지원"으로 보지 않음). JSON 옆에 `.md` 요약도 작성 |
| `scripts/cumetal/benchmark/run_benchmark.py` | 옵트인 SGEMM 타이밍. GPU 예약을 잡지 않으므로 유휴 상태의 Mac에서만 실행 |
| `scripts/cumetal/regression/compare.py <before.json> <after.json> <out.json>` | 보존된 두 매트릭스 결과와 증거를 오프라인으로 비교 (컴파일러·CuMetal·GPU·네트워크 호출 없음) |

관련 문서: [앱 설치 및 설정](/oss/kubemetal/getting-started) · [성능 최적화 & 운영](/oss/kubemetal/operations) · [외부 클러스터 연동](/oss/kubemetal/integration)

---
title: 앱 설치 및 설정
description: 릴리스 .dmg 설치 또는 소스 빌드, 사전 요구 사항, 첫 실행 시 클러스터·MLX 환경 준비 순서.
project: KubeMetal
path: kubemetal/getting-started
order: 1803
lastModified: 2026-12-28
---

# 앱 설치 및 설정

> 기준 버전: KubeMetal v0.3.9 (2026-12-28 릴리스) · 2026-12-28 확인

KubeMetal을 설치하고 처음 실행해 로컬 MLOps 경로가 동작하는지 확인하기까지의 순서입니다. 이전 버전에서 업데이트한다면 [성능 최적화 & 운영](/oss/kubemetal/operations)의 "v0.3.9로 업데이트한 뒤 할 일"을 확인하세요.

## 요구 사항

- macOS 14 이상, Apple Silicon (Intel Mac에는 MLX 연산 경로가 없습니다)
- Homebrew
- colima, kubectl — `brew install colima kubectl`
- MLX 환경용 Python 3.11 이상 (없으면 MLX 환경 설정이 찾은 버전과 설치 방법을 알려 주고 멈춥니다. 예: `brew install python@3.13`)
  - 자동 탐색은 CLI 검색 경로의 `python3`, `python3.<N>`을 모두 실행해 실제 버전을 재고, 3.11 이상인 가장 새 안정 버전을 고릅니다(사전 릴리스는 제외). 특정 인터프리터를 쓰려면 `KUBEMETAL_PYTHON=<절대 경로>`로 지정합니다. 이 경우에도 버전을 확인하며, 조건에 맞지 않으면 다른 Python으로 넘어가지 않고 오류를 냅니다.
- syft — Air-Gap 번들을 만들 때만 필요 (필수 SBOM 생성용). 번들을 만드는 장비에는 `kubectl`도 필요합니다.
- 소스 빌드 시: Node 22 이상, pnpm, Rust(rustup — `rust-toolchain.toml`이 1.100.1로 고정하며, rustup 프록시가 없는 Homebrew Rust는 이 파일을 무시합니다). 데스크톱 프레임워크는 Tauri 2.13 계열입니다.

기본 경로(`vz` + 호스트 MLX)에는 `krunkit`이 필요하지 않습니다. 실험적 백엔드의 의존성은 백엔드별로 따로 확인합니다.

## 방법 1 — 릴리스 .dmg 설치

GitHub Releases에서 `KubeMetal-v<버전>-aarch64.dmg`(예: `KubeMetal-v0.3.9-aarch64.dmg`)를 받아 열고 KubeMetal을 Applications로 끌어다 놓습니다.

- 릴리스 앱은 번들 전체가 ad-hoc 서명되어 있고 **공증되어 있지 않습니다.** 첫 실행 때는 확인되지 않은 개발자 안내가 뜨므로 Finder에서 우클릭 → 열기로 실행하거나 터미널에서 `xattr -cr /Applications/KubeMetal.app`을 먼저 실행합니다.
- 같은 릴리스에 LICENSE·NOTICE·THIRD-PARTY-NOTICES.md, SBOM(CycloneDX·SPDX), 모든 자산의 sha256을 담은 `release-manifest.json`이 별도 자산으로 올라갑니다.
- 앱은 실행할 때 GitHub에 인증 없는 요청 한 번으로 더 새 안정 릴리스가 있는지 확인합니다. 앱 메뉴의 "Check for Updates…"로도 확인할 수 있고, 새 버전이 있으면 릴리스 페이지를 브라우저로 열 뿐 자동으로 내려받거나 설치하지 않습니다.

> LAN의 외부 클러스터에 접근해야 한다면 ad-hoc 서명 대신 안정된 서명이 필요합니다. 이유와 방법은 [외부 클러스터 연동](/oss/kubemetal/integration)의 코드 서명 절을 참고하세요.

## 방법 2 — 소스에서 실행

```bash
git clone https://github.com/dasomel/kubemetal.git
cd kubemetal
pnpm install          # 또는 make install
pnpm tauri dev        # 또는 make dev — vite 개발 서버는 beforeDevCommand로 자동 기동
```

`make dev`는 5173 포트를 이 프로젝트의 남은 vite가 잡고 있으면 먼저 정리하고, 다른 디렉터리의 프로세스라면 건드리지 않고 멈춥니다.

패키징은 다음 중 하나를 씁니다.

```bash
make app           # .app만 생성 (dmg 생략, 헤드리스 셸에서도 안전)
make install-app   # .app 빌드 후 /Applications에 설치
pnpm tauri build   # .app + .dmg
```

화면 세션이 없는 셸에서는 `.dmg` 단계가 Finder 아이콘 배치용 AppleScript에서 멈출 수 있습니다. `CI=true pnpm tauri build --bundles app,dmg`로 그 단계를 건너뛸 수 있고, 릴리스 워크플로도 이렇게 빌드합니다.

## 첫 실행 순서

1. **클러스터 시작** — 대시보드의 **Apple vz 기반 K8s 스타트** 버튼이 호스트 RAM에서 산정한 값으로 전용 프로필 VM을 띄웁니다.
   ```bash
   colima --profile kubemetal start --cpu <N> --memory <M> \
     --vm-type=vz --mount-type=virtiofs --kubernetes --k3s-listen-port 36443
   ```
2. **MLOps 스택 프로비저닝** — **MLOps 스택 일괄 배포** 버튼이 MLflow, SeaweedFS(+S3 자격증명 Secret), Prefect, `mac-gpu-service` 브리지, NetworkPolicy를 적용합니다. 적용 전에 대상 컨텍스트·네임스페이스·위험도를 보여 주고 확인을 받습니다.
3. **포트포워딩 시작** — MLflow `5001`, SeaweedFS S3 `8333`, Filer `8888` 등이 열립니다. 선호 포트가 점유돼 있으면 범위 안의 다른 포트로 자동으로 옮깁니다.
4. **MLX 환경 설치** — MLX 스튜디오 → 환경·진단 서브탭에서 `~/.kubemetal/venv`를 만듭니다. 설치된 Python 중 3.11 이상인 가장 새 안정 버전을 고르고 `mlx-lm`, `mlx-vlm[train]>=0.8.1`을 설치합니다.
5. **작은 모델로 확인** — 모델 허브에서 작은 모델을 받고, 학습 서브탭에서 샘플 데이터셋(`~/.kubemetal/datasets/smoke`)을 만들어 짧은 LoRA 학습을 돌린 뒤 MLflow에 기록되는지 확인합니다.

저장소의 도입 가이드도 같은 순서를 권합니다 — 외부 클러스터 연동은 이 로컬 경로가 확인된 다음입니다. 모의 어댑터나 정상인 파드만으로는 네이티브 MLX/Metal 동작을 증명했다고 보지 않습니다.

## CLI로 같은 작업 하기

`make help`가 진입점이고 Makefile 레시피가 정본입니다. 전체 타깃과 변수는 [Make 타깃·스크립트 레퍼런스](/oss/kubemetal/cli-reference)에 정리했습니다.

```bash
make cluster-up       # 전용 프로필 VM 시작 (6CPU/12GB — 64GB 호스트 기준값)
make provision        # MLOps 스택 적용
make forward          # 5001 MLflow / 8333 S3 / 8888 Filer / 8090 kagent UI
make status           # 클러스터·파드 상태 요약
make cluster-down
```

관련 문서: [사용법](/oss/kubemetal/usage) · [MLOps 파이프라인](/oss/kubemetal/mlops) · [성능 최적화 & 운영](/oss/kubemetal/operations) · [Make 타깃·스크립트 레퍼런스](/oss/kubemetal/cli-reference)

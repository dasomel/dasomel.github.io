---
title: MLOps 파이프라인
description: 모델 다운로드·스테이징, 호스트 MLX LoRA 파인튜닝과 검증된 어댑터 승격, 서빙과 로컬 추론 런타임, Prefect 평가·수집, RAG까지 KubeMetal의 모델 수명주기.
project: KubeMetal
path: kubemetal/mlops
order: 1802
lastModified: 2026-12-11
---

# MLOps 파이프라인

> 기준 버전: KubeMetal v0.3.8 (2026-12-07 릴리스) · 2026-12-11 확인

KubeMetal에서 모델을 받아 파인튜닝하고 서빙·평가하기까지의 수명주기입니다. 무거운 계산은 모두 macOS 호스트에서, 기록과 저장은 K3s 안의 MLflow·SeaweedFS에서 이루어집니다.

<Mermaid chart={`flowchart LR
  HF["Hugging Face<br/>검색"] --> DL["스테이징 다운로드<br/>~/.kubemetal/model-downloads"]
  DL --> PROMO["완료 시 승격<br/>~/.kubemetal/models"]
  PROMO --> UP["SeaweedFS S3 업로드<br/>+ MLflow 등록"]
  PROMO --> FT["MLX LoRA 파인튜닝<br/>(호스트)"]
  FT --> STG["어댑터 스테이징<br/>매니페스트 검증 → 승격"]
  STG --> SRV["서빙<br/>mlx_lm.server / oMLX"]
  SRV --> EVAL["Prefect evaluate<br/>lm-eval → MLflow"]
  FT -.-> LOG["MLflow<br/>kubemetal-finetune"]`} />

## 1. 모델 다운로드 (모델 허브)

- Hugging Face를 검색하고, 메모리 구간별 권장 규모(16GB → 1~4B급, 32~48GB → 7~14B급, 64GB 이상 → 32B급 이상, `mlx-community` 4bit 모델 기준) 프리셋으로 바로 검색할 수 있습니다. 검색 결과의 크기는 가중치 추정치로 표시됩니다.
- 다운로드는 시도별 스테이징 디렉터리에서 진행되고, 모든 파일 전송이 끝나야 `~/.kubemetal/models/`로 승격됩니다. 같은 이름이 이미 있으면 덮어쓰지 않고 거부합니다.
- 시작할 때 실제 전체 크기를 계산해 표시하고, 디스크 여유가 부족하면 시작하지 않습니다.
- 파일마다 재시도·이어받기를 하고, 실패해도 이미 받은 파일을 지우지 않습니다. 같은 모델을 다시 받으면 저장소 커밋이 그대로일 때 이어서 받습니다. 실패 사유(curl 종료 코드, HTTP 상태, 오류 문구)를 그대로 보여 줍니다.
- 받은 모델은 SeaweedFS S3로 업로드하고 MLflow Model Registry에 등록할 수 있습니다. 대용량 업로드는 스트리밍으로 보내고, v0.3.5부터 SeaweedFS 데이터는 영구 볼륨(PVC)에 저장됩니다.

## 2. 데이터셋 준비

- mlx-lm 학습은 데이터 폴더에 `train.jsonl`과 `valid.jsonl`이 있어야 합니다. MLX 스튜디오가 시작 전에 폴더와 필수 파일을 점검하고, 없으면 이유를 밝히고 시작을 거부합니다.
- 새 Mac에서 경로를 시험해 볼 수 있도록 `~/.kubemetal/datasets/smoke`에 작은 샘플 데이터셋을 만들 수 있습니다. 파이프라인 확인용 샘플이며 실제 학습 데이터가 아니고, 기존 폴더는 덮어쓰지 않습니다.
- 비전(mlx-vlm) 학습은 `train.jsonl`(선택적으로 `valid.jsonl`)과 경로로 참조하는 이미지를 읽습니다.

## 3. 파인튜닝 (MLX 스튜디오 → 학습)

| 항목 | 텍스트 (mlx-lm) | 비전 (mlx-vlm) |
|---|---|---|
| 실행 | 호스트 프로세스, LoRA | `mlx_vlm.train` (mlx-vlm 0.8.1 이상) |
| 체크포인트 이어 학습 | 검증된 체크포인트에서 재개 가능 | 재개 불가로 표시 |
| 양자화 모델 | — | 시작 전에 거부 |
| 기록 | MLflow 실험 `kubemetal-finetune` | 동일 |

학습 출력은 바로 쓰이지 않습니다.

1. 시도별로 `~/.kubemetal/adapter-staging/<attempt_id>/out/`에 기록합니다.
2. 종료 코드 0, 예상 출력 리포트, sha256 매니페스트 검증이 모두 통과해야 합니다.
3. `~/.kubemetal/adapters/<name>`으로 배타적으로 승격합니다. 같은 이름이 있으면 거부하고, 실패·중지된 스테이징은 남겨 둡니다.

파인튜닝 경로는 이것 하나뿐입니다. 파이프라인 탭 오케스트레이션 카드의 파인튜닝 버튼도 같은 앱 내 실행을 시작하며, Prefect의 파인튜닝 플로우는 v0.3.0에서 제거됐습니다. 스테이징 카드는 모든 시도와 상태를 읽기 전용으로 보여 주고, 사용 중이거나 보호된 것이 아닌지 다시 확인한 뒤 체크포인트를 삭제할 수 있습니다.

학습 중에는 가드레일이 붙습니다 — 메모리 압력, 배터리 구동(옵트인), 발열 `serious` 이상(옵트인)에서 학습 프로세스를 일시정지합니다. 자세한 내용은 [성능 최적화 & 운영](/oss/kubemetal/operations)을 참고하세요.

## 4. 서빙과 로컬 추론 런타임

MLX 스튜디오는 두 가지 서빙 방식을 나눠 둡니다.

- **기존 서빙 (서빙·채팅 서브탭)**: 단일 모델 `mlx_lm.server` / mlx-vlm 서빙과 채팅 플레이그라운드. 기본 포트 8080(8080–8099 중 빈 포트). 매니페스트가 더 이상 일치하지 않는 어댑터는 서빙을 거부하고, 헬스 체크를 통과한 마지막 구성으로 롤백할 수 있습니다.
- **로컬 AI 런타임 (추론 런타임 서브탭)**: 설치돼 있으면 oMLX를 우선 런타임으로 씁니다. 항상 `127.0.0.1`로 시작·정지하고, 모델 풀의 로드/언로드·고정(pin)·TTL, 최대 동시성, SSD/RAM 계층 KV 캐시, 메모리 가드를 설정합니다. oMLX가 없으면 `mlx_lm.server`가 폴백입니다.

모델 로드 전에는 호스트 자원 사전점검이 돌아 메모리 압력이 `critical`이거나 발열이 `serious` 이상이거나 예상 모델 메모리가 Metal wired 한도의 90%를 넘으면 거부합니다. 같은 서브탭에서 K3s 파드용 프라이빗 브리지, 스트리밍 TTFT를 포함한 재현 가능한 벤치마크(증거 매니페스트로 내보내기), KV 캐시 디스크 사용량 점검과 보호된 정리를 다룹니다.

로컬 클라이언트는 런타임을 API 엔드포인트로만 다룹니다 — OpenAI 호환 `http://127.0.0.1:<포트>/v1`, K3s 안에서는 브리지를 켠 뒤 `http://mac-gpu-service:<브리지 포트>/v1`.

## 5. 평가와 수집 (Prefect)

Prefect 서버는 K3s에서, 플로우 러너는 호스트에서 돕니다. Prefect가 맡는 플로우는 두 가지입니다.

- **evaluate**: 서빙 중인 모델을 대상으로 `lm-eval`을 실행하고(기본 과제 `gsm8k`) 결과를 MLflow 실험 `kubemetal-eval`에 기록합니다.
- **ingest**: 웹/RSS, Hugging Face 데이터셋, 로컬 폴더에서 데이터를 모아 청킹하고 LanceDB에 인덱싱하며, 선택적으로 DVC로 백업합니다.

## 6. 데이터와 RAG (데이터 탭)

- 수집 DAG 카드, RAG 카드, DVC 카드가 데이터 탭에 있습니다.
- 기본 청킹은 고정 길이(500자, 50자 겹침)이고, 헤딩 인식 청킹과 Python 소스 인식 청킹은 옵트인입니다. 기본 임베딩 모델은 `sentence-transformers/all-MiniLM-L6-v2`입니다.
- 검색 모드는 dense, lexical(BM25), hybrid, exact(파일명·경로 완전 일치), auto입니다. auto는 어떤 모드를 골랐는지 이유를 밝히고, 한국어 질문은 hybrid로 보냅니다. 옵트인 로컬 질의 재작성은 시간 초과 시 원래 질의로 돌아갑니다.
- 수집할 때마다 소스 해시, 청킹 설정, 임베딩 모델, 사용 장치를 담은 provenance 매니페스트를 남기고, 인덱싱 중 건너뛰거나 읽지 못한 파일을 보고합니다.

관련 문서: [아키텍처](/oss/kubemetal/architecture) · [사용법](/oss/kubemetal/usage) · [성능 최적화 & 운영](/oss/kubemetal/operations)

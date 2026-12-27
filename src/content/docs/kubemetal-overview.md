---
title: KubeMetal 개요
description: Apple Silicon 전용 하이브리드 MLOps 데스크톱 앱 — Kubernetes 제어면과 macOS 호스트 MLX 연산을 분리해 하나의 앱으로 묶는 구조와 현재 범위.
project: KubeMetal
path: kubemetal/overview
order: 1800
lastModified: 2026-12-28
---

# KubeMetal 개요

> 기준 버전: KubeMetal v0.3.9 (2026-12-28 릴리스) · 2026-12-28 확인

**KubeMetal**은 Apple Silicon Mac 전용 하이브리드 MLOps 데스크톱 애플리케이션입니다. 표준 Kubernetes 제어면과 macOS 호스트의 네이티브 MLX 연산을 Tauri v2(Rust) + React/TypeScript 앱 하나로 묶습니다.

## 핵심 개념 — Control / Compute 분리

KubeMetal은 제어(Control)와 연산(Compute)을 물리적으로 나눕니다.

- **제어면**: MLflow, SeaweedFS, Prefect가 Colima(`vz` + `virtiofs`) 위의 경량 K3s 클러스터에서 파드로 실행됩니다.
- **연산**: MLX 파인튜닝과 모델 서빙은 Tauri/Rust 백엔드가 직접 띄우는 **macOS 호스트 프로세스**로 실행됩니다.

MLX는 Apple Silicon/macOS 네이티브 런타임이고, Linux VM 안의 K8s 파드로 Metal GPU를 넘기는 경로를 전제하지 않습니다. 그래서 Kubernetes는 실험 추적·아티팩트 저장·오케스트레이션을 맡고, GPU를 쓰는 계산은 VM 밖 호스트에서 돕니다.

## 연산 백엔드 방향

v0.3 계열에서는 모든 AI 작업이 하나의 런타임을 거친다고 가정하지 않고 `ComputeBackend` 계약으로 정리하는 방향을 문서화하고 있습니다.

| 백엔드 | 역할 | 상태 |
|---|---|---|
| `host-mlx` | macOS 네이티브 MLX 파인튜닝·서빙 | **기본 / 검증됨** |
| `host-cumetal` | Apple Silicon에서 CUDA 호환성 실험 | 실험적 |
| `krunkit-container` | Colima krunkit GPU 컨테이너 경로 | 실험적 — K3s 스케줄링은 미검증 |
| `remote-kubernetes` | 원격 NVIDIA/NPU 가속기 클러스터 | 확장 경로 |

VM/컨테이너에서 GPU에 접근된다고 해서 K3s가 그 GPU를 리소스로 발견·할당·스케줄·격리할 수 있다는 뜻은 아니기 때문에, DRA/Kueue 연동은 실제로 스케줄 가능한 가속기 리소스가 입증된 뒤로 미뤄 둡니다.

## 앱 구성

앱은 8개 탭으로 구성됩니다 — 대시보드, kagent 운영, 파이프라인, 모델 허브, MLX 스튜디오, 데이터, 접근 콘솔, Air-Gap 관리. MLX 스튜디오는 다시 환경·진단 / 추론 런타임 / 학습 / 서빙·채팅 서브탭으로 나뉩니다. 탭별 역할은 [사용법](/oss/kubemetal/usage) 문서에 정리했습니다.

## v0.2.0 이후 달라진 것 (요약)

- **전용 Colima 프로필**: 관리 VM이 `kubemetal` 프로필(컨텍스트 `colima-kubemetal`)에서 돌고, 새 VM은 K3s API 포트를 36443으로 고정합니다. 기존 `default` VM은 건드리지 않습니다.
- **로컬 추론 런타임**: oMLX를 우선 런타임으로, `mlx_lm.server`를 폴백으로 둡니다. K3s 파드가 루프백 전용 런타임을 호출할 수 있게 하는 프라이빗 브리지, 벤치마크, KV 캐시 점검이 추가됐습니다.
- **검증된 학습 산출물**: 파인튜닝 결과는 스테이징 → sha256 매니페스트 검증 → 배타적 승격을 거쳐야 어댑터로 노출되고, mlx-lm 학습은 체크포인트에서 이어서 학습할 수 있습니다.
- **호스트 자원 게이트**: 메모리 압력·발열 상태를 보고 모델 로드·학습·서빙 시작을 거부할 수 있습니다.
- **운영 가시성**: 대시보드 헬스 패널, 비밀값을 가린 서포트 번들, 남아 있는 MLX 프로세스 탐지, GPU 벤치마크.
- **보안·공급망**: 클러스터 파드를 non-root·읽기 전용 루트 파일시스템·기본 거부 NetworkPolicy로 실행하고(Prefect의 볼륨 권한 init 컨테이너만 root), 릴리스와 Air-Gap 번들에 SBOM과 digest 잠금을 붙입니다.
- **배포 형태**: 릴리스 자산은 `.dmg` 하나와 라이선스 고지·SBOM·`release-manifest.json`입니다. 앱은 ad-hoc 서명되며 공증(notarization)은 되어 있지 않습니다.

## v0.3.9에서 달라진 것 (요약)

- **서빙과 평가의 정확성**: 파인튜닝 어댑터가 실제로 적용되지 않으면 서빙이 실패하고, 앱에서 실행하는 평가는 앱이 시작한 mlx-lm 서버의 모델·어댑터 그대로만 수행합니다.
- **서빙 운영**: 최근 20회 서빙 시작 이력과 확인 후 되돌리기(oMLX 포함), 응답이 멈춘 서버 알림, 플레이그라운드 요청 타임아웃이 추가됐습니다.
- **상태 표시**: 대시보드 헬스 요약이 구성 요소별 여섯 상태와 원인을 보여 줍니다.
- **Air-Gap**: 설치는 렌더된 KubeMetal 스택만 적용하며 이전 버전 번들은 거부합니다.

이전 버전에서 업데이트한다면 [성능 최적화 & 운영](/oss/kubemetal/operations)의 "v0.3.9로 업데이트한 뒤 할 일"을 먼저 확인하세요.

## 외부 클러스터와의 관계

스택의 집은 앱 자신의 K3s입니다. 이미 운영 중인 클러스터는 기본적으로 kagent 에이전트만 올려 관찰·진단 대상으로 붙이고(L1), 읽기 전용 ServiceAccount 하나로 진단만 하는 경로(L0)와 MLOps 스택을 통째로 배포하는 옵트인 경로(L2)가 따로 있습니다. 자세한 내용은 [외부 클러스터 연동](/oss/kubemetal/integration)을 참고하세요.

관련 문서: [시스템 아키텍처](/oss/kubemetal/architecture) · [앱 설치 및 설정](/oss/kubemetal/getting-started) · [MLOps 파이프라인](/oss/kubemetal/mlops) · [성능 최적화 & 운영](/oss/kubemetal/operations) · [로컬 추론 런타임](/oss/kubemetal/local-inference) · [Make 타깃·스크립트 레퍼런스](/oss/kubemetal/cli-reference)

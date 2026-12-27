---
title: Siqoq 개요
description: Simulation-to-edge Physical AI infrastructure의 목표와 현재 구현 경계.
project: Siqoq
path: siqoq/overview
order: 1700
lastModified: 2026-12-23
---

# Siqoq 개요

> 기준 버전: Siqoq main 6edac62 (2026-12-21) · 2026-12-23 확인

Siqoq는 model training framework, robot SDK, ROS 2 또는 Kubernetes를 대체하지 않습니다. 이들을 필요에 따라 연결하면서 simulation과 실제 edge 실행 환경 사이의 contract를 안정화하는 프로젝트입니다. README는 현재 상태를 "Early bootstrap / architecture validation"으로 표시하며, 패키지 버전은 `0.1.0.dev0`이고 release tag는 없습니다.

## 해결하려는 문제

- simulated camera와 real camera가 다른 downstream API를 만드는 문제
- accelerator 선택이 application logic까지 전파되는 문제
- policy/agent가 hardware actuator를 직접 호출하는 안전 경계 문제
- perception부터 action까지 하나의 trace로 설명하기 어려운 문제

## 현재와 계획의 구분

2026-09 문서에서 "다음 검증"과 "계획"으로 두었던 항목 중 상당수가 mock/fixture 수준의 코드와 테스트로 들어왔습니다. 다만 실제 장치·브로커·클러스터에서 검증된 경로는 아직 없습니다.

| 구분 | 범위 |
|---|---|
| 구현되어 테스트로 뒷받침됨 | Python package와 CLI, `SemanticEvent` schema v1, generated/fixture/recorded video 센서, LiDAR·depth·IMU mock/fixture 센서, deterministic scenario runner와 7개 항목 catalog, mock policy·safety gate·actuator·GPIO, capability discovery, workload spec, placement, fleet inventory·결과 집계, local/cloud 라우팅(cloud는 mock), skill catalog, decision trace, optional OpenTelemetry, read-only 로컬 웹 대시보드, amd64/arm64 컨테이너 빌드 |
| 코드는 있으나 실제 환경 미검증 | `UsbWebcamFrameSensor`(실제 USB 장치), `OnnxCvInferenceAdapter`(모델 출력 parsing 미구현), `NatsTransport`/`MqttTransport`(실제 브로커), arm64 이미지의 실제 하드웨어 실행 |
| 계획 또는 평가 문서만 있음 | Isaac Sim/Gazebo, Jetson/TensorRT, ROS 2 bridge, MCU·실제 GPIO, K3s/Kubernetes와 GitOps, 실행 sandbox(smolvm), 디지털 트윈, LeRobot·MCP bridge, Windows 지원 |

`src/siqoq/` 코드의 마지막 변경은 2026-09-29이고, 이후 커밋은 문서·agent 지침·dev 도구 버전 하한·research evidence 수집입니다. 코드 기준의 구현 범위는 저장소의 `docs/IMPLEMENTATION-STATUS.md`에 정리되어 있으며, 2026-12-11에 `ce73e0a`와 대조해 갱신되었습니다.

## 성숙도 단계 기준 위치

<Mermaid chart={`flowchart LR
  S0["S0 Laptop / generated, recorded"] --> S1["S1 Laptop / real USB sensor"]
  S0 --> S2["S2 Simulation / deterministic scenarios"]
  S1 --> S3["S3 Edge / Jetson, ARM, x86"]
  S2 --> S3
  S3 --> S4["S4 Physical action"]
  S4 --> S5["S5 Fleet / GitOps"]`} />

| 단계 | 현재 상태 |
|---|---|
| S0 | 테스트로 뒷받침됨 (`siqoq demo`, generated/fixture 입력) |
| S1 | USB webcam 어댑터 코드만 있음, 실제 장치 evidence 없음 |
| S2 | 테스트로 뒷받침됨 (scenario catalog가 CI `pytest`에서 실행) |
| S3 | arm64 이미지는 QEMU 빌드만 검증, Jetson 프로파일은 평가 문서 |
| S4 | mock actuator·mock GPIO만 존재, 실제 GPIO/LiDAR는 `NotImplementedError` stub |
| S5 | 단일 프로세스 fleet 모델만 존재, 실제 멀티노드·GitOps 없음 |

## 평가 문서

`docs/evaluations/`에는 구현 전에 범위를 정리한 평가 문서가 있습니다: Isaac Sim, Gazebo, ROS 2 bridge, TensorRT, Jetson 배포 프로파일, K3s/Kubernetes, LeRobot, MCP bridge, Windows 지원, 디지털 트윈 검증, smolvm 기반 실행 sandbox(Phase A), sim-to-edge skill 재검증, 하드웨어 없는 sim-to-edge workflow replay 기록. smolvm 평가는 현재 코드에 동적 코드 실행 경로가 없음을 확인하고, sandbox는 아직 없는 기능보다 앞서 도입될 새 인프라라는 결론을 기록합니다.

현재 문서는 target architecture를 설명하지만, 계획 항목을 실행 가능한 기능으로 주장하지 않습니다.

## 문서 구성

| 문서 | 내용 |
|---|---|
| [아키텍처](/oss/siqoq/architecture) | contract와 계층, scenario·fleet 모델, 배포 모드 |
| [개발 및 검증](/oss/siqoq/development) | 설치, Makefile, CI, 회귀 게이트, research evidence |
| [CLI 레퍼런스](/oss/siqoq/cli) | 명령·옵션과 입력 파일 형식, 컨테이너 실행 |
| [어댑터와 Python API](/oss/siqoq/adapters) | 센서·inference·transport·action·telemetry 클래스 |
| [로컬 웹 대시보드](/oss/siqoq/dashboard) | `ui serve`의 화면, API, 보안 경계 |

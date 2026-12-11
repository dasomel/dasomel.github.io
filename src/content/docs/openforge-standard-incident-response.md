---
title: 보안 및 장애 대응 표준
description: 손상 의심 의존성·산출물·자격증명·워크플로를 공급망 사고로 다루는 대응 수명주기와 영향 범위 추적.
project: OpenForge
path: openforge/standards/incident-response
order: 1032
lastModified: 2026-12-11
---

# 보안 및 장애 대응 표준

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

손상이 의심되는 의존성, 산출물, 자격증명, 워크플로, 메인테이너 계정은 반증될 때까지 **공급망 사고(supply-chain incident)** 로 다룹니다.

## 대응 수명주기

```text
Detect → Contain → Quarantine → Revoke/Rotate → Determine Blast Radius
→ Rebuild → Verify → Recover → Notify → Add Regression Control
```

## 최소 대응 조치

1. 영향받는 버전/산출물의 승격(promotion)을 동결합니다.
2. 의존성, 산출물, 워크플로, 자격증명을 격리(quarantine)합니다.
3. 노출된 자격증명, 특히 publish와 클라우드 신원을 폐기하거나 교체합니다.
4. 영향받는 커밋, 빌드, 릴리스, downstream 소비자를 식별합니다.
5. last-known-good 의존성/산출물 집합을 복원합니다.
6. 깨끗하고 승인된 환경에서 다시 빌드합니다.
7. 산출물 신원, provenance, SBOM, 보안 결과를 검증합니다.
8. 사고 증거를 기록하고 탐지·회귀 통제를 갱신합니다.

## 영향 범위 (Blast Radius)

영향받는 패키지/버전, 소스 커밋, CI 워크플로 실행, 생성된 산출물, 게시된 버전, 해당 산출물을 소비하는 저장소, 노출 가능성이 있는 자격증명, 도달 가능했던 환경을 추적합니다.

## 긴급 릴리스

긴급 수정은 사유, 범위, 위험, 소유자/리뷰어(가능한 경우), 검증 증거, rollback 계획을 담은 예외가 있을 때만 정기 cooling을 우회할 수 있습니다. 일반적인 장애 분석 흐름은 [문제 해결 가이드](/oss/openforge/troubleshooting)를 참고합니다.

## 원문 및 권위 소스 (Canonical Source)

- [Security and Supply-Chain Incident Response](https://github.com/dasomel/openforge/blob/main/docs/incident-response.md)

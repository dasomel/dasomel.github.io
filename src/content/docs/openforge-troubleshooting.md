---
title: 문제 해결 가이드
description: 재현-회귀 테스트-최소 수정 순서의 결함 검증, 운영 교훈 기록, 공급망 사고 대응 흐름.
project: OpenForge
path: openforge/troubleshooting
order: 1008
lastModified: 2026-12-11
---

# 문제 해결 가이드 (Troubleshooting)

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

OpenForge는 추측 대신 **재현 가능한 증거**를 중심으로 문제를 분석합니다. 이 페이지는 저장소의 관련 규칙을 한곳에 모은 것입니다.

## 1. 결함 수정 검증

OpenForge 저장소의 `bug-fix-verification` 행동 정의는 다음 순서를 권장합니다.

```text
reproduce
  -> failing regression test or executable evidence
  -> minimal fix
  -> same test/evidence passes
  -> relevant regression suite
```

- 테스트나 재현이 의도한 구현을 그대로 옮긴 것이 아니라 결함 자체를 보여주는지 확인합니다.
- 결정론적 자동화가 어렵다면 재현을 실행 가능한 형태로 두고 자동화할 수 없는 이유를 기록합니다.
- 재현되지 않으면 수정을 추측하지 않습니다. 환경, 입력, 로그, 가정을 좁혀 실패를 분리하거나, 부족한 증거를 명시하고 멈춥니다.
- 피해야 할 실패 유형: 구현을 그대로 반영해 통과하는 테스트, 재현 없이 증상만 보고 고치기, 수정 후 회귀 검사 생략, 분리되지 않은 근본 원인 주장.

## 2. 운영 교훈 기록

운영 장애나 예상치 못한 통합 동작에서 재사용 가능한 교훈을 얻으면 [개발 표준](/oss/openforge/standards/development)의 흐름을 따릅니다.

```text
Incident → Discriminator → Fix → Regression test → Documentation
```

레퍼런스 메트릭은 `lessons-log*.md`나 `mistakes-log*.md` 같은 교훈 기록을 **권장** 항목으로 둡니다(필수 아님). 기록은 간결하게, 필요하면 날짜와 함께, 실행 가능하게 유지합니다. 반복 가능한 약점이 드러나면 결정론적 CI/회귀 검사를 추가하고 관련 표준을 갱신합니다.

## 3. 보안·공급망 사고

침해가 의심되는 의존성, 산출물, 자격증명, 워크플로, 메인테이너 계정은 반증될 때까지 공급망 사고로 다룹니다.

```text
Detect → Contain → Quarantine → Revoke/Rotate → Determine Blast Radius
→ Rebuild → Verify → Recover → Notify → Add Regression Control
```

상세 절차와 영향 범위 추적 항목은 [사고 대응 표준](/oss/openforge/standards/incident-response)을 참고하세요.

## 4. CI 장애

CI나 외부 서비스 장애가 보안 게이트 우회로 이어지지 않도록 하는 기준은 [CI/CD 복원력 표준](/oss/openforge/standards/ci-resilience)에 있습니다.

## 원문 및 권위 소스 (Canonical Source)

- [Bug Fix Verification behavior](https://github.com/dasomel/openforge/blob/main/.agents/behaviors/bug-fix-verification/BEHAVIOR.md)
- [Development Standard](https://github.com/dasomel/openforge/blob/main/docs/development.md)
- [Security and Supply-Chain Incident Response Standard](https://github.com/dasomel/openforge/blob/main/docs/incident-response.md)

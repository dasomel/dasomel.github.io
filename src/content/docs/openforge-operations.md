---
title: 운영 가이드
description: 헬스 체크와 관측성 계약, 설정·시크릿 분리, 백업/복구 검증, 운영 교훈 기록과 L3 런타임 증거.
project: OpenForge
path: openforge/operations
order: 1006
lastModified: 2026-12-11
---

# 운영 가이드 (Operations)

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

OpenForge 기반 프로젝트는 빌드 방법뿐 아니라 배포 이후의 운영도 문서화하고 검증합니다. 이 페이지는 저장소 템플릿과 표준에 있는 운영 계약을 모은 것입니다.

## 1. 헬스 체크와 관측성 (`templates/observability/otel-baseline.yml`)

- liveness(`/healthz`)와 readiness(`/readyz`)를 분리해 노출합니다.
- timestamp, level, service, version, 가능하면 correlation/trace ID를 포함한 구조화 로그를 남깁니다.
- 워크로드에 맞는 애플리케이션 메트릭을 노출합니다.
- 분산 추적을 쓰면 W3C Trace Context를 전파합니다.
- 텔레메트리 엔드포인트와 필요한 자격증명을 문서화합니다.
- 로그에 시크릿과 개인 정보를 남기지 않습니다.

## 2. 설정과 신원

- 환경별 설정은 명시적으로 두고, 시크릿이 아닌 `.env.example` 같은 안전한 예시만 커밋합니다. 필수 설정이 없으면 명확히 실패합니다.
- OIDC/SSO 연동(`templates/identity/oidc-sso.md`)은 클라이언트 시크릿을 하드코딩하지 않고, issuer·audience·서명·만료·nonce/state·redirect URI를 검증하며, 인증과 인가 정책을 분리하고, 로그아웃/세션 무효화 동작을 문서화합니다.
- 자격증명과 신원 분리는 [시크릿 및 머신 신원 표준](/oss/openforge/standards/secrets-identity)을 따릅니다.

## 3. 백업과 복구 검증 (`templates/backup/restore-runbook.md`)

백업은 일관된 스냅샷이나 애플리케이션 인지 덤프를 만들고, 소스 버전과 시각을 기록하고, 암호화해 주 장애 도메인 밖에 저장하고, 무결성을 확인하고, last-known-good 백업을 최소 하나 유지합니다. 복구는 다음 흐름으로 검증합니다.

```text
backup
  ↓
restore into isolated environment
  ↓
application startup
  ↓
health checks
  ↓
data consistency checks
  ↓
smoke/E2E test
```

복구 증거에는 백업 식별자, 복구 소요 시간, 달성한 RPO/RTO, 무결성 검사, 애플리케이션 검증 결과를 남깁니다.

## 4. 런타임 증거 (L3)

`openforge assess --runtime`은 읽기 전용 `kubectl get` 호출로 노드·워크로드 가용성, probe와 리소스 정책, PDB·NetworkPolicy 적용률, RBAC와 Pod 보안 위험, deprecated API 사용, PVC 바인딩, cert-manager 인증서 만료, Velero 백업·복구 최신성, Prometheus·Alertmanager 상태, Argo CD/Flux 동기화 등을 평가합니다. 해당 API가 없거나 권한이 없으면 점수를 임의로 낮추지 않고 `SKIP`으로 기록합니다. 자세한 규칙은 [성숙도 평가 CLI](/oss/openforge/assessment)를 참고하세요.

## 5. 운영 교훈 기록

운영 장애나 예상치 못한 통합 동작에서 재사용 가능한 교훈을 얻으면 다음 흐름으로 남깁니다.

```text
Incident → Discriminator → Fix → Regression test → Documentation
```

기록은 간결하게, 필요하면 날짜와 함께, 실행 가능하게 유지합니다. 진단 방법은 [문제 해결 가이드](/oss/openforge/troubleshooting), 보안·공급망 사고는 [사고 대응 표준](/oss/openforge/standards/incident-response)을 참고하세요.

## 원문 및 권위 소스 (Canonical Source)

- [OpenTelemetry Observability Baseline](https://github.com/dasomel/openforge/blob/main/templates/observability/otel-baseline.yml)
- [Backup / Restore Runbook Template](https://github.com/dasomel/openforge/blob/main/templates/backup/restore-runbook.md)
- [OIDC / SSO Integration Baseline](https://github.com/dasomel/openforge/blob/main/templates/identity/oidc-sso.md)
- [Development Standard — Operational knowledge](https://github.com/dasomel/openforge/blob/main/docs/development.md)

---
title: 업그레이드 및 호환성 엔지니어링 표준
description: 업그레이드를 엔지니어링 변경으로 다루기 위한 분류, 워크플로 영향 분석, 롤백 경로와 증거 체인.
project: OpenForge
path: openforge/standards/upgrade-compatibility
order: 1022
lastModified: 2026-12-28
---

# 업그레이드 및 호환성 엔지니어링 표준

> 기준 버전: OpenForge main 43620b3 (2026-12-27) · 2026-12-28 확인

업그레이드는 버전 치환이 아니라 **엔지니어링 변경**입니다. 호환성은 필요조건이지만 채택의 충분한 증거는 아닙니다.

## 요구 사항

- 해당되는 경우 지원 버전/호환성 매트릭스를 유지합니다.
- 업그레이드를 patch, minor, major, 런타임/툴체인, 보안, 마이그레이션 변경으로 분류합니다.
- 일상적인 업그레이드에 의존성 cooling/리뷰 정책을 적용합니다.
- 이전·대상 버전, 의존성 그래프 변화, 알려진 breaking change를 기록합니다.
- 병합 전에 영향받는 빌드, 테스트, 패키지, 배포, 릴리스 워크플로를 식별합니다.
- 변경에 맞는 clean build, 회귀, 호환성 검증을 실행합니다.
- 릴리스에 중요한 업그레이드는 last-known-good 버전과 결정론적 롤백 경로를 보존합니다.
- major/런타임/툴체인 변경은 가능한 곳에서 canary나 단계적 채택을 사용합니다.
- deprecation과 마이그레이션 조치를 문서화합니다.
- 호환성 테스트가 무결성, provenance, 보안 실패를 덮어쓰지 못하게 합니다.

## 런타임/툴체인 마이그레이션

npm → pnpm, Node → Bun 같은 마이그레이션은 이전 툴체인에 의존하는 모든 워크플로, 스크립트, 개발자 문서, 컨테이너, 릴리스 경로를 점검해야 합니다(MUST). 이 요구는 [ADR-0005](https://github.com/dasomel/openforge/blob/main/docs/adr/0005-require-workflow-impact-analysis-for-upgrades.md)의 결정입니다.

## 증거

업그레이드 증거에는 다음 흐름이 포함되는 것이 좋습니다(SHOULD).

```text
previous version
→ target version
→ dependency diff
→ compatibility matrix
→ build/test result
→ security result
→ artifact digest
→ rollback reference
```

## 포트폴리오 업그레이드 시스템

이 표준을 저장소 전반의 반복 절차로 옮긴 것이 [Portfolio Upgrade System](https://github.com/dasomel/openforge/blob/main/docs/upgrade-system.md)입니다.

- `portfolio/version-matrix.json`은 저장소별 고정 버전, 테스트한 Kubernetes minor, 선언 지원 범위, 격차를 모은 색인입니다. 저장소 자체 매트릭스가 권위 소스이며, 어긋나면 포트폴리오 항목을 고칩니다.
- PR에서는 `check-version-matrix.py --warn-only`가 주석만 남기고, 주간 `version-matrix-freshness.yml`(월요일 03:41 UTC)이 strict로 검사합니다. EOL이 지난 고정 버전, 매트릭스에도 `excluded` 사유에도 없는 프로젝트는 오류이고, 60일 이내 EOL, 선언 범위 없음, 45일 넘은 `as_of` 등은 경고입니다.
- 주기: 매주 검사와 Dependabot PR, 매월 업스트림 수명주기 갱신, Kubernetes minor 릴리스마다 cooling 이후 절차 수행.
- 연쇄 순서는 `portfolio/relationships.json` 의존 순서를 따라 `kube-ready-box` → `nfs-quota-agent`·`ldapium` → `narwhal` → `beluga`·`kubemetal`·`clusterdeck` → 독립 저장소이며, 병합·태그·릴리스는 소유자가 합니다.

## 원문 및 권위 소스 (Canonical Source)

- [Upgrade and Compatibility Engineering Standard](https://github.com/dasomel/openforge/blob/main/docs/upgrade-compatibility.md)
- [Portfolio Upgrade System](https://github.com/dasomel/openforge/blob/main/docs/upgrade-system.md)

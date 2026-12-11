---
title: CI/CD 표준
description: 병합 전 최소 CI 단계, 빌드 명령의 워크플로 계약 및 릴리스 전달 기준.
project: OpenForge
path: openforge/standards/ci-cd
order: 1017
lastModified: 2026-12-11
---

# CI/CD 표준

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

CI는 병합 전에 반복 가능한 검증을, CD는 통제되고 재현 가능한 전달을 제공해야 합니다.

## 최소 CI

```text
format → lint → typecheck → test → build
```

해당되면 통합/E2E 테스트, 컨테이너 빌드, 취약점·라이선스 스캔, SBOM, provenance/attestation, Helm/Kubernetes 검증, 의존성·버전 일관성 검사, 문서 및 이중 언어 파일명 검사를 추가합니다.

## 워크플로 계약

- 저장소의 빌드 명령은 그것을 호출하는 **모든 워크플로와의 계약**입니다. 의존성, 런타임, 패키지 매니저, 빌드 명령이 바뀌면 그 명령을 실행할 수 있는 CI·CD·릴리스 워크플로를 전부 점검합니다.
- 영향받는 워크플로는 필요한 런타임/도구를 명시적으로 설치하거나 상속해야 하며, runner에 암묵적으로 설치된 도구에 의존하지 않습니다.
- 권장 순서: `setup runtime/toolchain → verify version → install dependencies deterministically → test → build/package/release`
- Class C/D 변경은 [변경 관리 표준](/oss/openforge/standards/change-management)을 따르고 워크플로 영향을 기록합니다.

## Pull Request와 회귀 지식

- 필수 검사는 브랜치 보호 후보입니다([브랜치 보호 표준](/oss/openforge/standards/branch-protection)).
- PR은 관련 Issue를 연결하고 테스트, 문서 영향, 아키텍처 영향을, Class C/D라면 영향받는 워크플로와 런타임/툴체인 변경을 설명합니다.
- 알려진 통합 실패는 가능하면 결정론적 CI 검사로 바꾸고, 해당 Issue·incident/lesson 기록·ADR과 연결합니다. 일회성 수정이 아니라 **실패 유형(failure class)** 에 대한 검사여야 합니다.

## 릴리스와 공급망

릴리스를 만드는 저장소는 `Source → Dependency/Provenance → Build → Test → Scan → SBOM/Provenance → Sign → Publish` 흐름을 권장하고 릴리스 권한을 최소로 유지합니다. 릴리스 워크플로는 결정론적이고 버전이 있으며 커밋까지 추적 가능해야 하고, 각 워크플로가 독립적으로 빌드 계약을 충족해야 합니다. 에어갭/self-hosted 프로젝트는 공용 레지스트리나 인터넷 접근을 가정하지 않고 오프라인 자산 전체를 검증합니다.

## 원문 및 권위 소스 (Canonical Source)

- [CI/CD Standard](https://github.com/dasomel/openforge/blob/main/docs/ci-cd.md)

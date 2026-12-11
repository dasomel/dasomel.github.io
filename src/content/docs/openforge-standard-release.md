---
title: 릴리스 표준
description: Semantic Versioning, 버전 호환성 인벤토리, 영/한 CHANGELOG 쌍, 릴리스 가이드와 체크리스트.
project: OpenForge
path: openforge/standards/release
order: 1033
lastModified: 2026-12-11
---

# 릴리스 표준

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

예측 가능한 릴리스 수명주기를 사용하고 릴리스 산출물을 추적 가능하게 유지합니다.

## 핵심 규칙

- **버전 관리**: 적합한 경우 Semantic Versioning(`MAJOR.MINOR.PATCH`)을 사용하고 breaking change를 명확히 문서화합니다. 애플리케이션, 이미지, Helm chart, CLI, base image, 배포 번들처럼 여러 산출물이 버전을 가지면 `VERSIONS.md` 같은 하나의 권위 있는 호환성 인벤토리를 두고 가능하면 drift를 자동 검증합니다.
- **변경 이력**: `CHANGELOG.md`와 `CHANGELOG-ko.md`를 의미상 동기화된 쌍으로 유지합니다.
- **릴리스 가이드**: 패키징이 단순하지 않은 프로젝트는 `RELEASING.md` / `RELEASING-ko.md`에 버전 bump, 산출물 빌드, 서명/provenance, 레지스트리 게시, 검증, rollback/복구를 문서화합니다.

## 릴리스 체크리스트

- 릴리스 커밋에서 CI 통과
- 보안/의존성 검사 검토
- 버전을 일관되게 갱신하고, 해당되면 호환성 인벤토리 갱신
- 변경 이력과 영/한 릴리스 노트 준비
- 알려진 커밋에서 산출물 게시
- 해당되면 이미지/패키지 provenance와 SBOM 생성, 가능하면 산출물 digest 기록
- 해당되면 rollback/복구 노트 작성

## OpenForge 자체 현황

OpenForge 저장소는 `v*` 태그 push 시 Linux/macOS(amd64·arm64)용 `openforge` 바이너리와 SHA-256 파일을 GitHub Release로 게시하는 `release-rust.yml` 워크플로를 갖추고 있습니다. 확인 시점 기준으로 아직 릴리스 태그는 없으며, CLI는 소스에서 빌드해 사용합니다([성숙도 평가 CLI](/oss/openforge/assessment) 참고). 릴리스 경계의 보안 요건은 [릴리스 보안 표준](/oss/openforge/standards/release-security)을 따릅니다.

## 원문 및 권위 소스 (Canonical Source)

- [Release Standard](https://github.com/dasomel/openforge/blob/main/docs/release.md)

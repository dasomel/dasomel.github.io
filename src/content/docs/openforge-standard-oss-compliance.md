---
title: 오픈소스 컴플라이언스 표준
description: 프로젝트 라이선스 선택, 서드파티 라이선스 추적, 저작권·고지 보존 및 SPDX 식별자.
project: OpenForge
path: openforge/standards/oss-compliance
order: 1038
lastModified: 2026-12-11
---

# 오픈소스 컴플라이언스 표준

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

라이선스, 저작자 표시, 서드파티 컴포넌트를 엔지니어링 작업의 일부로 다룹니다. 표준은 특정 라이선스를 강제하지 않습니다(OpenForge 저장소 자체는 Apache License 2.0을 사용합니다).

## 규칙

- 첫 공개 릴리스 전에 프로젝트 라이선스를 정하고 게시합니다.
- 서드파티 의존성과 그 라이선스를 추적합니다.
- 필요한 저작권 및 저작자 고지를 보존합니다.
- 소스가 공개되어 있다고 permissive 라이선스라고 가정하지 않습니다.
- source-available 라이선스와 copyleft 라이선스는 별도로 검토합니다.
- 필요하면 NOTICE 또는 서드파티 고지 파일을 유지합니다.
- 중요한 라이선스 예외나 배포 제약을 문서화합니다.

## 권장 산출물

```text
LICENSE
NOTICE
THIRD-PARTY-LICENSES.md
```

가능한 곳에서는 SPDX 식별자를 사용합니다. 외부 기여의 인바운드 조건(DCO 등)은 [OSS 릴리스 준비 표준](/oss/openforge/standards/oss-release-readiness)에서 다룹니다.

## 원문 및 권위 소스 (Canonical Source)

- [OSS Compliance Standard](https://github.com/dasomel/openforge/blob/main/docs/oss-compliance.md)

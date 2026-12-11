---
title: 재현 가능한 빌드 표준
description: 소스·의존성·툴체인·빌더·산출물 신원을 묶어 릴리스 빌드를 재현 가능하게 하는 기준.
project: OpenForge
path: openforge/standards/reproducible-build
order: 1020
lastModified: 2026-12-11
---

# 재현 가능한 빌드 표준

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

릴리스에 중요한 빌드는 불변의 소스, 의존성, 툴체인 입력에서 재현 가능해야 합니다(SHOULD).

## 빌드 신원 (Build Identity)

소스 커밋, 의존성 lock/checksum 상태, 컴파일러/인터프리터/런타임 버전, 빌드 도구 버전, base image/빌더 신원, 관련 환경/프로필, 생성 입력 버전, 결과 산출물 digest를 기록하거나 서로 묶습니다.

## 통제

- 릴리스에 중요한 입력을 고정합니다.
- 가능하면 hermetic/격리된 빌드를 우선합니다.
- 선언되지 않은 runner 사전 설치 도구에 의존하지 않습니다.
- 가능한 곳에서 타임스탬프와 비결정적 메타데이터를 정규화합니다.
- 중요한 산출물은 반복된 clean build 결과를 비교합니다.
- 에어갭/오프라인 지원을 주장하면 오프라인 재현을 지원합니다.
- 의존성과 빌더 컨텍스트를 재구성하는 데 필요한 빌드 증거를 보존합니다.

## 신뢰 원칙

재현 가능한 빌드는 프로세스와 입력의 **일관성**을 증명할 뿐, 소스나 의존성 집합이 무해하다는 것을 증명하지 않습니다. 공급망, 악성코드, 보안 정책은 별도로 적용합니다.

## OpenForge 자체 적용

OpenForge의 Rust CLI는 `Cargo.lock`을 커밋하고 CI·릴리스 빌드를 `--locked`로 실행하므로, `Cargo.toml`과 lockfile이 어긋나면 빌드가 실패합니다.

## 원문 및 권위 소스 (Canonical Source)

- [Reproducible Build Standard](https://github.com/dasomel/openforge/blob/main/docs/reproducible-build.md)

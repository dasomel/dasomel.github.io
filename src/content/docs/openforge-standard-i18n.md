---
title: 국제화(i18n) 표준
description: en-US/ko-KR 초기 로케일, 번역 키, 로케일 감지·저장 및 리소스 구조 표준.
project: OpenForge
path: openforge/standards/i18n
order: 1037
lastModified: 2026-12-11
---

# 국제화(i18n) 표준

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

사용자 인터페이스가 있는 애플리케이션은 처음부터 국제화를 고려해 설계합니다.

## 초기 로케일

`en-US`(English)와 `ko-KR`(한국어)를 기본으로 지원합니다.

## 규칙

- 첫 방문 시 브라우저 로케일을 감지하고, 수동 선택을 허용하며, 선택한 로케일을 저장합니다.
- 사용자 대상 문자열을 하드코딩하지 않고 번역 키를 사용합니다.
- 날짜, 시간, 숫자를 로케일에 맞게 표시합니다.
- 백엔드 API와 도메인 모델은 locale-neutral하게 유지합니다.
- topic, table, job, namespace 같은 실제 리소스 이름은 번역하지 않습니다.
- 새 사용자 대상 키마다 영어와 한국어 번역을 함께 추가하고, 가능하면 CI에서 누락된 번역 키를 검출합니다.

## 리소스 구조

```text
locales/
├── en-US/
└── ko-KR/
```

문서의 언어 정책(영문 기준, 한국어 1급 번역)은 [문서화 표준](/oss/openforge/standards/documentation)과 [ADR-0002](/oss/openforge/adr)를 따릅니다.

## 원문 및 권위 소스 (Canonical Source)

- [Internationalization Standard](https://github.com/dasomel/openforge/blob/main/docs/i18n.md)

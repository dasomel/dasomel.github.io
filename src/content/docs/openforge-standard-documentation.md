---
title: 문서화 표준
description: 영문 기준·한국어 1급 번역 파일 규칙, 신규 사용자 도입 경로, 문서 최신성과 도입 증거 기준.
project: OpenForge
path: openforge/standards/documentation
order: 1012
lastModified: 2026-12-11
---

# 문서화 표준

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

OpenForge는 **프로젝트가 소유한 사용자 대상 문서**를 영어와 한국어 파일로 분리해 표준화합니다. 파일이 존재한다고 문서가 완성된 것은 아니며, 문서는 새 사용자가 다음 도입 경로를 지나갈 수 있게 도와야 합니다.

```text
Discover -> Understand -> Install -> Verify -> Operate -> Troubleshoot -> Contribute
```

핵심 질문은 **메인테이너가 아닌 사람이 비공개 맥락 없이 검증된 첫 성공(first success)에 도달할 수 있는가**입니다.

## 파일 규칙

- 영문이 기준 파일명이고 한국어는 `-ko.md` 접미사를 씁니다(`README.md` / `README-ko.md`, `docs/architecture.md` / `docs/architecture-ko.md`). 이 결정은 [ADR-0002](/oss/openforge/adr)에 기록되어 있습니다.
- 두 언어를 의미상 동기화하고 언어 버전 간에는 상대 링크를 씁니다.
- 서드파티, vendored, 생성된 문서나 upstream 배포 계약의 일부인 파일명은 바꾸지 않아도 됩니다. `README_ko.md` 같은 기존 형식은 정상적인 문서 변경 때 링크와 함께 옮기며, 점수만을 위한 대량 rename은 하지 않습니다.

## 내용 규칙

- README는 목적, 범위, 현재 상태, 사전 요건, Quick Start, 첫 성공 검증, 아키텍처, 문서 안내, 지원/기여, 라이선스에 집중하고 자세한 운영 내용은 `docs/` 아래에 둡니다.
- **검증된 동작**과 계획·목표·미검증 주장을 분리합니다.
- 가장 짧은 지원 설치 경로를 분명히 하고, 설치 후 명시적인 검증 단계를 둡니다. 렌더링·빌드·Pod 기동 성공이 곧 제품 동작 성공은 아닙니다.
- 알려진 제약과 지원 환경은 Quick Start 가까이에 두고, 새 도입자가 가장 먼저 부딪힐 실패에 대한 troubleshooting을 제공합니다.
- 마케팅 문구보다 테스트, 릴리스 산출물, 호환성 매트릭스, 측정 기준선, 재현 가능한 예제 같은 증거 링크를 우선합니다.
- 시크릿, 비공개 endpoint, 자격증명을 문서에 넣지 않습니다.

## 문서 최신성 (Freshness)

동작이 바뀌면 설치/배포 흐름, 런타임·컴포넌트 버전, CLI/API/설정 계약, 보안/신원 동작, 릴리스 산출물, 아키텍처 경계, UI 흐름에 해당하는 문서를 다시 확인합니다. 같은 수치나 버전 주장을 여러 문서에 하드코딩하지 말고 하나의 권위 소스를 링크합니다. PR 단위 계약과 감사 규칙은 [문서 최신성 표준](/oss/openforge/standards/documentation-freshness)에서 다룹니다.

## 도입 증거 (Adoption Evidence)

외부 사용 근거는 `Candidate`(발견만 됨), `Reported`(외부 사용자가 사용을 명시), `Verified`(출처와 관계를 검토함), `Rejected`(검토 결과 유효하지 않음) 상태로 구분합니다. Candidate를 도입 사례로 표시하지 않으며, star·fork·다운로드·기여자 수는 발견 신호일 뿐 배포·도입 증거가 아닙니다.

## 포트폴리오 문서 리뷰

다중 프로젝트 포트폴리오는 **저장소 완결성**(README, 아키텍처, 기여, 보안, 릴리스/변경 문서, 현지화)과 **도입 사용성**(지원 경로 파악, 설치, 첫 성공 검증, 제약 이해, troubleshooting, 피드백)을 따로 봅니다. 파일 존재 점수가 높아도 도입 사용성은 약할 수 있으므로, 감사는 단일 합성 점수 대신 누락된 증거와 구체적인 다음 행동을 보고합니다.

## 원문 및 권위 소스 (Canonical Source)

- [Documentation Standard](https://github.com/dasomel/openforge/blob/main/docs/documentation.md)

---
title: 플러그인 공급망 인테이크 표준
description: 외부 AI 에이전트 플러그인·스킬·hook을 불변 신원, 무결성, 정적 검사, 격리·폐기 기준으로 받아들이는 인테이크 표준.
project: OpenForge
path: openforge/standards/plugin-supply-chain
order: 1026
lastModified: 2026-12-28
---

# 플러그인 공급망 인테이크 표준

> 기준 버전: OpenForge main 43620b3 (2026-12-27) · 2026-12-28 확인

외부에서 온 AI 에이전트 플러그인, 스킬, hook, 스크립트, 저장소는 명시적인 인테이크 정책을 통과할 때까지 **신뢰할 수 없는 입력**입니다([ADR-0004](/oss/openforge/adr)). 저장소 소유자, 조직명, star 수, 게시자 신원, 인기도는 신뢰의 충분한 근거가 아닙니다.

## 신뢰 모델의 네 가지 속성

| 속성 | 필요한 증거 |
|---|---|
| 소스 신원 | 저장소 URL + 불변 commit/tag 참조 |
| 콘텐츠 무결성 | 콘텐츠 digest/checksum 또는 동등한 불변 산출물 신원 |
| 의존성 무결성 | lockfile/manifest + 지원되는 경우 checksum |
| 실행 동작 | hook, 스크립트, install/build 명령의 정적 검사 |

신뢰할 수 있는 소스라고 해서 신뢰할 수 없는 실행 콘텐츠가 안전해지지는 않습니다.

## 핵심 규칙

- **인테이크 기록**: 승인된 플러그인마다 소스 revision, 콘텐츠 digest, 의존성, 설치기 버전, 평가 결과(정적 정책, 네트워크 정책, 승인자/시각), rollback용 known-good revision을 복구 가능하게 남깁니다.
- **해석 순서**: 사전 승인된 오프라인 신뢰 카탈로그 → 승인된 소스의 불변 commit/digest → 독립 검증된 서명/태그 릴리스 → 감사 가능한 예외로만 mutable branch/tag. `main` 같은 고정되지 않은 branch head나 임의 버전 범위는 명시적 예외 없이는 받지 않습니다.
- **정적 검사**: lifecycle 스크립트와 install hook, 실행 파일, 원격 콘텐츠를 가져와 실행하는 명령, 동적 명령 구성, 자격증명·kubeconfig·클라우드 메타데이터 접근, 설치 경계 밖 쓰기, 하드코딩된 외부 endpoint, 지속성 메커니즘, 난독화된 payload를 확인합니다.
- **네트워크 경계**: 기본적으로 자격증명 없이, 레지스트리 allowlist와 함께, 예상치 못한 외부 목적지에서 실패하도록 실행합니다.
- **격리와 폐기**: 불변 revision과 콘텐츠 digest 기준으로 denylist/quarantine을 유지합니다. 저장소 이름만 지우는 것은 충분하지 않습니다.
- **오프라인 카탈로그**: 요청한 플러그인이 카탈로그에 없거나 digest가 맞지 않으면 fail closed합니다(`templates/offline/trusted-plugin-catalog.yml`).
- **변경 관리**: 의존성, 실행 hook, 릴리스 동작, 보안 경계를 바꾸는 플러그인 업데이트는 Class C/D이며 이전/새 신원, 콘텐츠·hook diff, cooling 상태, rollback 신원을 리뷰합니다.

## 에이전트 스킬 배포와의 관계

카탈로그에 고정된 에이전트 스킬의 설치·업데이트·rollback·검증·오프라인 스냅샷 경로는 [에이전트 스킬 표준](/oss/openforge/standards/agent-skills)의 Skill Distribution(Phase 2 PoC)에서 다룹니다. 일반적인 의존성 거버넌스, cooling, provenance, rollback 규칙은 [공급망 보안 표준](/oss/openforge/standards/supply-chain)이 권위 소스입니다.

## 원문 및 권위 소스 (Canonical Source)

- [Plugin Supply-Chain Intake Standard](https://github.com/dasomel/openforge/blob/main/docs/plugin-supply-chain.md)

---
title: 참고 관행 감사 표준
description: 활성 dasomel OSS 저장소에서 관찰한 관행을 OpenForge 표준으로 승격하는 감사 기록.
project: OpenForge
path: openforge/standards/reference-practices
order: 1039
lastModified: 2026-12-11
---

# 참고 관행 감사 표준

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

이 문서는 활성 `dasomel` OSS 저장소에서 관찰한 관행을 기록하고, 재사용 가능한 패턴을 OpenForge 표준으로 바꾼 근거를 남깁니다. 검토 대상은 Narwhal, Narwhal Portal, nfs-quota-agent, kube-ready-box, KubeMetal, ldapium, Beluga 등입니다.

## 관찰한 관행과 OpenForge 처리 (발췌)

| 관행 | 참고 저장소 | OpenForge 처리 |
|---|---|---|
| 영/한 문서 쌍 | Narwhal, Narwhal Portal, nfs-quota-agent, KubeMetal, ldapium | 사용자 문서는 `<name>.md` + `<name>-ko.md` |
| 버전 권위 소스 | Narwhal `VERSIONS.md` | 하나의 권위 있는 버전/호환성 인벤토리 |
| ADR / 설계 기록 | Narwhal Portal, KubeMetal | 중요한 아키텍처 결정을 버전 관리되는 ADR로 |
| 장애 / lessons log | Narwhal, KubeMetal | 운영 실패를 재사용 가능한 지식으로 |
| AI 저장소 지침 | Narwhal, Narwhal Portal, KubeMetal, nfs-quota-agent | `AGENTS.md`, `CLAUDE.md` 등 버전 관리 |
| 릴리스 가이드 | ldapium, KubeMetal | 명시적이고 재현 가능한 릴리스 절차 |
| 환경 예시 / 버전 검사 | ldapium | `.env.example`, 여러 manifest 간 버전 일관성 자동 검사 |
| Make 기반 개발 UX | KubeMetal, ldapium, Narwhal | 작고 발견하기 쉬운 명령 표면 |
| 의존성 cooling | 포트폴리오 보안 리뷰 | 기본 14일 cooling, 긴급 예외, 단계적 도입 |
| 변경 영향 / 워크플로 계약 | Bun CI 사고와 교차 워크플로 리뷰 | Class C/D의 워크플로 전수 영향 분석 |

같은 방식으로 CI/CD 보안, 패키지 신원, 개발 환경 보안, AI 지원 엔지니어링 보안, 재현 가능한 빌드, 컨테이너/IaC 보안, 머신 신원, 취약점 수명주기, 공급망 사고 대응, 릴리스 보안, 메인테이너 거버넌스가 각각의 표준 문서로 승격되었습니다.

## 운영 규칙

- **변경 관리**: 의존성/런타임/툴체인 이전은 애플리케이션 인터페이스가 호환되더라도 빌드 계약을 바꿉니다. 빌드 명령이 Bun을 호출하도록 바뀌었지만 독립된 Pages 배포 워크플로에는 Bun이 없었던 실패가 참고 사례이며, 지속 규칙은 일회성 수정이 아니라 **워크플로 전수 영향 분석**입니다.
- **공급망**: 저장소별 정책은 호환되지 않는 freshness·pinning·provenance·rollback 규칙을 새로 만들지 않고 OpenForge 공급망 표준을 참조합니다.
- **거버넌스**: 2인 리뷰는 고영향 변경의 위험 감소 권고일 뿐 보편적 인력 요건이 아닙니다.

## 증거 루프

```text
Failure / Change → Issue / ADR / Incident record → Change impact analysis
→ Implementation → Regression test or CI check → Security / supply-chain evidence
→ Release note / Changelog → Reusable documentation
```

## 원문 및 권위 소스 (Canonical Source)

- [Reference Practices Audit](https://github.com/dasomel/openforge/blob/main/docs/reference-practices.md)

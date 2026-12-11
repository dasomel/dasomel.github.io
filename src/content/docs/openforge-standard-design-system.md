---
title: OSS 디자인 시스템 표준
description: 제품 정체성이 아니라 의미를 표준화하는 OpenForge 디자인 시스템 — 시맨틱 토큰, 공유 컴포넌트와 패턴, 프로젝트 아키타입, 접근성 릴리스 게이트.
project: OpenForge
path: openforge/standards/design-system
order: 1047
lastModified: 2026-12-11
---

# OSS 디자인 시스템 표준

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

OpenForge 디자인 시스템은 모든 제품을 똑같이 보이게 만들지 않으면서 일관된 엔지니어링 품질 기준을 공유하기 위한 UI/UX 계약입니다. [ADR-0007](https://github.com/dasomel/openforge/blob/main/docs/adr/0007-design-system-standardizes-semantics-not-identity.md)에 따라 **의미는 표준화하고 제품 정체성은 표준화하지 않습니다**. 원본은 [Figma 파일](https://www.figma.com/design/Y1JpRSOwctAKSwPjDNbe1g)이고, 프로젝트별 계약은 `DESIGN.md`(`templates/DESIGN.md`)에 둡니다.

## 핵심 원칙

1. **장식보다 명확성** — 상태, 결과, 다음 행동이 먼저
2. **작업 우선 밀도** — 전역 선호가 아니라 운영 맥락에 따른 밀도
3. **의미 일관성** — success, warning, serious, danger, info, focus, selected, disabled의 의미 유지
4. **기본 접근성** — 키보드, 포커스, 대비, 색 외 상태 단서, 사용 가능한 타깃은 릴리스 기준
5. **점진적 공개** — 고급 YAML, 로그, 원시 식별자, 파괴적 옵션은 필요할 때 노출
6. **OSS 네이티브 핸드오프** — 토큰은 코드에 대응하고, 이탈은 조용히 포크하지 않고 문서화

## 기반 토큰

- **시맨틱 색상**: `color/bg/*`, `color/text/*`, `color/border/default`, `color/action/*`, `color/focus/ring`, `color/status/success|warning|serious|danger|info`. Light/Dark 모드를 지원하며 웹에서는 `--of-*` CSS 사용자 정의 속성으로 매핑합니다.
- **간격**: 4, 8, 12, 16, 24, 32, 48, 64px (레이아웃은 8px 리듬)
- **반경**: 6, 10, 14, 20px와 full/pill
- **타이포그래피**: Display 40/48 Bold, H1 28/36, H2 22/30, Body 14/21, Small 12/18, Label 12/16. 식별자·경로·YAML·명령·DN은 monospace
- **데이터 시각화**: 범주형은 Blue → Green → Pink → Amber(보통 4개 이하), 크기는 blue ramp, 상태 색상은 차트 계열 색으로 재사용하지 않음

## 공유 컴포넌트와 패턴

- 컴포넌트: Button(Primary/Secondary/Danger), Status Badge(항상 텍스트/아이콘 + 색), Stat Tile(값 + 라벨 + 한도/잔여), Data Row(식별자 → 상태 → 정량 맥락 → 최근성/동작)
- 패턴: Resource Explorer, Topology & Dependency, Operator Dashboard, Guided Workflow, Desktop Control Surface

## 프로젝트 아키타입

| 프로젝트 | 아키타입 | 특징 |
|---|---|---|
| Narwhal | Platform Portal | 넉넉한 밀도, 전역 클러스터 컨텍스트, 토폴로지·헬스 |
| Beluga Manager | Data Control Plane | 관계 우선 UI, 추정된 상관관계는 명시 |
| ClusterDeck | Desktop Operator | 촘촘한 데스크톱 밀도, 키보드 우선, 분할 뷰 |
| KubeMetal | Desktop ML Infrastructure | 단계 안내, 하드웨어/런타임 가시성, 장기 작업 진행 표시 |
| ldapium | Admin Console | 폼/테이블 규칙, DN monospace, 명시적 파괴 확인 |
| NFS Quota Agent | Operations Dashboard | 메트릭 우선, 용량과 잔여량 동시 표시 |
| eGovFrame Launcher | Developer Tool | 마법사/체크리스트, 투명한 명령/로그, 복사 가능한 해결책 |

## 접근성 릴리스 게이트

- 일반 텍스트 대비 4.5:1 이상, 큰 텍스트 3:1 이상
- 논리적 포커스 순서의 완전한 키보드 조작, 보이는 포커스 표시
- 상태를 색만으로 표현하지 않음
- 폼은 지속 라벨과 실행 가능한 오류 메시지
- 파괴적 동작은 대상 리소스와 결과를 명시
- reduced-motion 선호 존중
- 촘촘한 테이블도 헤더 연결, 정렬 상태, 행 포커스, 잘린 값 복구, 기술 식별자 복사를 유지

## 채택 절차

1. 프로젝트 토큰을 OpenForge 시맨틱 역할에 매핑합니다.
2. 프로젝트 `DESIGN.md`에 아키타입을 선언합니다.
3. 공유 상태/상호작용 의미를 채택합니다.
4. 프로젝트별 accent, 밀도, 내비게이션, 데이터 시각화 규칙을 적용합니다.
5. 의도적 이탈은 근거와 접근성 영향과 함께 문서화합니다.
6. 리뷰에서 light/dark, 키보드/포커스, 상태 단서, loading/error/empty 상태, 타깃 밀도를 검증합니다.

## 원문 및 권위 소스 (Canonical Source)

- [OpenForge OSS Design System](https://github.com/dasomel/openforge/blob/main/docs/design-system.md)
- [OpenForge OSS Design System — Figma](https://www.figma.com/design/Y1JpRSOwctAKSwPjDNbe1g)

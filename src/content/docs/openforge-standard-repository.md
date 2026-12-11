---
title: 저장소 표준
description: OSS 저장소의 예측 가능한 레이아웃, 영/한 루트 문서 쌍, 버전 권위 소스와 유지보수성 기준.
project: OpenForge
path: openforge/standards/repository
order: 1011
lastModified: 2026-12-11
---

# 저장소 표준

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

OpenForge 기반 프로젝트는 예측 가능하고 유지보수하기 쉬운 저장소 레이아웃에서 시작합니다. 새 기여자는 암묵적 관례를 역추적하지 않고도 빌드, 테스트, 보안, 거버넌스 방법을 알 수 있어야 합니다.

## 권장 레이아웃

```text
project/
├── README.md / README-ko.md
├── LICENSE
├── NOTICE / THIRD-PARTY-LICENSES.md   # 필요한 경우
├── CONTRIBUTING.md / CONTRIBUTING-ko.md
├── SECURITY.md / SECURITY-ko.md
├── CODE_OF_CONDUCT.md / CODE_OF_CONDUCT-ko.md
├── CHANGELOG.md / CHANGELOG-ko.md
├── VERSIONS.md                        # 여러 버전/대상이 중요한 경우
├── .env.example                       # 환경 설정이 있는 경우
├── .editorconfig, .gitignore
├── .github/
├── docs/
├── src/ 또는 애플리케이션별 소스 트리
├── tests/                             # 해당되는 경우
└── Makefile                           # 공통 명령 표면이 유용한 경우
```

## 규칙

- 저장소 이름은 가능하면 소문자 kebab-case를 씁니다.
- 의도된 릴리스 자산이나 필요한 생성 소스가 아니면 생성 산출물을 소스 관리에서 제외합니다.
- 설정 예시는 안전하고 시크릿이 없어야 합니다.
- 버전·호환성 정보는 하나의 권위 소스를 두고, manifest·chart·이미지·배포 대상 간 drift가 중요하면 `VERSIONS.md`를 씁니다.
- 아키텍처와 수명주기 문서를 프로젝트와 함께 버전 관리합니다.
- 발견성과 재현성을 실질적으로 높일 때 작은 Makefile이나 동등한 command runner를 둡니다.
- 배포 모델이 요구하면 릴리스, 법적 고지, 서드파티 산출물을 추가합니다.
- AI 지원 개발을 쓰면 저장소 로컬 AI 지침을 둡니다.
- 인프라 프로젝트는 `docs/common/`, `docs/vagrant/`, `docs/cloud/`, `docs/airgap/`처럼 공통 문서와 대상별 운영 가이드를 분리할 수 있지만, 대상이 다르다는 이유로 공통 규칙을 복제하지 않습니다.

## 예외와 템플릿 원칙

서드파티, vendored, 생성, upstream 계약 파일은 원래 이름을 유지할 수 있습니다. 재사용 템플릿은 그대로 붙여 넣는 설정이 아니라 **조정 가능한 출발점**이며([ADR-0010](/oss/openforge/adr)), 저장소 설정 변경은 실행 동작 변경으로 보고 [변경 관리 표준](/oss/openforge/standards/change-management)의 영향 분석을 따릅니다.

## 원문 및 권위 소스 (Canonical Source)

- [Repository Standard](https://github.com/dasomel/openforge/blob/main/docs/repository.md)

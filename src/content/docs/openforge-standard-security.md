---
title: 보안 표준
description: 안전한 개발·운영을 위한 기본 보안 규칙, Kubernetes 런타임 보안 계층과 공급망 필수 통제.
project: OpenForge
path: openforge/standards/security
order: 1023
lastModified: 2026-12-28
---

# 보안 표준

> 기준 버전: OpenForge main 43620b3 (2026-12-27) · 2026-12-28 확인

보안은 릴리스 직전 활동이 아니라 **기본 프로젝트 요건**입니다.

## 기본 규칙

- 비밀번호, 토큰, API 키, 개인 키, production 시크릿을 커밋하지 않고, 민감 값은 시크릿 매니저나 GitHub Actions secrets를 사용합니다.
- 애플리케이션, Kubernetes 리소스, CI 자격증명에 최소 권한을 적용합니다.
- 외부 입력을 검증하고 안전하게 실패합니다.
- 의존성과 base image는 맹목적 최신 버전 채택이 아니라 공급망 정책을 통해 최신으로 유지합니다.
- 가능하면 CI에서 보안·의존성 스캔을 실행합니다.
- 보안 정책과 취약점 보고 절차를 게시하고, 보안에 영향을 주는 아키텍처 결정을 기록합니다.

## Kubernetes와 클러스터 런타임

Kubernetes를 빌드·운영·배포 대상으로 하는 프로젝트는 소유 경계와 환경에 맞는 프로필로 [Kubernetes Zero Trust 보안 베이스라인](/oss/openforge/standards/kubernetes-zero-trust)을 채택하는 것이 좋습니다. 베이스라인은 다음을 서로 보완하는 별도 통제 계층으로 봅니다.

- External/Public과 Internal/Private 노출 분리
- OS 네이티브 방화벽과 Kubernetes-aware 노드 방화벽
- 워크로드 NetworkPolicy
- Pod Security와 seccomp, 호스트 계열에 맞는 AppArmor 또는 SELinux
- 워크로드 신원, mTLS, 인가
- 통제된 egress

제품 하나나 방화벽 계층 하나를 도입했다고 Zero Trust를 주장하지 않으며, production 예외는 [보안 예외 표준](/oss/openforge/standards/security-exceptions)을 따릅니다.

## 공급망과 변경 영향

[공급망 보안 표준](/oss/openforge/standards/supply-chain)이 포트폴리오 기준이며, 불변 의존성/산출물 신원, lockfile과 무결성 검증, release-age cooling, 직접·전이 의존성 diff 리뷰, 빌드 시점 스크립트 신뢰 경계 리뷰, 고위험 job의 egress 제한, SBOM, 가능한 provenance, 이미지 취약점 스캔, 가능한 서명 릴리스, 격리와 last-known-good rollback, 해당 시 오프라인 검증을 요구합니다. **"최신 호환 버전"은 충분한 보안 결정이 아닙니다.**

의존성, 런타임, 패키지 매니저, 빌드 도구, CI action, 릴리스 도구 변경은 Class C 또는 D이며 워크플로 전수 영향 분석이 필요합니다.

## 사고 처리

보안 이슈는 해결이나 완화가 가능할 때까지 비공개로 보고하고, 민감한 운영 정보를 공개 Issue에 쓰지 않습니다. 보안 사고나 통합 실패가 반복 가능한 약점을 드러내면 결정론적 CI/회귀 검사를 추가하고 관련 표준을 갱신합니다.

## 원문 및 권위 소스 (Canonical Source)

- [Security Standard](https://github.com/dasomel/openforge/blob/main/docs/security.md)

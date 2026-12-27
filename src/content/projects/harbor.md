---
title: "Harbor Multi-Arch"
description: "Harbor 컨테이너 레지스트리를 fork하여 멀티아키텍처(AMD64/ARM64) 빌드를 지원하도록 수정"
github: "https://github.com/dasomel/harbor"
tags: ["Container Registry", "Multi-Arch", "ARM64", "Security"]
order: 3
type: "fork"
featured: false
problem: "fork 당시 Harbor 공식 이미지가 ARM 아키텍처를 지원하지 않아 ARM 기반 Kubernetes 클러스터에서 사용 불가"
solution: "멀티 아키텍처 빌드 파이프라인을 구성하여 ARM 호환 이미지 생성"
---

> **2026-11-21 종료 안내**: Harbor v2.16.0(2026-11-10)부터 공식 이미지가 arm64를 지원하므로 이 fork의 자동 동기화와 릴리스 빌드를 종료했습니다. 마지막 릴리스는 **v2.15.4**입니다. arm64가 필요하면 [공식 Harbor](https://github.com/goharbor/harbor/releases) v2.16 이상을 사용하세요. 종료 배경과 운영 기록은 [Harbor arm64 fork를 정리하며](/ko/posts/harbor-arm64-fork-retirement/) 글에 정리했습니다.

## 프로젝트 소개

[Harbor](https://goharbor.io/)는 CNCF Graduated 프로젝트로, 컨테이너 이미지를 저장하고 배포하는 오픈소스 레지스트리입니다.

이 프로젝트는 **Harbor 공식 저장소를 fork**하여 멀티아키텍처(AMD64/ARM64) 빌드와 소프트웨어 공급망 보안 기능을 추가한 버전입니다.

## Fork 배경

v2.16.0 이전의 공식 Harbor는 AMD64 아키텍처만 공식 지원해, ARM64 기반 환경(Apple Silicon, AWS Graviton 등)에서 사용하기 어려웠습니다. 이 fork의 목표는 다음과 같았습니다:

- ARM64 네이티브 지원으로 다양한 플랫폼에서 Harbor 실행 가능
- 최신 보안 표준(SBOM, SLSA, Cosign) 적용
- 공식 릴리스와 지속적인 동기화 유지 (2026-11-21 종료)

## 주요 수정 사항

### 멀티 아키텍처 빌드
- **AMD64/ARM64 동시 빌드**: Docker buildx를 활용한 멀티플랫폼 이미지 생성
- **통합 매니페스트**: 단일 이미지 태그로 여러 아키텍처 자동 선택
- **ARM64 최적화**: Apple Silicon, AWS Graviton, Raspberry Pi 지원

### 소프트웨어 공급망 보안
- **SBOM (Software Bill of Materials)**: Syft를 활용한 컨테이너 이미지 구성요소 목록 생성
- **SLSA 빌드 증명**: GitHub Actions를 통한 빌드 프로세스 무결성 증명
- **Cosign OIDC 키리스 서명**: GitHub OIDC를 활용한 키리스 이미지 서명

단, v2.15.4의 `harbor-core`·`harbor-jobservice`·`harbor-registryctl`·`registry-photon`·`trivy-adapter-photon` 이미지에는 SBOM·SLSA provenance attestation이 붙어 있지 않고 Cosign 서명만 있습니다.

### CI/CD 개선
- **GitHub Actions 워크플로우 최적화**: 릴리스 태그 기반 빌드 트리거
- **자동 업스트림 동기화**: fork 전용 파일의 머지 충돌 자동 해결 (종료 시 비활성화)
- **ghcr.io 이미지 레지스트리**: Docker Hub 대신 GitHub Container Registry 사용

## 빌드 파이프라인

```yaml
# GitHub Actions 워크플로우
- name: Build and Push
  steps:
    - Docker buildx (AMD64 + ARM64)
    - Syft SBOM 생성
    - Cosign 서명
    - SLSA Provenance 생성
```

## 사용 방법

이미지는 공식 Helm 차트와 호환되는 명명 규칙을 따릅니다.

```bash
# Harbor 이미지 Pull (아키텍처 자동 선택)
docker pull ghcr.io/dasomel/goharbor/harbor-core:v2.15.4
docker pull ghcr.io/dasomel/goharbor/harbor-portal:v2.15.4
docker pull ghcr.io/dasomel/goharbor/harbor-registryctl:v2.15.4
docker pull ghcr.io/dasomel/goharbor/harbor-jobservice:v2.15.4

# Trivy 어댑터
docker pull ghcr.io/dasomel/goharbor/trivy-adapter-photon:v2.15.4
```

### 이미지 서명 검증

Cosign으로 이미지 서명을 검증할 수 있습니다.

```bash
cosign verify ghcr.io/dasomel/goharbor/harbor-core:latest \
  --certificate-identity-regexp="https://github.com/dasomel/harbor" \
  --certificate-oidc-issuer="https://token.actions.githubusercontent.com"
```

## 업스트림 동기화

이 fork는 종료 전까지 Harbor 공식 저장소와 자동으로 동기화했고, fork 전용 수정 사항은 별도로 관리했습니다. 현재 `Sync Upstream`과 `Sync Release Tags` 워크플로는 비활성화되어 있어 업스트림 변경은 더 이상 반영되지 않습니다.

| 버전 | AMD64 | ARM64 | 업스트림 |
|------|-------|-------|----------|
| v2.15.x | ✅ | ✅ | goharbor/harbor v2.15 (v2.15.0~v2.15.4) |
| v2.16+ | — | — | 공식 Harbor가 amd64·arm64 제공 |

예외로 `harbor-exporter`는 v2.15.x 태그 릴리스에 arm64 빌드가 없습니다(해당 업스트림 소스의 Dockerfile이 `GOARCH=amd64`로 고정되어 있어 빌드에서 제외).

마지막 릴리스는 **v2.15.4**(2026-11-01)입니다. GHCR에서 확인되는 태그는 `v2.15.0`~`v2.15.4`이고, v2.15.2부터 내부 캐시가 Redis에서 Valkey(`valkey-photon`)로 바뀌었습니다. v2.15.5는 2.15 라인의 베이스 이미지(`goharbor/photon:5.0-legacy`)가 amd64 전용이 되어 arm64로 빌드하지 않았습니다.

## 주요 변경 이력

자세한 변경 이력은 [FORK_CHANGES.ko.md](https://github.com/dasomel/harbor/blob/main/FORK_CHANGES.ko.md)를 참조하세요.

## 기여 및 이슈

- 버그 리포트나 기능 제안은 [Issues](https://github.com/dasomel/harbor/issues)에 등록해 주세요
- ARM64 관련 이슈는 이 fork에서, 일반적인 Harbor 이슈는 [공식 저장소](https://github.com/goharbor/harbor)에 등록해 주세요

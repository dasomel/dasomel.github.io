---
title: 컨테이너, K8s 및 IaC 보안 표준
description: 컨테이너 이미지·Helm·Kubernetes·IaC 입력을 공급망의 일부로 다루는 고정, 검증, 권한 검토 기준.
project: OpenForge
path: openforge/standards/container-iac-security
order: 1029
lastModified: 2026-12-11
---

# 컨테이너, K8s 및 IaC 보안 표준

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

클라우드 네이티브 OSS는 컨테이너, Helm, Kubernetes, IaC 입력을 **소프트웨어 공급망의 일부**로 다룹니다. 클러스터 런타임의 계층별 네트워크·호스트·워크로드 보안은 별도의 [Kubernetes Zero Trust 보안 베이스라인](/oss/openforge/standards/kubernetes-zero-trust)에서 정의합니다.

## 컨테이너 / OCI

- 릴리스에 중요한 base image는 digest로 고정하고, 내려받는 도구와 패키지는 지원되면 checksum/서명을 검증합니다.
- 호환되는 경우 최소 이미지와 non-root 실행을 우선합니다.
- 릴리스 이미지에 SBOM/provenance를 생성하고, 빌드·미러·승격 후 이미지 digest를 확인합니다.
- 릴리스 경로에서 mutable `latest` 태그를 쓰지 않습니다.
- 손상된 base image나 패키지가 확인되면 알려진 정상 입력 스냅샷에서 다시 빌드합니다.

## Helm / Kubernetes

- chart와 의존성 버전/digest를 고정하고, Helm values, initContainer, hook, 시작 명령을 실행 가능한 설정으로 취급합니다.
- hostPath, hostPID, hostNetwork, privileged, capability, ServiceAccount 권한 같은 특권 설정을 검토합니다.
- 통제된 배포에서는 이미지를 불변 digest로 지정하고, 불필요한 cluster-wide 권한 없이 RBAC 최소 권한을 정의합니다.
- 민감 값을 chart나 GitOps 산출물에 넣지 않고, 가능한 경우 admission 또는 배포 시점에 승격된 이미지/chart 신원을 확인합니다.

## IaC

Terraform/OpenTofu/Packer/Ansible 등은 provider·plugin lock과 checksum을 커밋하고, module/provider/plugin 버전을 고정하며, 외부 다운로드를 검증하고, 검증되지 않은 원격 스크립트를 기본 금지하고, plan 결과의 보안 영향을 검토하며, state와 자격증명을 보호하고, last-known-good 인프라 구성을 보존합니다.

## 원격 실행 금지

`curl <url> | sh`, `wget <url> | bash` 같은 검증되지 않은 원격 실행 패턴은 피합니다. 예외에는 불변 소스 신원, 무결성 검증, 사유, 리뷰가 필요합니다.

## 템플릿

`templates/container/Dockerfile`은 전용 UID(기본 `10001`)의 non-root 사용자로 실행하는 베이스라인이며 production 사용 전 base image를 digest로 고정하라고 명시합니다. `templates/kubernetes/base/`(Deployment, Service, Ingress, NetworkPolicy, PDB, Kustomize)와 `templates/kubernetes/security/`가 Kubernetes 출발점을 제공합니다.

## 원문 및 권위 소스 (Canonical Source)

- [Container, Kubernetes and IaC Security](https://github.com/dasomel/openforge/blob/main/docs/container-iac-security.md)

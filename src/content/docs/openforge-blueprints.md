---
title: 아키텍처 블루프린트
description: OpenForge 템플릿을 서비스 배포 경로, Kubernetes 보안 베이스라인, 오프라인 번들, OSS 문서 포털로 조합하는 방법.
project: OpenForge
path: openforge/blueprints
order: 1005
lastModified: 2026-12-28
---

# 아키텍처 블루프린트 (Blueprints)

> 기준 버전: OpenForge main 43620b3 (2026-12-27) · 2026-12-28 확인

OpenForge 저장소에는 하나의 정해진 "서비스 아키텍처"가 있는 것이 아니라, 조합해서 쓰는 템플릿과 표준이 있습니다. 이 페이지는 그 조합 방식을 정리합니다. 각 단계의 실제 파일은 [템플릿 카탈로그](/oss/openforge/templates)를 참고하세요.

## 1. 서비스 배포 경로

```text
Repository / README pair / AGENTS.md
      ↓
CI (templates/workflows/ci.yml)
      ↓
Supply chain + SBOM (supply-chain.yml, sbom.yml, policy/dependency-policy.yml)
      ↓
Container image (container/Dockerfile, non-root, digest pin)
      ↓
Release security (release-security.yml)
      ↓
Kubernetes workload (kubernetes/base: Deployment, Service, Ingress, NetworkPolicy, PDB)
      ↓
GitOps (gitops/argocd-application.yaml)
      ↓
Identity (identity/oidc-sso.md) + Observability (observability/otel-baseline.yml)
      ↓
Backup / restore validation (backup/restore-runbook.md)
```

각 단계의 기준은 [CI/CD](/oss/openforge/standards/ci-cd), [공급망 보안](/oss/openforge/standards/supply-chain), [컨테이너·K8s·IaC 보안](/oss/openforge/standards/container-iac-security), [릴리스 보안](/oss/openforge/standards/release-security) 표준에 있습니다.

## 2. Kubernetes 보안 베이스라인

`templates/kubernetes/security/`는 [Kubernetes Zero Trust 보안 베이스라인](/oss/openforge/standards/kubernetes-zero-trust)의 재사용 부분입니다. 권장 채택 순서는 다음과 같습니다.

1. `security-profile.example.yml`을 프로젝트 설계/채택 기록에 복사하고 프로필을 고릅니다.
2. 대표 Linux 노드에서 `check-host-security.sh`(읽기 전용)를 실행합니다. 아직 방화벽이나 LSM 상태를 바꾸지 않습니다.
3. 워크로드 런타임 통제를 적용하고 애플리케이션 호환성을 확인합니다.
4. 필요한 allow 규칙을 먼저 준비한 뒤 default-deny 정책을 적용합니다.
5. External/Internal Gateway와 주소 풀을 구성합니다.
6. Cilium Host Firewall을 쓰면 audit 모드로 시작해 필요한 트래픽을 검증한 뒤 enforce합니다.
7. Istio Ambient를 쓰면 mesh 등록/mTLS를 검증한 뒤 `STRICT`를 적용합니다.
8. egress를 제한하고 필요한 외부 의존성을 기록합니다.
9. 결정론적 allow/deny 회귀 검사와 롤백 증거를 추가합니다.

클러스터 자체는 `kubernetes/bootstrap/README.md` 체크리스트(버전·CNI·스토리지·Ingress/Gateway·인증서·시간 동기화 사전 점검과 기본 애드온)를 따릅니다. 특정 배포판(kubeadm, Kubespray, RKE2, Talos, k3s 등)에 묶이지 않습니다.

## 3. 오프라인 / 에어갭 번들

`templates/offline/bundle-manifest.yml`은 이미지, 차트, SBOM, provenance, 체크섬을 digest와 함께 나열하고 소스·빌드 리비전을 기록합니다. 번들은 공개 인터넷에 접속하지 않고 독립적으로 검증 가능해야 하며, 누락되거나 검증되지 않은 입력은 fail-closed로 처리하는 것이 권장(SHOULD)됩니다([공급망 보안 표준](/oss/openforge/standards/supply-chain)). 에어갭 환경의 플러그인은 `trusted-plugin-catalog.yml`과 [플러그인 공급망 인테이크](/oss/openforge/standards/plugin-supply-chain)를 따릅니다.

## 4. OSS 문서 포털

`templates/documentation/blueprint.md`는 소스 저장소와 공개 문서 포털을 두 계층으로 나눕니다. 표준, 설정, 스크립트, 정확한 구현 예시는 저장소에 두고, 포털은 이를 설명하고 링크합니다. URL 모델은 `/oss/{project}/` 아래 concepts, getting-started, reference, operations, troubleshooting, adr 섹션과 `/oss/en/` 영어 경로입니다. 이 포털 자체가 그 blueprint를 따릅니다.

## 원문 및 권위 소스 (Canonical Source)

- [Templates README](https://github.com/dasomel/openforge/blob/main/templates/README.md)
- [Kubernetes security templates](https://github.com/dasomel/openforge/blob/main/templates/kubernetes/security/README.md)
- [Documentation Site Blueprint](https://github.com/dasomel/openforge/blob/main/templates/documentation/blueprint.md)

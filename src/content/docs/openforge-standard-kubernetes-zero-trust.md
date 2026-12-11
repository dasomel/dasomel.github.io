---
title: Kubernetes Zero Trust 보안 베이스라인
description: 노출 분리, 호스트·노드 방화벽, 워크로드 네트워크 분할, 런타임 최소 권한과 LSM, 서비스 신원, 통제된 egress로 구성된 계층형 Kubernetes 보안 기준과 프로필.
project: OpenForge
path: openforge/standards/kubernetes-zero-trust
order: 1048
lastModified: 2026-12-11
---

# Kubernetes Zero Trust 보안 베이스라인

> 기준 버전: OpenForge main 5bfb7e5 (2026-12-08) · 2026-12-11 확인

Kubernetes 클러스터를 빌드·운영·배포 대상으로 하는 OSS를 위한 교차 프로젝트 보안 기준입니다. **Zero Trust는 단일 제품이 아니라 계층형 보안 결과**입니다([ADR-0014](https://github.com/dasomel/openforge/blob/main/docs/adr/0014-standardize-kubernetes-zero-trust-security-baseline.md)). 프로젝트는 소유 경계와 배포 모델에 맞는 통제를 적용합니다. 클러스터 설치 도구는 호스트부터 egress까지 다루고, 애플리케이션 전용 프로젝트는 워크로드 통제만 적용할 수 있습니다.

## 원칙

- 공개/외부와 비공개/내부 노출 분리
- 기본 거부, 필요한 통신만 명시적으로 허용
- 네트워크 위치만으로 신뢰하지 않고 인증된 워크로드 신원 우선
- Linux 호스트 보호를 Kubernetes 워크로드 네트워킹과 별도로 다룸
- seccomp와 지원되는 LSM으로 런타임 최소 권한
- 중단을 유발할 수 있는 네트워크 통제는 audit/preflight를 거치고 롤백 경로 유지
- 의도적 예외는 [보안 예외 표준](/oss/openforge/standards/security-exceptions)에 따라 문서화하고 시한을 둠

## 보안 프로필

| 통제 | development | standard | production | zero-trust |
|---|---|---|---|---|
| 내부/외부 노출 분리 | 선택 | 권장 | 둘 다 있으면 필수 | 둘 다 있으면 필수 |
| Pod Security / 최소 권한 | baseline | restricted 목표 | restricted | restricted |
| seccomp `RuntimeDefault` | 권장 | 필수 | 필수 | 필수 |
| AppArmor 또는 SELinux | 탐지 | 지원 시 활성 | 지원 시 enforcing | enforcing, 예외 없는 unconfined 금지 |
| 기본 거부 ingress | 선택 | 워크로드별 | 필수 | 필수 |
| 기본 거부 egress | 선택 | 워크로드별 | 필수 | 필수 |
| 호스트 OS 방화벽 | 선택 | baseline | 관리 호스트면 필수 | 관리 호스트면 필수 |
| Kubernetes-aware 호스트 방화벽 | 선택 | 지원 시 audit | audit 후 enforce | audit 후 enforce |
| 워크로드 mTLS | 선택 | 권장 | mesh 채택 시 필수 | 필수 |
| 신원 기반 인가 | 선택 | 권장 | 민감 경로 필수 | 필수 |
| 통제된 egress | 선택 | 권장 | 필수 | 필수 |

## 8개 통제 계층

1. **노출**: 외부와 내부 서비스는 별도 Gateway(또는 LB 진입점)와 별도 VIP/IP 풀을 씁니다. `internal`이라는 IP 풀 이름만으로는 보안 경계가 아닙니다. GitOps, 레지스트리, 관측성, 시크릿, 관리 화면은 기본 비공개입니다. Gateway API를 이식 가능한 계약으로 우선합니다.
2. **호스트 OS 방화벽**: OS에 맞는 방화벽(`nftables`, `firewalld`, `ufw` 등)으로 필요한 트래픽만 허용하고, CNI/런타임 규칙을 보존하며, 실제 토폴로지와 CNI 모드에서 정책을 생성합니다. 활성 클러스터에서 규칙을 무작정 켜거나 비우지 않습니다.
3. **Kubernetes-aware 노드 방화벽**: Cilium이 CNI면 Cilium Host Firewall을 audit 모드로 시작해 필요한 트래픽을 검증한 뒤 enforce하고, 비상 접근 경로를 유지합니다.
4. **워크로드 네트워크 분할**: 네임스페이스/워크로드 기본 거부 ingress·egress와 명시적 allow 규칙. production에서 제한 없는 `namespaceSelector` 같은 넓은 셀렉터를 피하고, allow/deny 경로를 회귀 검사합니다.
5. **워크로드 런타임 보안**: Pod Security `restricted` 목표, `runAsNonRoot`, `allowPrivilegeEscalation: false`, seccomp `RuntimeDefault`, 모든 capability drop 후 리뷰된 것만 추가, privileged·host 네임스페이스·hostPath 회피.
6. **LSM**: Ubuntu/Debian 계열은 AppArmor, RHEL/Rocky/Alma/Fedora 계열은 SELinux `Enforcing`. 배포를 통과시키려고 LSM을 끄지 않으며, `Unconfined`·`Permissive`·`Disabled`는 production 예외입니다. LSM과 seccomp는 서로를 대체하지 않습니다.
7. **서비스 신원과 east-west**: mesh는 구현 선택지일 뿐입니다. Istio Ambient를 쓰면 워크로드 신원과 mTLS, 평문 거부를 위한 `PeerAuthentication STRICT`, 신원 기반 `AuthorizationPolicy`를 사용합니다.
8. **통제된 egress**: 기본 거부 후 DNS와 필요한 목적지만 허용하고, 동적 주소의 외부 API는 FQDN 기반 정책, 고정 출발 IP가 필요하면 egress gateway를 씁니다.

## 적용 순서

1. 현재 노출, 호스트 방화벽/LSM, CNI, mesh, 워크로드, 필요한 흐름을 인벤토리
2. 워크로드 최소 권한, seccomp, OS 네이티브 LSM 적용
3. 외부/내부 진입점 분리
4. 명시적 의존성 규칙과 함께 기본 거부 네트워크 정책 도입
5. 노드 호스트 방화벽 audit → 검증 → enforce
6. 지원 시 mTLS와 신원 인가, 프로필이 요구하면 평문 거부
7. egress 제한과 의도적 FQDN/고정 출발지 예외
8. 결정론적 회귀 검사와 채택 증거 게시

## 필수 증거와 템플릿

production 채택은 선택한 프로필, 공개/비공개 Gateway 인벤토리, 호스트 방화벽 상태와 롤백 절차, 호스트 방화벽 audit/enforce 상태, 기본 거부 적용률과 예외, seccomp·Pod Security 상태, 노드 계열별 LSM 상태, mTLS·인가 증거, egress allow-list, allow/deny 회귀 결과, 소유자와 만료일이 있는 예외를 기록합니다. 재사용 시작점은 `templates/kubernetes/security/`(프로필 예시, Pod Security·기본 거부 베이스라인, 선택적 Istio Ambient STRICT, 읽기 전용 호스트 점검 스크립트)이며 적용 흐름은 [아키텍처 블루프린트](/oss/openforge/blueprints)에 정리되어 있습니다.

## 원문 및 권위 소스 (Canonical Source)

- [Kubernetes Zero Trust Security Baseline](https://github.com/dasomel/openforge/blob/main/docs/kubernetes-zero-trust-security-baseline.md)
- [Kubernetes security templates](https://github.com/dasomel/openforge/tree/main/templates/kubernetes/security)

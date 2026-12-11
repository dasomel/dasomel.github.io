---
title: 보안 및 인증 체계
description: Keycloak OIDC SSO, Istio Ambient mTLS(STRICT와 예외), OpenBao, Kyverno·Falco 정책과 런타임 보안.
project: Narwhal
path: narwhal/security
order: 1104
lastModified: 2026-12-11
---

# 보안 및 인증 체계

> 기준 버전: narwhal v1.5.0 (2026-11-14 릴리스) · 2026-12-11 확인

Narwhal은 게이트웨이 인증, 서비스 메시 mTLS, 정책 엔진, 런타임 탐지를 계층별로 조합합니다. 각 계층이 무엇을 보장하고 무엇을 보장하지 않는지를 분리해서 보는 것이 중요합니다.

## 핵심 보안 구성 요소

1. **IAM & SSO (Keycloak 26.5.7, `iam` 네임스페이스, realm `narwhal`)**:
   - ArgoCD, Grafana, Gitea, Harbor, Headlamp, OpenBao, Velero UI, Narwhal Portal과 Kubernetes API 서버가 Keycloak OIDC로 인증합니다. K8s 1.35+는 OIDC issuer URL에 HTTPS를 요구합니다.
   - APISIX `openid-connect` 플러그인은 **신원만 증명**하고 그룹 제한을 두지 않습니다. 권한은 그룹(`cluster-admin`, `developer`, `viewer`, `guest`)에 매핑된 앱 역할과 Kubernetes RBAC이 적용합니다. Keycloak 관리 콘솔, Velero UI, 게이트웨이 관리 UI는 `cluster-admin` 그룹으로 제한됩니다.
   - 비밀번호 grant(ROPC)는 모든 클라이언트에서 꺼져 있고, v1.5.0부터 사용자 로그인 이벤트를 30일 보존합니다.
2. **Sidecar-less mTLS (Istio 1.30.1 Ambient)**:
   - 사이드카 없이 노드별 `ztunnel`이 HBONE mTLS를 처리합니다. 메시 전체 기본값은 `PeerAuthentication` **STRICT**입니다.
   - mTLS를 말하지 못하는 호출자 때문에 `platform-system`, `database`, `monitoring` 네임스페이스와 Harbor 워크로드는 PERMISSIVE 예외를 둡니다. APISIX, Keycloak, Portal, Headlamp, `dev` 네임스페이스 등은 `istio.io/dataplane-mode: none`으로 메시에서 제외됩니다.
   - 워크로드 인증서 수명은 168시간입니다. 호스트 슬립 중 만료를 막기 위한 선택이며, 탈취된 키의 유효 기간이 길어지는 대가가 있습니다.
3. **시크릿 관리 (OpenBao 2.5.4)**:
   - TLS 리스너 뒤의 raft 스토리지로 동작하며 Keycloak OIDC로 로그인합니다. 플랫폼 비밀번호는 프로비저닝 스크립트가 생성해 Kubernetes Secret으로 보관합니다.
   - 암호화된 raft 스냅샷을 매일 04:30 UTC에 Velero `daily-openbao`가 수집합니다. 복호화 키는 운영자가 오프라인으로 보관해야 하며, 스냅샷 복원은 아직 리허설로 검증되지 않았습니다.
4. **정책 엔진 (Kyverno 1.18.1)**: `kyverno-policies.yaml`의 ClusterPolicy 10개 중 5개가 Enforce입니다.
   - **Enforce**: 특권 컨테이너 금지, 호스트 네임스페이스 금지, 호스트 포트 금지, `latest` 태그 금지, 튜닝 Job의 호스트 네임스페이스 사용 제한
   - **Audit**: 필수 라벨, 허용 레지스트리, 기본 seccomp 주입, 이미지 서명·SBOM 검증, 튜닝 Job의 컨트롤 플레인 노드 접근
5. **런타임·공급망 보안**: Falco 0.45.1이 모든 노드에서 `modern_ebpf`로 syscall을 감시하고, Falcosidekick이 이벤트를 Loki와 Alertmanager로 보냅니다. Trivy Operator가 취약점 리포트를 만들고, Trivy DB 미러는 6시간마다 Harbor로 갱신됩니다. Portal 이미지는 Cosign 서명되어 있습니다.

## v1.5.0의 알려진 한계

- **테넌트 조회 범위(#659)**: 팀 매핑이 없는 개발자는 developer 역할의 기본 namespace 범위를 쓰며 기본값이 넓습니다. 테넌트를 격리하려면 `roleDefaults`를 좁히고 팀 매핑을 설정해야 합니다.
- **OpenBao 백업**: CronJob이나 `daily-openbao` 성공만으로 최신 스냅샷과 복원 가능성이 입증되지 않으므로, 재구축 후 런북에 따라 각각 확인해야 합니다.

---
title: 보안 및 인증 체계
description: Keycloak OIDC SSO, Istio Ambient mTLS(STRICT와 예외), OpenBao, Kyverno·Falco, API 서버 하드닝, RBAC 매핑·테넌트 온보딩과 KISA 점검.
project: Narwhal
path: narwhal/security
order: 1104
lastModified: 2026-12-28
---

# 보안 및 인증 체계

> 기준 버전: narwhal v1.6.0 (2026-12-21 릴리스) · 2026-12-28 확인

Narwhal은 게이트웨이 인증, 서비스 메시 mTLS, 정책 엔진, 런타임 탐지를 계층별로 조합합니다. 각 계층이 무엇을 보장하고 무엇을 보장하지 않는지를 분리해서 보는 것이 중요합니다.

## 핵심 보안 구성 요소

1. **IAM & SSO (Keycloak 26.8.3, `iam` 네임스페이스, realm `narwhal`)**:
   - ArgoCD, Grafana, Gitea, Harbor, Headlamp, OpenBao, Velero UI, Narwhal Portal과 Kubernetes API 서버가 Keycloak OIDC로 인증합니다. K8s 1.35+는 OIDC issuer URL에 HTTPS를 요구합니다.
   - APISIX `openid-connect` 플러그인은 **신원만 증명**하고 그룹 제한을 두지 않습니다. 권한은 그룹(`cluster-admin`, `developer`, `viewer`, `guest`)에 매핑된 앱 역할과 Kubernetes RBAC이 적용합니다. Keycloak 관리 콘솔, Velero UI, 게이트웨이 관리 UI는 `cluster-admin` 그룹으로 제한됩니다.
   - 비밀번호 grant(ROPC)는 모든 클라이언트에서 꺼져 있고, v1.5.0부터 사용자 로그인 이벤트를 30일 보존합니다.
2. **Sidecar-less mTLS (Istio 1.32.1 Ambient)**:
   - 사이드카 없이 노드별 `ztunnel`이 HBONE mTLS를 처리합니다. 메시 전체 기본값은 `PeerAuthentication` **STRICT**입니다.
   - mTLS를 말하지 못하는 호출자 때문에 `platform-system`, `database`, `monitoring` 네임스페이스, Harbor 워크로드, Velero 메트릭 포트(8085)는 PERMISSIVE 예외를 둡니다. APISIX, Keycloak, Portal, Headlamp, `dev` 네임스페이스 등은 `istio.io/dataplane-mode: none`으로 메시에서 제외됩니다.
   - 워크로드 인증서 수명은 168시간입니다. 호스트 슬립 중 만료를 막기 위한 선택이며, 탈취된 키의 유효 기간이 길어지는 대가가 있습니다.
3. **시크릿 관리 (OpenBao 2.7.3)**:
   - TLS 리스너 뒤의 raft 스토리지로 동작하며 Keycloak OIDC로 로그인합니다. 플랫폼 비밀번호는 프로비저닝 스크립트가 생성해 Kubernetes Secret으로 보관합니다.
   - CronJob이 매일 04:30 UTC에 암호화된 raft 스냅샷을 만들고, 05:00 UTC의 Velero `daily-openbao`가 이를 수집합니다. 복호화 키는 운영자가 오프라인으로 보관해야 하며, 스냅샷 복원은 아직 리허설로 검증되지 않았습니다.
4. **정책 엔진 (Kyverno 1.20.0)**: 1.20은 `kyverno.io` ClusterPolicy를 실행하지 않으므로 `kyverno-policies.yaml`은 `policies.kyverno.io/v1` CEL 정책(`ValidatingPolicy`·`MutatingPolicy`·`ImageValidatingPolicy`)으로 옮겼습니다. 정책 10종 중 5종이 Enforce(`Deny`)이며, ephemeral container를 검사하는 정책은 `-ephemeral` 동반 정책을 둡니다.
   - **Enforce**: 특권 컨테이너 금지, 호스트 네임스페이스 금지, 호스트 포트 금지, `latest` 태그 금지, 튜닝 Job의 호스트 네임스페이스 사용 제한
   - **Audit**: 필수 라벨, 허용 레지스트리, 기본 seccomp 주입, 이미지 서명·SBOM 검증, 튜닝 Job의 컨트롤 플레인 노드 접근
5. **런타임·공급망 보안**: Falco 0.45.2가 모든 노드에서 `modern_ebpf`로 syscall을 감시하고, Falcosidekick이 이벤트를 Loki와 Alertmanager로 보냅니다. Trivy Operator가 취약점 리포트를 만들고, Trivy DB 미러는 6시간마다 Harbor로 갱신됩니다. Portal 이미지는 Cosign 서명되어 있습니다.

## Kubernetes API 서버 하드닝

`02-init-cluster.sh`가 `kubeadm init` 전에 다음을 설정하고, 합류하는 control plane도 같은 파일을 받습니다.

- **Secret 저장 암호화(CIS 1.2.30)**: `EncryptionConfiguration`이 `secrets`를 `aescbc`(키 `key1`)로 암호화하고 `identity`는 그 뒤의 대체 provider로 둡니다. 키는 처음 한 번만 만들어 `/etc/kubernetes/enc/`에 600 권한으로 보관하며, 재프로비저닝해도 다시 만들지 않습니다. 회전은 `rotate-etcd-encryption-key.sh`, 상태 점검은 `etcd-encryption-check.sh`로 합니다([운영 도구 레퍼런스](/oss/narwhal/reference)).
- **API 감사 로그(CIS 1.2.19~22)**: Secret·ConfigMap·ServiceAccount와 RBAC 리소스는 읽기 요청까지 `Metadata` 수준으로 남기고, 헬스·메트릭 엔드포인트와 그 밖의 리소스에 대한 `get`/`list`/`watch`는 남기지 않습니다. 로그는 `/var/log/kubernetes/audit/audit.log`에 30일, 백업 10개까지 보관합니다.
- **기타 플래그**: `profiling=false`, `authorization-mode=Node,RBAC`, `NodeRestriction` admission.
- **admission 속도 제한(CIS 1.2.10)**: `EventRateLimit`을 켜며 한도를 넘는 Event 쓰기는 HTTP 429를 받습니다.
- **컨트롤 플레인·kubelet**: static Pod에 `drop: [ALL]`, seccomp `RuntimeDefault`, 읽기 전용 루트 파일시스템을 적용하고(etcd 패치는 기존 클러스터에서 선택 적용), kubelet은 `protectKernelDefaults: true`와 CA 서명 서빙 인증서를 씁니다.
- **API 서버 OIDC**: `--oidc-issuer-url`, `--oidc-client-id=kubernetes`, `--oidc-ca-file`, `--oidc-username-claim=preferred_username`, `--oidc-groups-claim=groups`, `--oidc-username-prefix=oidc:`, `--oidc-groups-prefix=oidc:` 7개를 모든 control plane에 적용합니다. 그래서 Keycloak 그룹은 Kubernetes에서 `oidc:<그룹>`으로 보입니다.

## Kubernetes RBAC 매핑

`gitops/resources/rbac-policies.yaml`과 `11-4-keycloak-apiserver.sh`가 Keycloak 그룹을 다음 역할에 묶습니다.

| Keycloak 그룹 | Kubernetes 권한 |
|---|---|
| `cluster-admin` | ClusterRole `platform-admin`. 내장 `cluster-admin`이 아니며 노드 cordon·drain·삭제, ClusterRole·ClusterRoleBinding 변경, 클러스터 수준 스토리지 삭제를 뺀 플랫폼 관리 권한 |
| `developer` | 클러스터 전역은 읽기 전용 ClusterRole `developer`. `dev` 네임스페이스에서 명시적 Role `developer-dev-access`(`impersonate` 없음)와 `developer-workload-admin`(exec·port-forward 등 변경 권한), `devtools`·`monitoring`에서 `view` |
| `viewer` | 전 네임스페이스 읽기 전용 ClusterRole `platform-viewer` (exec·port-forward 제외) |
| `guest` | Kubernetes 바인딩 없음 (웹 UI 전용) |

`developer-workload-admin`은 ClusterRoleBinding으로 묶지 않고 승인된 네임스페이스마다 RoleBinding으로만 부여하는 것이 설계 의도입니다.

### 테넌트 네임스페이스 온보딩

Portal은 네임스페이스를 직접 만들 수 없습니다(ServiceAccount 권한이 `namespaces` get/list/watch뿐). 개발자가 Portal에서 네임스페이스를 요청하면 Portal이 `resources/tenants/<team>/<namespace>.yaml`에 대한 Gitea PR을 열고, 사람이 승인해 병합하면 Argo CD `tenants` Application(sync-wave 3, `recurse`, `prune`)이 적용합니다. 각 파일에는 다음이 들어갑니다.

- `narwhal.io/team: <team>` 라벨을 단 `Namespace` (소유권의 원천)
- `oidc:<team>`에 `developer-workload-admin`을 주는 `RoleBinding`
- `ResourceQuota`

`prune`이 켜져 있어 파일을 지우면 네임스페이스와 그 안의 모든 리소스가 삭제되며, 이것이 오프보딩 경로입니다.

## v1.6.0에 추가된 하드닝

- **네트워크·자원**: 플랫폼 네임스페이스에 ingress default-deny NetworkPolicy와 ResourceQuota·LimitRange를 둡니다.
- **내부 TLS**: `apisix-etcd`는 mTLS 전용이고, containerd는 Harbor를 Narwhal CA로 검증합니다(`skip_verify` 제거).
- **비밀 노출 차단**: 설치 스크립트가 Secret 값과 Keycloak 비밀번호를 kubectl·kcadm 명령 인자로 넘기지 않습니다.
- **테넌트 파일 게이트(CI)**: `resources/tenants/`의 파일이 `Namespace`·`RoleBinding`·`ResourceQuota` 외의 리소스를 만들면 정적 검사가 거부합니다.
- **워크로드**: 다수 컴포넌트에 non-root UID, 읽기 전용 루트 파일시스템, `drop: [ALL]`을 적용했고, 적용할 수 없는 항목은 정확한 이유와 함께 수용 목록에 둡니다. 저장소 검토 결과는 `docs/common/security-review-2026-12-18.md`에 있습니다.

## 게이트웨이 접근 제한

APISIX `openid-connect`는 신원만 확인하므로 기본적으로 realm `narwhal`의 모든 사용자가 앱에 도달합니다. Hubble UI, Prometheus, Alertmanager, nfs-quota-agent UI 라우트는 여기에 `cluster-admin` 그룹 검사를 더해 그 외 사용자에게 403을 돌려주며, Velero UI도 `cluster-admin` 그룹을 따릅니다. Gitea는 로그인만 게이트웨이에서 처리하고 그룹 매핑은 Gitea가 직접 합니다.

## 컴플라이언스 점검 (KISA)

`kisa-compliance` Application(sync-wave 2)이 Trivy Operator의 `ClusterComplianceReport` `k8s-kisa-1.0`을 배포합니다. 6시간마다(`0 */6 * * *`) 다음 7개 통제를 Trivy 검사 ID에 매핑해 평가합니다.

- API 서버 감사 로그 활성화, etcd 저장 데이터 암호화·TLS 통신, 고권한 RBAC 역할·관리자 바인딩 점검, Pod 보안 기준 위반 점검, NetworkPolicy 셀렉터 적용 점검(네임스페이스별 default-deny 존재 여부는 보지 않음), 컨테이너 capabilities 제한, RBAC 와일드카드 권한 점검

Keycloak 클라이언트 측에서는 `validate-keycloak-clients.sh`가 예상 밖의 ROPC 클라이언트와 와일드카드 `webOrigins`가 없는지 확인하며, `11-3-keycloak-clients.sh`와 `13-2-narwhal-portal-bindings.sh`가 이 검사를 호출합니다.

## v1.6.0의 알려진 한계

- **테넌트 조회 범위**: v1.6.0부터 팀 매핑이 없는 비관리자에게는 아무 범위도 보이지 않습니다(#659 해결). `narwhal.io/team` 라벨로 네임스페이스를 소유한 팀은 유지됩니다.
- **OpenBao 백업**: CronJob이나 `daily-openbao` 성공만으로 최신 스냅샷과 복원 가능성이 입증되지 않으므로, 재구축 후 런북에 따라 각각 확인해야 합니다.
- **라이브 검증 잔여**: Harbor·OpenBao·Keycloak의 PV 소유권과 Trivy 재검사, APISIX 노드 파일 권한, 감사 로그 수집·삭제·경보는 이번 릴리스에서 확인하지 않았습니다.

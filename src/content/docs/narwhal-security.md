---
title: 보안 및 인증 체계
description: Keycloak OIDC SSO, Istio Ambient mTLS(STRICT와 예외), OpenBao, Kyverno CEL 정책·Falco, API 서버 하드닝, 시크릿 argv 차단, RBAC 매핑·테넌트 계약 게이트와 KISA·CIS 점검.
project: Narwhal
path: narwhal/security
order: 1104
lastModified: 2026-12-21
---

# 보안 및 인증 체계

> 기준 버전: narwhal v1.6.0 (2026-12-21 릴리스) · 2026-12-21 확인

Narwhal은 게이트웨이 인증, 서비스 메시 mTLS, 정책 엔진, 런타임 탐지를 계층별로 조합합니다. 각 계층이 무엇을 보장하고 무엇을 보장하지 않는지를 분리해서 보는 것이 중요합니다.

## 핵심 보안 구성 요소

1. **IAM & SSO (Keycloak 26.8.3, `iam` 네임스페이스, realm `narwhal`)**:
   - ArgoCD, Grafana, Gitea, Harbor, Headlamp, OpenBao, Velero UI, Narwhal Portal과 Kubernetes API 서버가 Keycloak OIDC로 인증합니다. K8s 1.35+는 OIDC issuer URL에 HTTPS를 요구합니다. v1.6.0에서 Keycloak과 Operator는 26.5.7에서 26.8.3으로 올라갔고 Keycloak CR은 `v2beta1`로 옮겨졌습니다.
   - APISIX `openid-connect` 플러그인은 **신원만 증명**하고 그룹 제한을 두지 않습니다. 권한은 그룹(`cluster-admin`, `developer`, `viewer`, `guest`)에 매핑된 앱 역할과 Kubernetes RBAC이 적용합니다. Keycloak 관리 콘솔, Velero UI, 게이트웨이 관리 UI는 `cluster-admin` 그룹으로 제한됩니다. APISIX 3.21.0에서는 플러그인이 Narwhal CA를 신뢰해 Keycloak TLS를 검증합니다.
   - 비밀번호 grant(ROPC)는 모든 클라이언트에서 꺼져 있고, 사용자 로그인 이벤트를 30일 보존합니다.
   - Keycloak 컨테이너는 `readOnlyRootFilesystem: true`로 돌고, `kcadm.sh`가 설정 파일을 쓸 수 있도록 `/opt/keycloak/.keycloak`에 1Mi emptyDir을 둡니다(#1000). 이 마운트가 없으면 신규 설치가 Phase 2 `11-1-keycloak-admin.sh`에서 멈췄습니다.
2. **Sidecar-less mTLS (Istio 1.32.1 Ambient)**:
   - 사이드카 없이 노드별 `ztunnel`이 HBONE mTLS를 처리합니다. 메시 전체 기본값은 `PeerAuthentication` **STRICT**입니다.
   - mTLS를 말하지 못하는 호출자 때문에 `platform-system`, `database`, `monitoring` 네임스페이스와 Harbor 워크로드는 PERMISSIVE 예외를 둡니다. APISIX, Keycloak, Portal, Headlamp, `dev` 네임스페이스 등은 `istio.io/dataplane-mode: none`으로 메시에서 제외됩니다.
   - 워크로드 인증서 수명은 168시간입니다. 호스트 슬립 중 만료를 막기 위한 선택이며, 탈취된 키의 유효 기간이 길어지는 대가가 있습니다.
   - Istio 1.32.1에는 waypoint Gateway 컨트롤러 이슈(istio/istio#61940)가 열려 있고, Kubernetes 1.37·1.38에서는 업스트림 미검증입니다.
3. **시크릿 관리 (OpenBao v2.7.3)**:
   - TLS 리스너 뒤의 raft 스토리지로 동작하며 Keycloak OIDC로 로그인합니다. 플랫폼 비밀번호는 프로비저닝 스크립트가 생성해 Kubernetes Secret으로 보관합니다.
   - 암호화된 raft 스냅샷을 매일 04:30 UTC에 만들고 Velero `daily-openbao`가 수집합니다. 복호화 키는 운영자가 오프라인으로 보관해야 하며, 스냅샷 복원은 아직 리허설로 검증되지 않았습니다. unseal 키와 root 토큰이 든 `openbao-init` Secret은 Velero 백업에서 제외되므로 오프라인 사본을 따로 둡니다.
4. **정책 엔진 (Kyverno v1.20.0, 차트 3.10.0)**: Kyverno 1.20은 기존 `kyverno.io` ClusterPolicy·Policy·CleanupPolicy·PolicyException을 실행하지 않고, 이런 객체가 남아 있으면 차트 설치·업그레이드 hook Job이 실패합니다. 그래서 v1.6.0은 정책을 같은 이름·모드·범위의 `policies.kyverno.io/v1` CEL 타입으로 바꿨습니다(R480). 배포되는 것은 `ValidatingPolicy` 11개, `MutatingPolicy` 2개, `ImageValidatingPolicy` 1개입니다.
   - **Enforce (`Deny`)**: 특권 컨테이너 금지, 호스트 네임스페이스 금지, 호스트 포트 금지, `latest` 태그 금지, 튜닝 Job admission 제한. 이 중 ephemeral container를 검사하는 3개(특권, `latest`, 튜닝 Job)는 `<이름>-ephemeral` 짝 정책이 `pods/ephemeralcontainers`를 따로 맡습니다.
   - **Audit**: 필수 라벨, 허용 레지스트리, 튜닝 Job의 컨트롤 플레인 노드 접근, 이미지 서명·SBOM 검증(`ImageValidatingPolicy`, `ghcr.io/dasomel/narwhal-portal` 대상)
   - **Mutating**: 기본 securityContext(seccomp) 주입, Headlamp 프로브 조정
   - `scripts/test/fixtures/kyverno/`의 Kyverno CLI 픽스처(허용·거부 파드와 컨트롤러, 변형 결과, Node 가드)를 `check-kyverno-cel-policies.py`가 실행합니다. 기존 정책과의 알려진 차이는 `docs/common/lessons-log.md`에 있습니다.
5. **런타임·공급망 보안**: Falco v0.45.2가 모든 노드에서 `modern_ebpf`로 syscall을 감시하며, `privileged: true` 대신 `leastPrivileged: true`(필요한 capability만)로 동작합니다. Falcosidekick이 이벤트를 Loki와 Alertmanager로 보냅니다. Trivy Operator 0.37.0(Trivy 0.77.0)이 취약점 리포트를 만들고, Trivy DB 미러는 6시간마다 Harbor로 갱신됩니다. Portal 이미지(`narwhal-portal:1.2.0`)는 Cosign 서명되어 있습니다.

## Kubernetes API 서버 하드닝

`02-init-cluster.sh`가 `kubeadm init` 전에 다음을 설정하고, 합류하는 control plane도 같은 파일을 받습니다.

- **Secret 저장 암호화(CIS 1.2.30)**: `EncryptionConfiguration`이 `secrets`를 `aescbc`(키 `key1`)로 암호화하고 `identity`는 그 뒤의 대체 provider로 둡니다. 키는 처음 한 번만 만들어 `/etc/kubernetes/enc/`에 600 권한으로 보관하며, 재프로비저닝해도 다시 만들지 않습니다. 회전은 `rotate-etcd-encryption-key.sh`, 상태 점검은 `etcd-encryption-check.sh`로 합니다([운영 도구 레퍼런스](/oss/narwhal/reference)).
- **API 감사 로그(CIS 1.2.19~22)**: Secret·ConfigMap·ServiceAccount와 RBAC 리소스는 `Metadata` 수준으로 남기고, 헬스·메트릭 엔드포인트와 `get`/`list`/`watch`는 남기지 않습니다. 로그는 `/var/log/kubernetes/audit/audit.log`에 30일, 백업 10개까지 보관합니다. v1.6.0부터 Alloy가 이 파일을 Loki로 보내 90일 보존합니다([모니터링 & 로깅](/oss/narwhal/observability)).
- **EventRateLimit admission**: `enable-admission-plugins`가 `NodeRestriction,EventRateLimit`이고, 서버 전체 qps 500/burst 1000, 네임스페이스별 qps 50/burst 100으로 Event 쓰기를 제한합니다. 초과한 Event 쓰기는 429를 받습니다.
- **기타 플래그**: `profiling=false`(scheduler·controller-manager 포함), `authorization-mode=Node,RBAC`. kubelet은 `protectKernelDefaults: true`로 시작합니다.
- **API 서버 OIDC**: `--oidc-issuer-url`, `--oidc-client-id=kubernetes`, `--oidc-ca-file`, `--oidc-username-claim=preferred_username`, `--oidc-groups-claim=groups`, `--oidc-username-prefix=oidc:`, `--oidc-groups-prefix=oidc:` 7개를 모든 control plane에 적용합니다. 그래서 Keycloak 그룹은 Kubernetes에서 `oidc:<그룹>`으로 보입니다.

## 시크릿을 프로세스 인자에서 빼기

v1.6.0은 비밀번호와 Secret 값이 호스트 `ps`나 컨테이너 `/proc/*/cmdline`에 보이던 경로를 막았습니다.

- **Keycloak 관리자·사용자 비밀번호 (R477)**: `kcadm` 로그인과 `set-password`가 `--password`/`--new-password` 대신 `scripts/common/lib.sh`의 `kc_exec_pw`로 stdin → `KC_CLI_PASSWORD`를 씁니다. R477은 `scripts/**/*.sh`에서 kcadm 옆의 비밀번호 플래그를 거부합니다.
- **`--from-literal` Secret 제거 (R478)**: CNPG DB 비밀번호, Grafana, Harbor, Keycloak 클라이언트 시크릿, Gitea 관리자, `narwhal-portal-secrets`, ArgoCD git 토큰 등을 만들던 `kubectl create secret ... --from-literal`이 `lib.sh`의 `secret_create`/`secret_apply`로 바뀌었습니다. 값을 base64 `data:` 매니페스트로 만들어 kubectl stdin으로 넘깁니다. Secret 데이터를 담은 `kubectl patch secret -p`도 `secret_patch`(`--patch-file /dev/stdin`)로 바뀌었습니다. R478은 공개 값 8개(Corefile, CA 번들 등)를 빼고 `--from-literal`과 `patch secret -p`를 거부합니다.

두 변경 모두 라이브 클러스터 실행은 CHANGELOG에서 미완료로 적고 있습니다.

## Kubernetes RBAC 매핑

`gitops/resources/rbac-policies.yaml`과 `11-4-keycloak-apiserver.sh`가 Keycloak 그룹을 다음 역할에 묶습니다.

| Keycloak 그룹 | Kubernetes 권한 |
|---|---|
| `cluster-admin` | ClusterRole `platform-admin`. 내장 `cluster-admin`이 아니며 노드 cordon·drain·삭제, ClusterRole·ClusterRoleBinding 변경, 클러스터 수준 스토리지 삭제를 뺀 플랫폼 관리 권한 |
| `developer` | 클러스터 전역은 읽기 전용 ClusterRole `developer`. `dev` 네임스페이스에서 Role `developer-dev-access`(내장 `edit` 대신 권한 상승 경로를 뺀 명시적 규칙)와 `developer-workload-admin`, `devtools`·`monitoring`에서 `view` |
| `viewer` | 전 네임스페이스 읽기 전용 ClusterRole `platform-viewer` (exec·port-forward 제외), `dev`·`devtools`·`monitoring`에서 `view` |
| `guest` | Kubernetes 바인딩 없음 (웹 UI 전용) |

`developer-workload-admin`은 ClusterRoleBinding으로 묶지 않고 승인된 네임스페이스마다 RoleBinding으로만 부여하는 것이 설계 의도입니다.

### 테넌트 네임스페이스 온보딩

Portal은 네임스페이스를 직접 만들 수 없습니다(ServiceAccount 권한이 `namespaces` get/list/watch뿐). 개발자가 Portal에서 네임스페이스를 요청하면 Portal이 `resources/tenants/<team>/<namespace>.yaml`에 대한 Gitea PR을 열고, 사람이 승인해 병합하면 Argo CD `tenants` Application(sync-wave 3, `recurse`, `prune`)이 적용합니다. 각 파일에는 다음이 들어갑니다.

- `narwhal.io/team: <team>` 라벨을 단 `Namespace` (소유권의 원천)
- `oidc:<team>`에 `developer-workload-admin`을 주는 `RoleBinding`
- `ResourceQuota`

`prune`이 켜져 있어 파일을 지우면 네임스페이스와 그 안의 모든 리소스가 삭제되며, 이것이 오프보딩 경로입니다.

`tenants` Application은 클러스터 범위 화이트리스트에 ClusterRole·ClusterRoleBinding·Namespace·웹훅 설정이 있는 AppProject `platform`으로 동기화되므로, v1.5.0까지는 사람의 PR 리뷰만이 테넌트 파일의 클러스터 권한 생성을 막았습니다. v1.6.0의 정적 게이트 R474(`check-tenant-namespace-contract.py`, `make test`)는 Portal 생성기(`portal/src/lib/gitea.ts`의 `tenantManifest()`)를 렌더링해 비교하고 다음을 강제합니다(#145).

- 종류는 `Namespace`, `RoleBinding`, `ResourceQuota`만. `LimitRange`·`NetworkPolicy`는 Portal이 만들 때까지 거부
- 파일당 `dev-`로 시작하고 파일 이름과 같은 Namespace 하나, 다른 객체는 모두 그 안에. 플랫폼 네임스페이스나 다른 테넌트 파일과 겹치면 거부
- 디렉터리의 `<team>`과 `narwhal.io/team` 라벨이 같아야 함
- `developer-workload-admin` RoleBinding 정확히 하나, 주체는 Group `oidc:<team>` 하나
- Namespace 라벨은 생성기 라벨과 `narwhal.io/otlp-ingest`, PSA enforce(`baseline`/`restricted`)만. 추가 필드, `sync-wave` 외 어노테이션, 중복 YAML 키, `.yml`·`.json`·심볼릭 링크 거부

`tenants` Application을 클러스터 리소스가 없는 AppProject `tenants`로 옮기는 일과 런타임 격리 적합성 검증은 아직 하지 않았습니다(#145 열림).

## 게이트웨이 접근 제한

APISIX `openid-connect`는 신원만 확인하므로 기본적으로 realm `narwhal`의 모든 사용자가 앱에 도달합니다. Hubble UI, Prometheus, Alertmanager, nfs-quota-agent UI 라우트는 여기에 `cluster-admin` 그룹 검사를 더해 그 외 사용자에게 403을 돌려주며, Velero UI도 `cluster-admin` 그룹을 따릅니다. Gitea는 로그인만 게이트웨이에서 처리하고 그룹 매핑은 Gitea가 직접 합니다.

## 컴플라이언스 점검

`kisa-compliance` Application(sync-wave 2)이 Trivy Operator의 `ClusterComplianceReport` `k8s-kisa-1.0`(`reportType: summary`)을 배포합니다. 6시간마다(`0 */6 * * *`) 다음 7개 통제를 Trivy 검사 ID에 매핑해 평가합니다.

- `KISA-CP-01` API 서버 감사 로그 활성화, `KISA-ETCD-01` etcd 저장 데이터 암호화와 TLS 통신, `KISA-RBAC-01` 고권한 RBAC 역할과 관리자 바인딩, `KISA-POD-01` Pod 보안 기준 위반, `KISA-NET-01` NetworkPolicy 셀렉터 적용, `KISA-ADM-01` 컨테이너 Capabilities 제한, `KISA-RBAC-02` RBAC 와일드카드 권한

이 밖에 다음 점검이 GitOps로 배포됩니다.

- **`pss-compliance`**: Pod Security Standards `k8s-pss-baseline-0.1`과 `k8s-pss-restricted-0.1`. 업스트림 차트의 소문자 검사 ID가 실패를 빈 PASS로 기록하던 문제 때문에 대문자 ID로 고친 정의를 따로 둡니다.
- **`cis-benchmark`**: 노드마다 하나씩 만든 CronJob이 매일 02:17 UTC에 kube-bench v0.17.0(`cis-1.23`)으로 노드 파일·프로세스 인자·설정을 다시 검사합니다. 노드 목록은 Phase 2가 생성하므로, 노드를 추가하거나 이름을 바꾸면 `scripts/ops/render-cis-benchmark.py`로 다시 만들어 반영해야 합니다.

Keycloak 클라이언트 측에서는 `validate-keycloak-clients.sh`가 예상 밖의 ROPC 클라이언트와 와일드카드 `webOrigins`가 없는지 확인하며, `11-3-keycloak-clients.sh`와 `13-2-narwhal-portal-bindings.sh`가 이 검사를 호출합니다.

## 이미지 취약점 (security wave 1)

v1.6.0은 저장소 안에서 고칠 수 있는 이미지 취약점만 고쳤습니다(#1091): skopeo를 digest 고정 불변 태그로, `alpine/git` v2.56.1, `alpine/k8s` 1.37.4, `curlimages/curl` 8.24.0으로 올리고, Portal의 `cross-spawn`·`ws`를 pnpm override로 고치고, 쓰이지 않던 `seaweedfs:4.40` 이미지를 뺐습니다. 업스트림 수정이 없는 항목은 `docs/common/security-review-2026-12-18.md`에 기록했습니다. 이 문서는 2026-12-18에 `images.txt`의 고정 digest를 Trivy로 직접 스캔한 결과이며, 고정 버전이 이미 최신이라 저장소에서 할 수 있는 일이 없는 항목(예: Harbor v2.16.0의 Photon `curl`, Kubernetes Dashboard의 Go 표준 라이브러리, kaniko v1.24.0)을 정리합니다. 수락·연기 결정은 아직 아무것도 기록되지 않았습니다. 문서는 클러스터 안의 Trivy `VulnerabilityReport`가 오래되어 현재 상태의 근거로 쓸 수 없다고 적고 있습니다.

## v1.6.0의 알려진 한계

- **kubelet `seccompDefault` 미설정**: 켜면 모든 kubelet이 재시작되고 프로필 없는 파드가 `RuntimeDefault`로 바뀌므로 소유자 결정으로 남겨 두었습니다. `verify-cluster.sh`가 CIS 4.2.6/4.2.12/4.2.13과 함께 known gap WARN으로 보고합니다.
- **라이브 검증 미완료**: Harbor·OpenBao·Keycloak의 PV 소유자와 Trivy 결과(CIS 5.7.3 Lane E2), KSV125 레지스트리 신뢰 결정, APISIX 노드 파일 권한, Istio·Keycloak·Cilium 항목의 Trivy 재스캔은 v1.6.0 CHANGELOG에서 미완료로 적혀 있습니다.
- **테넌트 조회 범위**: Portal은 팀 매핑이나 `narwhal.io/team` 소유 라벨이 없는 비관리자를 `/access-denied`로 보내고 데이터 API에서 403을 돌려줍니다(narwhal#659 후속). 테넌트 격리는 여전히 팀 매핑과 소유 라벨 설정에 달려 있습니다.
- **OpenBao 백업**: CronJob이나 `daily-openbao` 성공만으로 최신 스냅샷과 복원 가능성이 입증되지 않으므로, 재구축 후 수신자 인증서를 다시 적용하고 런북에 따라 각각 확인해야 합니다.

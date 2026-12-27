---
title: ClusterDeck 엔드포인트, CA 신뢰, 서비스 로그인
description: 클러스터 엔드포인트 발견, 사설 CA의 로그인 키체인 신뢰, 알려진 서비스의 초기 로그인 정보 Reveal.
project: ClusterDeck
path: clusterdeck/endpoints
order: 1455
lastModified: 2026-12-27
---

# ClusterDeck 엔드포인트, CA 신뢰, 서비스 로그인

> 기준 버전: ClusterDeck v1.0.1 (2026-12-27 릴리스) · 2026-12-27 확인

클러스터를 다시 만들 때마다 반복되는 "주소 찾기 → 인증서 경고 → 초기 비밀번호 꺼내기"를 줄이는 기능들입니다. 모두 Clusters 화면의 Endpoints·Trust 탭에 모여 있습니다. 클러스터 리소스를 만들거나 고치지 않고, 이미 있는 것을 읽기만 합니다.

## 엔드포인트 발견

Connect 또는 **Scan Endpoints**는 Profile의 kubeconfig로 다음 리소스를 조회해 접근 가능한 호스트를 모읍니다.

- APISIX (`ApisixRoute`), Ingress, Istio, Gateway API (`HTTPRoute`), Service

각 엔드포인트는 호스트·IP와 함께 연결된 backend Service(`<ns>/<service>`)를 기록합니다. APISIX upstream이 다른 namespace의 Service를 가리키면 그대로 따라가되 cross-namespace 경고를 붙입니다. 발견 결과는 `/etc/hosts` 블록이나 로컬 DNS 레코드로 이어지며, 일부 종류만 실패하면 그 종류의 마지막 결과를 유지합니다([이름 해석과 로컬 DNS](/oss/clusterdeck/local-dns)).

`kubectl`이 macOS Local Network Privacy 등으로 실패하면 `/usr/bin/curl`로 한 번 더 시도하며, kubeconfig의 CA로 TLS를 검증하고 `-k`는 쓰지 않습니다. `kubectl`이 NotFound로 답하면 재시도하지 않으며, 서비스 로그인과 ApisixUpstream 조회는 401/403 같은 확정 응답도 재시도하지 않습니다. 엔드포인트 URL은 Settings에서 고른 브라우저로 엽니다.

## 사설 CA 신뢰 (ADR-0006)

재생성되는 클러스터는 새 self-signed CA를 갖는 경우가 많아 브라우저 경고가 반복됩니다.

- Ingress·ApisixTls 엔드포인트의 TLS Secret에서 공개 인증서인 `ca.crt`와 leaf 점검용 `tls.crt`만 읽습니다. `tls.key`와 다른 필드는 backend에서 버리고 UI로 넘기지 않습니다.
- SHA-256/SHA-1 지문을 Profile의 `trusted_cas` 기록과 비교해 CA마다 `New` / `Trusted` / `Rotated` 상태를 붙입니다(Trust 탭 표시는 **CA Untrusted** / **CA Trusted** / **CA Changed**).
- 신뢰·교체(Rotated일 때 해지 후 신뢰)·해지는 `security(1)`로 **로그인 키체인**(System 아님)에 SSL 정책 범위로만 적용하며, 매번 macOS 인증 프롬프트가 뜹니다.
- Trust 탭과 Kubeconfig 화면의 Trusted CAs 탭(전체 Profile)에서 관리합니다.
- Istio·Gateway API 출처 엔드포인트의 CA는 아직 해석하지 않습니다.

CA마다 `openssl x509` 결과로 경고를 계산합니다.

- EKU 확장이 있는데 `serverAuth`도 `anyExtendedKeyUsage`도 없을 때 (EKU 확장이 아예 없으면 제한 없음으로 보고 경고하지 않음, v0.6.1)
- leaf 14일·CA 30일 이내 만료, 이미 만료
- leaf SAN이 발견된 호스트를 포함하지 않을 때
- CA:TRUE나 keyCertSign이 없는 구조적으로 잘못된 CA

## 서비스 로그인 Reveal (v0.8.x, ADR-0014)

발견한 엔드포인트의 backend Service가 알려진 서비스면 Endpoints 탭에 **Reveal login**이 나타나 초기 관리자 로그인을 보여줍니다.

| backend Service | 비고 |
|---|---|
| `argocd-server` | Argo CD |
| `<release>-grafana`, `grafana` | backend 워크로드 env의 `secretKeyRef`(예: `admin.existingSecret`)를 먼저 따름 |
| `harbor-core`, `harbor` | Harbor |
| `gitea-http` | 관리자 이름은 `GITEA_ADMIN_USERNAME` env 우선 |
| `superset` | Superset |
| `keycloak`, `keycloak-service` | bootstrap admin이 아닌 영구 admin과 realm 사용자 |

Secret은 호스트 이름이나 Ingress 이름이 아니라 **backend Service 이름**으로만 고르므로, 비슷한 이름의 Ingress가 다른 서비스의 비밀번호를 빌려 갈 수 없습니다.

권한과 노출 범위:

- 사용자의 Profile kubeconfig와 context를 고정해 쓰고, 다른 자격 증명으로 올라가지 않습니다. kubeconfig 사용자에 impersonation(`as`, `as-groups`, `as-user-extra`)이 있으면 거부합니다.
- `kubectl auth can-i get secret/<name> -n <ns>`로 버튼을 활성화하고, 실제 GET이 최종 판정입니다. 사용자가 직접 `kubectl get secret`을 못 하면 ClusterDeck도 보여주지 않습니다.
- 값은 Reveal 전까지 가려져 있고, 저장·로그 기록을 하지 않으며, 60초 뒤 패널에서 지워집니다. 복사한 값은 클립보드가 그대로면 60초 뒤 지웁니다(클립보드 관리자 앱이 보관할 수 있다는 안내 포함).

SSO 계정: APISIX `openid-connect` 라우트나 backend 파드의 literal issuer env로 Keycloak 로그인 근거를 찾으면(v0.8.2부터는 클러스터에 Keycloak이 하나일 때 OAuth/OIDC env 이름과 앱 로그인 화면에 대한 읽기 전용 HTTP probe도 근거로 사용), 앱 자체 admin 옆에 Keycloak realm 사용자(`keycloak-user-passwords`)를 함께 보여줍니다. LDAP 연동 realm처럼 로그인 이름이 키와 다르면 Profile의 **SSO username template**(기본 `{key}`, 예 `beluga-{key}`)으로 맞춥니다. 한 소스가 실패해도 다른 계정 그룹은 숨기지 않습니다.

v0.8.1에서 Keycloak bootstrap admin은 대부분 임시로 삭제되어 401을 내므로 Reveal 대상에서 뺐고, v0.8.2에서 영구 admin(`keycloak-admin` / `keycloak-admin-credential`)으로 다시 추가했습니다. 저장소의 ADR-0014 문서 상태는 아직 `Proposed`로 표시되어 있습니다.

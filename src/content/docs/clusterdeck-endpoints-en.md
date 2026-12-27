---
title: ClusterDeck Endpoints, CA Trust, and Service Login
description: Discovering cluster endpoints, trusting private CAs in the login keychain, and revealing initial logins for known services.
project: ClusterDeck
path: clusterdeck/endpoints
order: 1455
lastModified: 2026-12-27
---

# ClusterDeck Endpoints, CA Trust, and Service Login

> Based on ClusterDeck v1.0.1 (released 2026-12-27) · checked 2026-12-27

These features cut down the routine repeated on every cluster rebuild: find the address, click through certificate warnings, dig out the initial password. They live on the Endpoints and Trust tabs of the Clusters screen. ClusterDeck only reads what already exists; it never creates or edits cluster resources.

## Endpoint discovery

Connect or **Scan Endpoints** queries these resources with the Profile's kubeconfig to collect reachable hosts:

- APISIX (`ApisixRoute`), Ingress, Istio, Gateway API (`HTTPRoute`), Service

Each endpoint records its host and IP together with its backend Service (`<ns>/<service>`). When an APISIX upstream points at a Service in another namespace, ClusterDeck follows it and attaches a cross-namespace warning. Results feed the `/etc/hosts` block or local DNS records, and when only some resource kinds fail, those kinds keep their last results ([Name resolution and local DNS](/oss/en/clusterdeck/local-dns)).

If `kubectl` fails (for example under macOS Local Network Privacy), ClusterDeck retries once through `/usr/bin/curl`, verifying TLS against the kubeconfig's CA and never using `-k`. A NotFound answer from `kubectl` is not retried, and the service login and ApisixUpstream lookups do not retry authoritative answers such as 401/403 either. Endpoint URLs open in the browser chosen in Settings.

## Private CA trust (ADR-0006)

Recreated clusters often come with a new self-signed CA, so browser warnings keep coming back.

- From the TLS Secret behind an Ingress or ApisixTls endpoint, ClusterDeck reads only the public certificates: `ca.crt`, plus `tls.crt` for the leaf checks. `tls.key` and every other field are dropped in the backend and never reach the UI.
- SHA-256/SHA-1 fingerprints are compared with the Profile's `trusted_cas` record to mark each CA `New` / `Trusted` / `Rotated`. The Trust tab labels these **CA Untrusted** / **CA Trusted** / **CA Changed**.
- Trust, replace (untrust then trust, for a Rotated CA), and remove go through `security(1)` against the **login keychain** (never System), scoped to the SSL policy, each behind a macOS auth prompt.
- Manage them on the Trust tab and on the Kubeconfig screen's Trusted CAs tab (across all Profiles).
- CAs for Istio and Gateway API endpoints are not resolved yet.

Each CA gets warnings computed from `openssl x509` output:

- An EKU extension present without `serverAuth` or `anyExtendedKeyUsage` (no EKU extension at all is unrestricted and not flagged, v0.6.1)
- Leaf expiry within 14 days, CA within 30 days, or already expired
- A leaf SAN that does not cover a discovered host
- A structurally invalid CA (missing CA:TRUE or keyCertSign)

## Reveal service login (v0.8.x, ADR-0014)

When a discovered endpoint's backend Service is a known service, the Endpoints tab offers **Reveal login** for its initial admin login.

| Backend Service | Notes |
|---|---|
| `argocd-server` | Argo CD |
| `<release>-grafana`, `grafana` | Follows the backend workload's env `secretKeyRef` first (e.g. `admin.existingSecret`) |
| `harbor-core`, `harbor` | Harbor |
| `gitea-http` | Admin name from the `GITEA_ADMIN_USERNAME` env first |
| `superset` | Superset |
| `keycloak`, `keycloak-service` | The permanent admin (not the bootstrap admin) and realm users |

The Secret is chosen only by **backend Service name**, never by hostname or Ingress name, so a look-alike Ingress cannot borrow another service's password.

Permissions and exposure:

- ClusterDeck pins the user's own Profile kubeconfig and context and never escalates to another credential. A kubeconfig user with impersonation fields (`as`, `as-groups`, `as-user-extra`) is refused.
- `kubectl auth can-i get secret/<name> -n <ns>` enables the button; the GET itself is the authoritative check. If you could not run `kubectl get secret` yourself, ClusterDeck will not show it.
- Values stay masked until Reveal, are never persisted or logged, and are cleared from the panel after 60 seconds. A copied value is cleared from the clipboard after 60 seconds if unchanged (with a note that clipboard managers may keep it).

SSO accounts: when ClusterDeck finds evidence of a Keycloak sign-in, from an APISIX `openid-connect` route or a literal issuer env on the backend pod (and, since v0.8.2, when the cluster has exactly one Keycloak, also from OAuth/OIDC env names and a read-only HTTP probe of the app's login surface), it shows the Keycloak realm users (`keycloak-user-passwords`) next to the app's own admin. When login names differ from the keys, as in LDAP-federated realms, the Profile's **SSO username template** (default `{key}`, e.g. `beluga-{key}`) adjusts them. One failing source does not hide the other account groups.

In v0.8.1 the Keycloak bootstrap admin was dropped from Reveal because it is usually temporary and deleted, so it returned 401; v0.8.2 added Keycloak back with its permanent admin (`keycloak-admin` / `keycloak-admin-credential`). The repository's ADR-0014 document still shows its status as `Proposed`.

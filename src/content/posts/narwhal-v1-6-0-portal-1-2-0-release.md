---
title: "narwhal v1.6.0과 Portal 1.2.0 릴리스: Kubernetes 1.38 기본값과 버전 매니페스트"
description: "Kubernetes 1.38.0을 기본 설치로 올리고 30개 넘는 OSS 컴포넌트를 갱신한 narwhal v1.6.0, Kyverno 1.20 CEL 정책과 승인 원장을 넣은 Portal 1.2.0의 변경점과 아직 검증하지 않은 것"
pubDate: 2026-12-21
tags: ["Open Source", "Kubernetes", "Narwhal", "Platform Engineering", "Release"]
featured: false
draft: false
---

[narwhal v1.6.0](https://github.com/dasomel/narwhal/releases/tag/v1.6.0)을 2026-12-21에, 그 하루 전인 2026-12-20에 [Narwhal Portal 1.2.0](https://github.com/dasomel/narwhal/releases/tag/portal%2Fv1.2.0)을 릴리스했습니다. v1.6.0은 Portal 1.2.0 이미지를 고정해서 함께 배포합니다.

## narwhal v1.6.0

### Kubernetes 1.38.0이 기본 설치

v1.5.0의 기본값은 Kubernetes v1.35.7이었습니다. v1.6.0부터는 v1.38.0입니다. 2026-12-17에 로컬 single-node 클러스터를 `scripts/ops/upgrade-k8s.sh`로 v1.36.8 → v1.37.4 → v1.38.0까지 두 단계로 라이브 업그레이드했고(각 단계 전에 etcd 스냅샷), 두 단계 모두 통과했습니다. 2026-12-21에는 v1.38.0 새 설치 리허설도 돌렸습니다.

v1.38.0은 2026-12-16에 GA된 버전이라 업그레이드 게이트의 7일 대기 기간을 채우지 못합니다. 이 버전만 소유자 예외로 기록해 통과시켰고, 다른 새 버전은 그대로 막습니다.

### 30개 넘는 컴포넌트 갱신

주요 변경은 다음과 같습니다. 정확한 고정값은 [`VERSIONS.md`](https://github.com/dasomel/narwhal/blob/v1.6.0/VERSIONS.md)에 있습니다.

- **네트워크·메시:** Cilium 1.20.5, Istio 1.32.1, Gateway API CRD 1.6.3, kube-vip 1.3.2, APISIX 3.21.0
- **GitOps·아이덴티티:** Argo CD 3.6.7, Keycloak 26.8.3, cert-manager 1.21.3, OpenBao 2.7.3
- **데이터·관측성:** CloudNative-PG 1.31.0(PostgreSQL 18.7), Velero 1.19.0, kube-prometheus-stack 96.4.0(Grafana 13), Tempo 3.1.2, Alloy 1.23.0, Harbor 2.16.0

Kyverno는 1.20.0으로 올렸습니다. 1.20은 기존 `kyverno.io` ClusterPolicy를 더 이상 실행하지 않고, 남아 있으면 차트 설치 자체를 거부합니다. 그래서 정책 11개를 먼저 `ValidatingPolicy`, `MutatingPolicy`, `ImageValidatingPolicy` CEL 타입으로 옮긴 뒤 업그레이드했습니다.

### 버전 값을 한곳에서 관리

컴포넌트마다 `versions/*.yaml` 매니페스트(64개)를 두고, 같은 버전을 반복하는 저장소 위치를 함께 적었습니다. `make versions`가 `VERSIONS.md` 표와 Portal의 OSS 버전 데이터를 여기서 다시 만들고, 정적 검사(R488, R489, R497–R499)가 한 곳만 바뀐 고정값이나 `HEAD`·범위 같은 떠다니는 Argo CD `targetRevision`을 잡습니다.

### 그 밖에

- Secret 값을 `kubectl` 명령줄 인수에서 뺐습니다(R477, R478). Keycloak 관리자 비밀번호와 `--from-literal` Secret을 모두 stdin으로 넘깁니다.
- 보안 1차: upstream 수정이 있는 이미지 취약점을 고치고, 수정이 없는 항목은 별도 리뷰 문서에 남겼습니다.
- CNCF conformance 입력(Kubernetes v1.38.0, Sonobuoy v0.57.6, 테스트 467개)을 고정하고 제출물 조립 스크립트를 넣었습니다.

### 아직 검증하지 않은 것

이번 릴리스는 single-node에서만 검증했습니다. HA 토폴로지, 폐쇄망, Kakao Cloud 경로, kube-bench는 이번에 돌리지 않았습니다. CNCF conformance도 입력만 고정했고 실제 실행과 제출은 하지 않았습니다.

#### 알려진 문제

릴리스 뒤에 백업 쪽에서 세 가지 문제가 확인됐습니다. 수정은 narwhal `main`에 들어갔고 다음 릴리스에 포함됩니다.

- **`daily-databases` 백업이 비어 있습니다:** `Completed`로 끝나지만 항목을 0개 백업합니다. `iam`·`devtools` 네임스페이스에서 CNPG 라벨을 찾는데 DB는 `database` 네임스페이스에 있기 때문입니다. PostgreSQL은 CNPG barman 백업이 따로 보호합니다.
- **`verify-backup.sh --restore`가 복원을 만들지 못합니다:** Restore 요청에 잘못된 필드(`namespaceMappings`)를 써서 거부되므로, 이 검사 결과를 복원 검증 근거로 쓸 수 없습니다.
- **Gitea 저장소 데이터는 자동 백업되지 않습니다:** Git 저장소가 든 `data` 볼륨은 Velero 파일 백업에서 제외되고 대체 백업이 없습니다.

확인 방법과 대응은 [운영 문서](/oss/narwhal/operations)에 정리해 두었습니다.

## Narwhal Portal 1.2.0

- **Kyverno 1.20 정책 보기:** 정책 페이지와 증적 보기가 `policies.kyverno.io` CEL 정책과 `PolicyException`을 읽습니다. 예전 `kyverno.io` 정책도 계속 읽습니다.
- **노드 튜닝 승인 원장:** 승인 ID를 Valkey에 한 번만 쓰도록 기록해, 같은 승인으로 두 번 실행하지 못하게 했습니다. 이제 튜닝 적용에는 Valkey가 필요하고, 없으면 503으로 거부합니다.
- **PVC 확장 사전 점검:** ResourceQuota에 더해 LimitRange의 최소·최대 스토리지 값도 확인합니다.
- **테넌트 생성 입력 검증:** `POST /api/namespaces`의 팀 이름을 검증해, 잘못된 값이 Gitea 경로나 YAML에 들어가지 않게 했습니다.
- **런타임:** Next.js 16.5.1, Node 22.24.0 베이스 이미지

업그레이드할 때는 포털 ClusterRole에 `policies.kyverno.io` 읽기 권한이 필요합니다. GitOps 차트에는 이미 들어 있습니다.

그 뒤로 Portal 패치가 두 번 더 나왔습니다. 1.2.1(12월 21일)은 소스 변경 없이 의존성만 올렸고, 1.2.2(12월 25일)는 읽기에 실패한 값이나 내장 샘플 값을 정상·0건·빈 목록으로 보여 주던 화면을 고치고, 감사 증적 API와 카탈로그 롤백을 손보고, Next.js를 16.5.2로 올렸습니다. narwhal `main`은 이미 Portal 1.2.2 이미지를 고정해 두어서, 다음 narwhal 릴리스에 함께 들어갑니다.

문서도 이번 릴리스 기준으로 고쳤습니다. 자세한 내용은 [Narwhal 문서](/oss/narwhal/overview)와 [Portal 문서](/oss/narwhal-portal/features)에 있습니다.

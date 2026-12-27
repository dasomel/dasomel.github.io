---
title: 설치 및 배포 가이드
description: make 기반 Docker Compose 로컬 실행과 OCI Helm chart 0.4.1 설치, helm test 검증.
project: ldapium
path: ldapium/getting-started
order: 1702
lastModified: 2026-12-28
---

# 설치 및 배포 가이드

> 기준 버전: ldapium v0.4.1 (2026-12-28 릴리스, OpenLDAP 2.6.16) · 2026-12-28 확인

ldapium은 Docker Compose로 로컬에서 가볍게 평가하거나, GHCR에 게시된 OCI Helm chart로 Kubernetes에 설치할 수 있습니다. 두 이미지와 chart는 같은 git tag에서 만들어지므로 `0.4.1`은 어디서나 같은 의미입니다. 0.3.3 이하에서 올리는 경우에는 [업그레이드](/oss/ldapium/upgrading)의 필수 절차를 먼저 확인하십시오. 업그레이드만으로는 기존 볼륨의 ACL이 바뀌지 않습니다.

## Docker Compose (로컬)

```bash
git clone https://github.com/dasomel/ldapium.git
cd ldapium
make local-up
make local-credentials
```

- `make local-up`은 먼저 `make local-init`을 실행합니다. `.env`가 없으면 `openssl`로 관리자 비밀번호와 세션 시크릿을 생성해 `.env`(권한 077)에 쓰고, 이미 있으면 기존 값을 그대로 둡니다. 이어서 `docker compose up --build -d`를 실행합니다.
- `make local-credentials`는 `./scripts/get-credentials.sh --local`로 관리자 bind DN과 비밀번호를 출력합니다.
- UI는 `http://localhost:8080`(`UI_PORT`), LDAP는 `ldap://localhost:389`(`LDAP_PORT`)입니다.
- 데이터는 이름 있는 `ldap-config`/`ldap-data` 볼륨에 남으므로 `make local-down`(`docker compose down`, `-v` 없음) 후에도 유지됩니다.
- `.env`를 직접 만들 경우 `LDAP_ADMIN_PASSWORD`와 `SESSION_SECRET`을 비워 두면 서버가 무작위 관리자 비밀번호를 `ldap-data` 볼륨에 생성하고 UI가 세션 시크릿을 생성·보존합니다.

## Kubernetes (Helm)

```bash
helm install directory oci://ghcr.io/dasomel/charts/ldapium \
  --version 0.4.1 \
  --namespace directory --create-namespace \
  --set auth.adminPassword="$(openssl rand -base64 24)" \
  --set ldap.rootDN='dc=example\,dc=org'
```

- 관리자 비밀번호 값은 `auth.adminPassword` 또는 `auth.existingSecret`입니다. 둘 다 비우면 실제 `helm install`이 64자 비밀번호를 `<release>-ldapium-admin` Secret에 한 번 생성하고 upgrade 때 `lookup`으로 재사용합니다.
- 단, `--create-namespace`로 막 만든 namespace는 렌더 시점에 `lookup`이 볼 수 없어 생성이 실패합니다. 이 경우처럼 비밀번호를 명시하거나 namespace를 먼저 만드십시오. `helm template`, `--dry-run=client`, GitOps 렌더도 명시적인 자격 증명이 필요합니다.
- `--set`은 쉼표를 값 구분자로 해석하므로 DN의 쉼표는 `\,`로 escape하거나 values 파일에 적어야 합니다(chart README의 helm 주의사항).

셸 히스토리와 `helm get values`에 비밀번호를 남기지 않으려면 Secret을 직접 만들어 참조합니다.

```bash
(umask 077; openssl rand -base64 24 | tr -d '\n' > admin.pw)
kubectl create namespace directory
kubectl -n directory create secret generic ldapium-admin --from-file=admin-password=admin.pw
helm install directory oci://ghcr.io/dasomel/charts/ldapium --version 0.4.1 \
  --namespace directory --set auth.existingSecret=ldapium-admin
```

자주 쓰는 옵션:

```bash
--set replicaCount=3      # N-way multi-provider replication, peer 자동 구성
--set ui.enabled=true     # 관리 UI. 첫 설치에는 ui.session.secret도 지정(README 안내)
--set backup.enabled=true # data tree와 cn=config 정기 dump
```

`replicaCount=3`인 새 클러스터는 모든 pod가 뜬 뒤에야 디렉터리가 만들어집니다. 그 전의 pod 0은 Ready여도 bind를 거부하고 로그에 `WAITING`을 남기며, `helm install --wait` 완료도 모든 pod에 데이터가 있다는 증거가 아닙니다. 스크립트는 Ready가 아니라 base DN 검색 성공을 기다리십시오. 데이터가 남아 있을 수 있는 클러스터를 수동으로 새 클러스터로 확인해서는 안 됩니다. replication을 쓸 때 관리자·복제 비밀번호에는 큰따옴표(`"`)를 넣지 마십시오.

## 설치 검증: helm test

```bash
helm test directory --namespace directory --logs
```

테스트 pod는 서버 이미지를 LDAP 클라이언트로만 사용해 다음을 확인합니다.

- Service와 모든 replica가 관리자 bind로 base DN 검색에 응답할 때까지 대기, root DN 존재
- `ou=helm-test` 아래 OU/사용자/그룹 생성 후 삭제
- 테스트 사용자에 `memberOf`가 채워지는지(`memberof` overlay가 실제로 로드됐는지)
- 중복 `uid`·`mail`이 거부되는지(`unique` overlay)
- 복제 설치에서는 항목이 모든 peer에 도달하는지

overlay가 빠져도 slapd는 정상 기동하므로 pod Ready만으로는 이를 알 수 없습니다. 쓰기를 원하지 않는 디렉터리에는 `--set tests.write=false`로 읽기 검사만 남길 수 있습니다. 실패한 테스트 pod는 로그를 보존하기 위해 삭제되지 않습니다.

## 설치 후 확인할 helm 주의사항

- `helm upgrade --reuse-values`는 새 chart의 기본값을 가져오지 않습니다. upgrade 때는 전체 values 파일을 `-f`로 넘기십시오.
- `backup.enabled`가 켜져 있으면 `helm install --wait`가 정상 release에서도 대기할 수 있습니다(백업 PVC가 첫 실행 전까지 `Pending`). 대신 `kubectl -n <ns> rollout status statefulset/<fullname>`을 사용합니다.
- 관리자 자격 증명은 `make k8s-credentials` 또는 `./scripts/get-credentials.sh -n <namespace>`로 확인합니다.

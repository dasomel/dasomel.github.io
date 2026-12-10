---
title: 운영 및 백업/복구
description: TLS 인증서 갱신과 2단계 CA 교체, ldapsearch 기반 백업 CronJob과 검증·오프라인 복원, RPO/RTO, 업그레이드 런북.
project: ldapium
path: ldapium/operations
order: 1704
lastModified: 2026-12-11
---

# 운영 및 백업/복구

> 기준 버전: ldapium v0.3.2 (2026-11-13 릴리스, OpenLDAP 2.6.16) · 2026-12-11 확인

이 문서는 `charts/ldapium/README.md`와 `docs/ha-profile.md`의 운영 절차를 요약합니다. 실제 적용 전에는 원문 런북을 함께 확인하십시오.

## TLS

`tls.enabled=true`와 `tls.existingSecret`(키 `tls.crt`, `tls.key`, 선택 `ca.crt`)을 지정하면 636 포트에 LDAPS 리스너가 열리고, 복제 설치에서는 `olcSyncrepl`이 `ldaps://`로 바뀝니다. 인증서는 Service 이름과 headless 이름(`*.<release>-ldapium-headless.<ns>.svc.<clusterDomain>`)을 모두 포함해야 합니다.

- 검증은 엄격합니다(`LDAPTLS_REQCERT=demand`). 알 수 없는 CA나 인증서에 없는 이름은 평문으로 낮아지지 않고 연결이 실패합니다.
- TLS 1.2 하한(`olcTLSProtocolMin: 3.3`)이 항상 적용되며 설정으로 낮출 수 없습니다.
- `e2e.yml`의 `tls` job이 단독·3노드 설치에서 엄격 검증, 만료·잘못된 이름·알 수 없는 CA 거부, TLS 1.2 하한과 cipher baseline 실제 적용, `ldaps://` 복제 수렴, 인증서 교체와 2단계 CA 교체를 확인합니다.

### 인증서 갱신

`slapd`는 기동 시점에만 키 자료를 읽으므로 갱신은 Secret 갱신과 재시작이 한 절차입니다.

```bash
kubectl -n <ns> create secret generic <tls-secret> \
  --from-file=tls.crt=new.crt --from-file=tls.key=new.key --from-file=ca.crt=ca.crt \
  --dry-run=client -o yaml | kubectl apply -f -
kubectl -n <ns> rollout restart statefulset/<fullname>
kubectl -n <ns> rollout status statefulset/<fullname>
```

`replicaCount > 1`이면 PodDisruptionBudget 아래 rolling restart로 LDAPS가 계속 응답합니다. 단일 replica는 pod 재시작 동안 중단되므로 작업 시간을 잡아야 합니다.

**CA 교체는 두 번의 회전입니다.** 먼저 기존 CA와 새 CA를 함께 담은 `ca.crt`를 배포하고 재시작해 모든 pod가 둘 다 신뢰하게 한 뒤, 새 CA로 발급한 leaf 인증서로 교체해 다시 재시작하고, 마지막에 기존 CA를 제거합니다. 한 번에 바꾸면 이미 재시작한 pod의 인증서를 아직 재시작하지 않은 pod가 신뢰하지 못해 복제가 끊깁니다.

## 백업

`backup.enabled=true`는 `ldapsearch`로 data tree와 `cn=config`를 네트워크 너머로 dump(`'*' '+'`로 `entryUUID`, `entryCSN` 등 운영 속성 포함)하고 gzip으로 압축해 별도 PVC에 저장하는 CronJob을 만듭니다. 실행 중인 서버가 `ReadWriteOnce` data PVC를 잡고 있어 다른 pod가 `slapcat`을 돌릴 수 없기 때문에 이 방식을 씁니다.

- 기본값: `backup.schedule: "0 2 * * *"`, `backup.retentionDays: 7`, `backup.persistence.size: 5Gi`, `concurrencyPolicy: Forbid`
- `backup.recordToDirectory: true`면 성공한 실행이 `cn=backup,ou=operations,<rootDN>`에 기록되어 UI가 LDAP 읽기만으로 "마지막 백업"을 보여 줍니다.
- TLS가 켜져 있으면 백업 Job도 `ldaps://`로 접속합니다.
- **replication은 백업이 아닙니다.** 잘못된 삭제도 수 초 안에 모든 replica로 전파됩니다.

Kubernetes 밖(`docker run`/Compose)에서는 같은 일을 스크립트로 합니다.

```bash
export LDAP_ADMIN_PASSWORD=...   # 또는 --password-file
./scripts/backup.sh -b dc=example,dc=org -o ./backups
./scripts/verify-backup.sh ./backups/manifest-<timestamp>.sha256
```

`backup.sh`는 SHA-256 manifest를 만들고, `verify-backup.sh`는 manifest나 파일이 없거나 checksum이 다르면 실패합니다.

## 복원

복원은 운영 속성을 보존하기 위해 `slapadd`로 **오프라인**에서, **빈** 볼륨에 합니다. `scripts/restore.sh`는 slapd를 시작하지도 LDAP에 접속하지도 않으며, `--confirm-offline` 없이는 실행되지 않습니다.

```bash
kubectl -n directory scale statefulset directory-ldapium --replicas=0
./scripts/restore.sh --backup-dir /path/to/backup \
  --target-config /etc/openldap/slapd.d --target-data /var/lib/openldap/data \
  --confirm-offline
```

chart README에는 throwaway pod에 PVC를 붙여 `slapadd -n 0`(config) → `slapadd -n 1`(data) → `.bootstrapped` 마커 재생성 → `chown 999:999` 순으로 진행하는 수동 절차도 있습니다.

**복제 설치 복원**: ordinal `-0`만 복원하면 나머지 peer가 삭제 이후 상태를 되돌려 보낼 수 있습니다. StatefulSet을 0으로 줄이고, `-0`을 제외한 모든 ordinal의 PVC를 삭제한 뒤 `-0`에 복원하고, `-0`만 올려 데이터를 확인한 다음 원래 replica 수로 늘립니다. 같은 백업을 모든 replica에 각각 `slapadd`하면 안 됩니다.

## RPO / RTO

- **RPO는 백업 주기입니다.** 기본 스케줄이면 최대 24시간이며, 더 짧게 하려면 스케줄을 줄여야 합니다. 단일 노드 장애의 RPO는 replication 지연에 해당합니다.
- **RTO**: `charts/ldapium/README.md`는 `backup-restore.yml`의 3노드 백업 → 잘못된 삭제 → 복원 → 재동기화 시나리오가 kind 클러스터, 항목 몇 개 규모에서 46초로 측정된다고 적습니다. 이는 하한(floor)이지 약속이 아니며, 실제로는 항목·인덱스 수에 비례하는 `slapadd` 시간이 지배하므로 자신의 데이터로 다시 측정해야 합니다.

## 업그레이드

- v0.3.1 → v0.3.2는 설정 변경 없이 이미지/chart 버전만 올리면 됩니다(CHANGELOG).
- 2.6.x 안의 패치 업그레이드와 같은 OpenLDAP의 chart 버전 상향은 제자리 업그레이드로 매 CI에서 검증됩니다. 2.5.x → 2.6.x와 이미지 다운그레이드는 검증되지 않았으므로 백업 복원으로 처리합니다.
- 사전 점검: 백업과 검증 → `helm upgrade --dry-run=client`로 이미지 확인 → `scripts/check-versions.sh` → 롤백할 revision 확인. 롤백은 `helm rollback <release>`입니다.

## 복제 운영 주의

- `ldap.lastBind.enabled`는 multi-provider에서 끄십시오. 분할 중의 bind 기록이 다른 노드의 비밀번호 변경을 되돌린 사례가 관찰되었습니다.
- 복제 지연과 발산은 `metrics.prometheusRule.enabled`가 만드는 `LDAPiumReplicationLag`, `LDAPiumContextCSNDivergence` 알림과 opt-in `replication.check.divergence.enabled`로 감시합니다.

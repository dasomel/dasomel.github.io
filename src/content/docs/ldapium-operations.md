---
title: 운영 및 백업/복구
description: TLS 인증서 갱신과 2단계 CA 교체, ldapsearch 기반 백업 CronJob과 검증·오프라인 복원, RPO/RTO, 업그레이드 런북.
project: ldapium
path: ldapium/operations
order: 1704
lastModified: 2026-12-28
---

# 운영 및 백업/복구

> 기준 버전: ldapium v0.4.1 (2026-12-28 릴리스, OpenLDAP 2.6.16) · 2026-12-28 확인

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

다중 provider에서는 이 rolling restart도 쓰기 중이면 항목을 잃을 수 있으므로(#545는 원인 하나만 0.4.1에서 수정, #536 미해결) 쓰기를 중지하고 진행한 뒤 [노드를 비교](/oss/ldapium/troubleshooting)합니다.

**CA 교체는 두 번의 회전입니다.** 먼저 기존 CA와 새 CA를 함께 담은 `ca.crt`를 배포하고 재시작해 모든 pod가 둘 다 신뢰하게 한 뒤, 새 CA로 발급한 leaf 인증서로 교체해 다시 재시작하고, 마지막에 기존 CA를 제거합니다. 한 번에 바꾸면 이미 재시작한 pod의 인증서를 아직 재시작하지 않은 pod가 신뢰하지 못해 복제가 끊깁니다.

## 백업

`backup.enabled=true`는 `ldapsearch`로 data tree와 `cn=config`를 네트워크 너머로 dump(`'*' '+'`로 `entryUUID`, `entryCSN` 등 운영 속성 포함)하고 gzip으로 압축해 별도 PVC에 저장하는 CronJob을 만듭니다. 실행 중인 서버가 `ReadWriteOnce` data PVC를 잡고 있어 다른 pod가 `slapcat`을 돌릴 수 없기 때문에 이 방식을 씁니다.

- 기본값: `backup.schedule: "0 2 * * *"`, `backup.retentionDays: 7`, `backup.persistence.size: 5Gi`, `concurrencyPolicy: Forbid`
- `backup.recordToDirectory: true`면 성공한 실행이 `cn=backup,ou=operations,<rootDN>`에 기록되어 UI가 LDAP 읽기만으로 "마지막 백업"을 보여 줍니다.
- TLS가 켜져 있으면 백업 Job도 `ldaps://`로 접속합니다.
- v0.4.0부터 백업 CronJob, `backup.sh`, 증거 내보내기의 파일은 **소유자 전용**입니다. 다른 uid로 복사하는 작업은 실패하며, 볼륨의 기존 파일은 권한이 그대로입니다.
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
# 아래 명령은 작업 장비가 아니라, -0의 config·data PVC와 백업 PVC를 마운트한
# 서버 이미지 컨테이너 안에서 실행(restore.sh와 verify-backup.sh를 함께 마운트)
/bin/bash /scripts/restore.sh --backup-dir /backup \
  --target-config /etc/openldap/slapd.d --target-data /var/lib/openldap/data \
  --confirm-offline
```

CI(`backup-restore.yml`)는 네트워크를 끊은 컨테이너에서 root로 같은 명령을 실행해 빈 볼륨 복원을 검증합니다. 대상 볼륨에 기존 데이터가 남아 있으면 복원을 거부합니다. **이때 `--force-empty`를 붙이면 대상 config·data를 모두 지우고 복원하므로**, slapd가 멈춰 있고 백업이 `verify-backup.sh`를 통과했는지 확인한 뒤에만 씁니다.

chart README에는 throwaway pod에 PVC를 붙여 `slapadd -n 0`(config) → `slapadd -n 1`(data) → `.bootstrapped` 마커 재생성 → `chown 999:999` 순으로 진행하는 수동 절차도 있습니다. v0.4.0부터는 복원한 데이터를 완료로 표시해야 합니다(`echo done > /var/lib/openldap/data/.first-sync`). `restore.sh`는 자동으로 하며, 표시 없이 남은 `pending`이면 노드가 데이터를 버립니다.

**복제 설치 복원**: ordinal `-0`만 복원하면 나머지 peer가 삭제 이후 상태를 되돌려 보낼 수 있습니다. StatefulSet을 0으로 줄이고, `-0`을 제외한 모든 ordinal의 PVC를 삭제한 뒤 `-0`에 복원하고, `-0`만 올려 데이터를 확인한 다음 원래 replica 수로 늘립니다. 나머지는 닫힌 상태로 `-0`에서 복사합니다(옛 이미지가 있으면 하나씩 늘리며 항목 수를 비교). 다른 ordinal의 PVC가 남은 채 `replicaCount: 1`로 빈 `-0`을 시작하면 복제가 꺼져 새 디렉터리를 만들고, 이후 늘리면 항목이 삭제됩니다. 같은 백업을 모든 replica에 각각 `slapadd`하면 안 됩니다.

## RPO / RTO

- **RPO는 백업 주기입니다.** 기본 스케줄이면 최대 24시간이며, 더 짧게 하려면 스케줄을 줄여야 합니다. 단일 노드 장애의 RPO는 replication 지연에 해당합니다.
- **RTO**: `charts/ldapium/README.md`는 `backup-restore.yml`의 3노드 백업 → 잘못된 삭제 → 복원 → 재동기화 시나리오가 kind 클러스터, 항목 몇 개 규모에서 46초로 측정된다고 적습니다. 이는 하한(floor)이지 약속이 아니며, 실제로는 항목·인덱스 수에 비례하는 `slapadd` 시간이 지배하므로 자신의 데이터로 다시 측정해야 합니다.

## 업그레이드

- v0.3.1 → v0.3.2와 v0.3.2 → v0.3.3은 설정 변경 없이 이미지/chart 버전만 올리면 됩니다(CHANGELOG). 버전별 조치는 [업그레이드](/oss/ldapium/upgrading)에 모아 두었습니다.
- **0.4.0 → 0.4.1**: 다중 provider는 모든 노드가 0.4.1이 될 때까지 쓰기를 멈추고 앞뒤로 노드를 비교합니다. 단독은 일반 사전 점검만 하면 됩니다([절차](/oss/ldapium/upgrading)).
- **0.3.3 이하 → 0.4.1은 조치가 필요합니다.** 다중 provider는 업그레이드 전에 세션 로그 이전(#524)이 필요하고, 모든 기존 볼륨은 self-service ACL 규칙을 교체해야 합니다. [7단계 절차](/oss/ldapium/upgrading)를 순서대로 따르십시오.
- 2.6.x 안의 패치 업그레이드와 같은 OpenLDAP의 chart 버전 상향은 제자리 업그레이드로 매 CI에서 검증됩니다. 2.5.x → 2.6.x와 이미지 다운그레이드는 검증되지 않았으므로 백업 복원으로 처리합니다.
- 사전 점검: 백업과 검증 → `helm upgrade --dry-run=client`로 이미지 확인 → `scripts/check-versions.sh` → 롤백할 revision 확인. 롤백은 `helm rollback <release>`입니다.

## 복제 운영 주의

- **재시작 전에 쓰기를 중지하십시오.** 쓰기 중 재시작은 항목을 조용히 잃거나(#545, 원인 하나만 0.4.1에서 수정) 삭제한 항목을 되살릴(#536) 수 있습니다(미해결). `LDAP_WRITE_TIMEOUT`을 넘겨 멈춘 consumer(#546), 삭제와 변경의 겹침(#548), 시계를 뒤로 돌린 노드의 쓰기 유실(#541), 재시작 중 부모 항목 이름 변경(#542)도 미해결입니다([문제 해결](/oss/ldapium/troubleshooting)).
- 새 다중 provider 클러스터는 마지막 노드가 뜬 뒤에야 쓸 수 있고, serverID 1은 peer를 기다립니다(#528). 새로 만들거나 재구축한 노드는 첫 복사가 끝날 때까지 닫혀 있습니다(#534). `helm install --wait`나 Ready가 아니라 base DN 검색으로 확인합니다.
- config 볼륨만 잃은 단독·serverID 1 노드는 data 볼륨의 데이터베이스를 지우지 않고 기동을 거부합니다(#528).
- v0.4.0은 `LDAPiumReplicationPeerMissing`, `LDAPiumReplicationPeerUnreachable` 알림을 추가했습니다. 분할 중에는 delta가 멈춰 지연·발산 알림이 조용할 수 있습니다.
- `ldap.lastBind.enabled`는 multi-provider에서 끄십시오. 분할 중의 bind 기록이 다른 노드의 비밀번호 변경을 되돌린 사례가 관찰되었습니다.
- 복제 지연과 발산은 `metrics.prometheusRule.enabled`가 만드는 `LDAPiumReplicationLag`, `LDAPiumContextCSNDivergence` 알림과 opt-in `replication.check.divergence.enabled`로 감시합니다.
- `replication.check.*` 점검 CronJob(발산 감지 포함)은 `replication.identity=dedicated`일 때만 렌더됩니다. `admin` 모드 클러스터는 알림 규칙으로 감시합니다.
- data 볼륨만 사라지고 config 볼륨이 남은 노드는 어느 모드에서도 기동을 거부하고(누락된 `olcDbDirectory`를 알림) 아무것도 만들지 않습니다. 그 노드의 data와 config PVC를 **둘 다** 지우고 빈 상태로 올리면 peer에서 다시 채워집니다.

## 잠긴 계정 해제

기본 password policy는 `pwdMaxFailure`(기본 5)번 연속 실패하면 `pwdAccountLockedTime`을 기록하고, 그 뒤로는 올바른 비밀번호도 `Invalid credentials (49)`로 거부합니다. 잠금은 `pwdLockoutDuration`(기본 900초) 뒤 풀립니다. 즉시 풀려면 관리 UI의 잠금 해제(`POST /api/users/unlock`)를 쓰거나, `pwdAccountLockedTime` **하나만** 삭제합니다.

```bash
# PWF: 관리자 비밀번호가 든 0600 파일 (-w 인자는 ps에 보임)
ldapmodify -x -H "ldapi://%2Fvar%2Flib%2Fopenldap%2Frun%2Fldapi" -D "$LDAP_ADMIN_DN" -y "$PWF" <<'EOF2'
dn: uid=alice,ou=people,dc=example,dc=org
changetype: modify
delete: pwdAccountLockedTime
EOF2
```

`pwdFailureTime`은 NO-USER-MODIFICATION이라 같은 modify에 넣으면 전체가 `Constraint violation (19)`로 거부되어 잠금이 풀리지 않습니다. 잠금과 해제 모두 replication으로 전파됩니다.

## 전용 복제 신원 전환 (opt-in, 부분 구현)

기본(`replication.identity: admin`)은 모든 노드가 공유 관리자 비밀번호로 replication bind를 합니다. `prepare`와 `dedicated`는 기존 multi-provider 클러스터를 읽기 전용 신원 `cn=replicator,<rootDN>`으로 옮깁니다. 프로젝트 문서는 이 모드를 "동작하지만 아직 지원하는 운영 모드는 아님"으로 표시하며, 복원된 클러스터와 Kubernetes 수락 경로는 검증되지 않았다고 적습니다.

| 모드 | 동작 |
|---|---|
| `admin` | 기존 동작 그대로 |
| `prepare` | 신원의 읽기 전용 ACL을 첫 `olcAccess`로, `olcLimits`를 설치하지만 replication은 여전히 관리자로. 신원 항목은 만들지 않음. 새 serverID 1 bootstrap은 거부(새 클러스터는 `admin`으로 시작) |
| `dedicated` | 모든 노드가 consumer로만 동작하며 검증된 LDAPS 위에서 `cn=replicator`로 bind. base DIT를 만들지 않으므로 빈 노드는 peer를 기다리며 비어 있음 |

전제 조건: 모든 peer 인증서를 검증하는 CA로 TLS 활성화(`tls.enabled`, `tls.existingSecret`, `tls.caFile`), `LDAP_TLS_MUTUAL_AUTH` 없음, `olcAuthzRegexp`/`olcAuthIDRewrite` 없음, `authzTo`/`authzFrom` 항목 없음, 관리자 DN이 예약 DN과 다름. 하나라도 어긋나면 이미지가 기동을 거부합니다. `dedicated`의 복제 비밀번호는 32자 이상, 서로 다른 문자 10개 이상, 관리자 비밀번호와 다른 인쇄 가능한 ASCII여야 하며, peer는 정확히 `ldaps://host[:port]` 형식이어야 합니다.

`admin`(기본)이나 `prepare`에서는 관리자·복제 비밀번호에 큰따옴표(`"`)를 쓰지 마십시오. 복제 설정에 잘못 기록됩니다(v0.4.1에 남아 있는 알려진 문제). v0.4.0부터 `authzTo`/`authzFrom`은 사용자가 쓸 수 없게 되었지만, 기존 볼륨은 [ACL 규칙 교체](/oss/ldapium/upgrading)가 필요합니다.

1. **prepare**: 모든 노드를 하나씩 `prepare`로 롤링합니다(복제 비밀번호는 넣지 않음).
2. **G1 설정 게이트**: 노드마다 `scripts/check-replication-identity.sh --configuration-only`가 `PASS`를 내야 합니다.
3. **ensure**: 살아 있는 노드에 `scripts/replication-identity.sh ensure --base <root> --admin-password-file ... --out <새 0600 파일>`을 한 번 실행하고, 결과 파일을 `replication.existingSecret`이 가리킬 Secret으로 저장합니다. chart는 이 Secret을 만들지 않습니다.
4. **G2 권한·전파 게이트**: `--identity-password-file --require-converged`로 모든 노드를 점검해 종료 코드 0을 확인합니다.
5. **dedicated**: `replication.identity=dedicated`와 `replication.existingSecret`을 설정하고 `replication.bindDN`은 비워 둡니다. 노드를 하나씩 재시작하며 `--dedicated` 점검을 다시 돌립니다. 자격 증명이 틀리면 크게 실패하지 않고 그 consumer가 rc 49로 멈춥니다.
6. **롤백**: `replication-identity.sh rollback-admin`이 게이트입니다(아무것도 바꾸지 않고, 모든 노드에 데이터가 있고 재동기화 중인 노드가 없으며 관리자 비밀번호가 모든 peer에서 유효할 때만 통과). 그 뒤 신원과 Secret을 함께 `admin`으로 되돌립니다. `dedicated`에서 바로 `prepare`로 갈 수는 없고, 빈 serverID 1을 `admin`으로 띄우면 새 디렉터리 트리를 만들어 버리므로 피합니다.

자격 증명 회전은 `rotate`, 회전 이전 백업을 복원한 뒤에는 `reconcile`을 씁니다. 명령별 옵션은 [운영 스크립트와 make 타깃](/oss/ldapium/operator-scripts)에 있습니다. `replication.existingSecret` 내용만 바꿔서는 pod가 재시작되지 않으므로, 새 자격 증명을 신원에 먼저 넣고 확인한 뒤 통제된 롤아웃을 합니다.

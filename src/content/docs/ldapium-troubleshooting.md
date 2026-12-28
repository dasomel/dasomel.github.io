---
title: 문제 해결
description: 증상별 ldapium 장애 대응. 서버 기동 거부 메시지, TLS, 복제, 백업·복원, UI 로그인과 SSO, API 오류, 머신 bearer 인증, Helm, 에어갭 설치.
project: ldapium
path: ldapium/troubleshooting
order: 1711
lastModified: 2026-12-28
---

# 문제 해결

> 기준 버전: ldapium v0.4.1 (2026-12-28 릴리스, OpenLDAP 2.6.16) · 2026-12-28 확인

저장소의 [docs/troubleshooting.md](https://github.com/dasomel/ldapium/blob/v0.4.1/docs/troubleshooting.md)를 증상 → 원인 → 조치 순으로 요약했습니다. 원문은 v0.4.1 릴리스 기준입니다. `<ns>`는 namespace, `<release>`는 Helm 릴리스 이름, `<fullname>`은 리소스 접두사(기본 `<release>-ldapium`)입니다.

## 복제 노드를 재시작하기 전에

**다중 provider 클러스터에서 다른 노드에 쓰기가 있는 동안 한 노드를 재시작하면, 확인 응답을 받은 항목이 한 노드 또는 전체에서 조용히 사라지거나([#545](https://github.com/dasomel/ldapium/issues/545)) 삭제한 항목이 되살아날 수 있습니다([#536](https://github.com/dasomel/ldapium/issues/536), 되살아난 계정은 그 노드에서 로그인됩니다). 완전한 수정은 없습니다.** `contextCSN`은 결국 같아지고 복제 알림도 울리지 않습니다. 재시작, crash, 업그레이드, drain, eviction 모두 해당하며 단일 노드 설치는 해당하지 않습니다. #545는 0.3.3에서 시험했고, #536이 0.3.3에 있다는 것은 코드에서 추정한 것입니다. 0.4.0을 포함한 이전 릴리스에는 수정이 없고, 0.4.1부터는 #545의 원인 하나를 막는 패치가 들어 있습니다(이슈는 열려 있음). 패치는 모든 노드에 적용돼야 하고, 이미 잃은 항목은 복구하지 않으며, #536은 다루지 않습니다. 더 오래된 볼륨에서 복원한 노드는 여전히 항목을 놓칠 수 있고, 두 가지 경우에는 패치 전에는 돌아오지 않던 삭제 항목이 돌아올 수 있으며, size limit이 있는 consumer는 error 4를 받을 수 있습니다([한계](https://github.com/dasomel/ldapium/blob/v0.4.1/docs/changes/issue-545/CHANGE.md#limits)). 0.4.1로 올리는 중에도 패치되지 않은 노드가 돌기 때문에 재시작 절차는 같습니다.

- 백업을 받아 검증하고 retention이 지우지 못하는 곳에 둡니다(파일에는 비밀번호 해시가 들어 있습니다).
- **쓰기를 중지합니다.** 애플리케이션, 동기화 작업, UI·API 사용자, password policy 상태를 쓰는 로그인(실패한 bind, `lastBind`)까지입니다. 이것이 유일한 실질 보호입니다.
- 노드 간 네트워크가 불안정할 때는 재시작하지 않고, 손으로 재시작할 때는 한 번에 하나씩 비교한 뒤 다음으로 넘어갑니다.
- 비교는 `v0.4.0` 이상 checkout의 `scripts/replication-sessionlog.sh check -n <ns> -r <release>`(Docker는 모든 노드에 `--container`)를 씁니다. 모든 노드에서 잃은 항목은 백업과 비교해야만 보입니다. 복구 명령은 [원문](https://github.com/dasomel/ldapium/blob/v0.4.1/docs/troubleshooting.md#repair)에 있습니다.

### v0.4.1의 미해결 문제

- [#545](https://github.com/dasomel/ldapium/issues/545): 다중 provider에서 다른 노드에 쓰는 중에 재시작하면 항목을 여전히 잃을 수 있습니다. 0.4.1은 원인 하나만 고쳤습니다. [#536](https://github.com/dasomel/ldapium/issues/536)(삭제 항목 부활)도 그대로입니다.
- [#557](https://github.com/dasomel/ldapium/issues/557): 세션 로그를 쓰는 경우, 따라잡는 중인 노드에서 한 삭제가 peer에 닿지 않을 수 있습니다. 세션 로그를 [제거](/oss/ldapium/upgrading)합니다.
- [#541](https://github.com/dasomel/ldapium/issues/541): serverID가 가장 낮은 노드의 시계를 뒤로 돌리면 그 노드의 새 쓰기가 peer에 닿지 않을 수 있고 `contextCSN`은 같게 보입니다. **모든 노드의 시계를 NTP로 동기화하십시오.** 노드 간 2초 차이만으로도 방금 다른 노드에서 바뀐 항목의 변경을 잃을 수 있습니다([요구 사항](https://github.com/dasomel/ldapium/blob/main/docs/ha-profile.md#required-synchronized-clocks)). 시계는 slew로 맞추고, 쓰기를 허용한 채 뒤로 step하지 않습니다. 이미 뒤로 돌아갔다면 쓰기를 중지하고 시계를 맞춘 뒤 노드를 재시작하기 **전에** 비교합니다. 복구와 쓰기 재개는 실제 시각이 모든 노드의 가장 새로운 `contextCSN`을 지난 뒤에 하고, 다시 비교해 차이가 없을 때만 쓰기를 허용합니다.
- [#542](https://github.com/dasomel/ldapium/issues/542): 노드가 재시작하는 동안 자식이 많은 부모 항목의 이름을 바꾸면 어떤 노드에서 자식이 빠질 수 있습니다. 피하고, 했다면 노드를 비교합니다.
- [#554](https://github.com/dasomel/ldapium/issues/554): 기동 중인 slapd를 멈추면 crash할 수 있습니다. 알려진 데이터 유실은 없습니다.
- [#546](https://github.com/dasomel/ldapium/issues/546): consumer가 `LDAP_WRITE_TIMEOUT`보다 오래 읽지 않으면(멈춤, CPU 고갈) 그 consumer나 provider를 재시작할 때까지 변경을 못 받을 수 있습니다. 스트레스 시험에서 발견되었습니다.
- [#548](https://github.com/dasomel/ldapium/issues/548): 한 노드에서 항목을 삭제하는 동안 다른 노드가 그 항목을 바꾸면 노드가 영영 다르게 남을 수 있습니다. 스트레스 시험에서 발견되었습니다.
- **LDAP 트랜잭션이 데이터를 손상시킬 수 있음**([#560](https://github.com/dasomel/ldapium/issues/560), 단독 설치 포함): RFC 5805 트랜잭션(예: `ldapmodify -E txn=commit`)이 실패하면, 이미 반영된 변경이 다른 노드에 남거나 `member`·`owner`·`manager` 참조가 지워지거나 바뀔 수 있습니다. `contextCSN`은 같고 알림도 없습니다. **0.4.1 이하에서는 트랜잭션을 쓰지 마십시오.** main은 트랜잭션 안의 변경을 결과 코드 53으로 거부하도록 바뀌었고 아직 릴리스되지 않았습니다. 일반 변경만 쓰는 클라이언트는 해당하지 않습니다.

  **트랜잭션을 쓴 적이 있다면 노드를 업그레이드·재시작·교체하기 전에 점검합니다.** 정상 사본이 트랜잭션을 받은 노드에만 남아 있을 수 있고, 그 노드를 교체하면 사라집니다.

  1. 모든 노드의 로그를 파일로 저장한 뒤 ` TXN `(`TXN START`, `TXN END`)을 찾습니다. 없다고 해서 쓰지 않았다는 증거는 아닙니다.
  2. 쓰기를 중지하고 모든 노드를 백업해 retention이 지우지 못하는 곳에 둡니다.
  3. 다중 provider는 노드를 비교하고 복구합니다. 이 경우에는 더 새로운 `entryCSN`을 기준으로 고르지 않습니다. 실패한 트랜잭션의 변경이 더 새롭기 때문입니다.
  4. 단독 설치를 포함한 모든 노드에서 없는 항목을 가리키는 그룹 참조를 찾습니다. 지워진 참조는 트랜잭션 이전 백업과 비교해야 보입니다. 명령은 [원문](https://github.com/dasomel/ldapium/blob/main/docs/troubleshooting.md#ldap-transactions)에 있습니다.

- **큰따옴표가 든 비밀번호**: 복제 신원이 `admin`(기본)이나 `prepare`인 다중 provider 클러스터에서 관리자·복제 비밀번호에 `"`가 있으면 복제 설정에 잘못 기록되어 노드가 사본을 못 받거나 기동하지 않습니다. `"` 없는 비밀번호를 씁니다. 0.3.3에도 있습니다.
- **첫 복사를 마친 노드가 닫힌 채 멈춤**([#552](https://github.com/dasomel/ldapium/issues/552), v0.4.0만, v0.4.1에서 해결, 드묾): 새로 만들거나 재구축한 노드가 계속 닫혀 있고 로그에 `first synchronisation complete`와 `starting slapd`가 둘 다 없으면 상태 파일을 읽습니다. 아직 0.4.0을 쓴다면 아래로 구분합니다.

  ```bash
  kubectl -n <ns> exec <pod> -- cat /var/lib/openldap/data/.first-sync
  ```

  - `done`이고 1분 뒤에도 닫혀 있음: 이 문제입니다. 컨테이너를 재시작하거나 pod를 삭제합니다. PVC는 지우지 않으며, 받은 사본은 유지됩니다.
  - `pending`: 아직 복사하거나 비교하는 중이고 로그 없이 오래 걸릴 수 있습니다. 재시작하면 복사를 처음부터 다시 하므로 재시작하지 않습니다.
  - 그 밖(`unknown`, 파일 없음): 이 문제가 아닙니다. 아래 로그별 증상을 봅니다.

v0.4.0에서 고쳐진 것은 세션 로그로 인한 변경 유실(#524, 단 기존 클러스터는 [이전](/oss/ldapium/upgrading)이 필요), 빈 serverID 1이 새 디렉터리를 만들던 문제(#528), 복사 중인 노드가 정상 항목을 지우게 하던 문제(#534), 종료 중 slapd crash(#539), 사라진 provider를 두 시간 동안 알아채지 못하던 문제(#526의 일부)입니다. v0.4.1에서 고쳐진 것은 따라잡는 중인 노드가 보내지 않은 항목까지 peer가 받았다고 여기게 하던 문제(#545의 원인 하나)와 첫 복사를 마친 노드가 닫힌 채 멈추던 문제(#552)입니다.

## 먼저 확인할 것

```bash
kubectl -n <ns> get pods -l app.kubernetes.io/name=ldapium -o wide
kubectl -n <ns> logs <fullname>-0 -c openldap --previous   # crash loop의 종료 이유
kubectl -n <ns> logs deploy/<fullname>-ui -c ui              # UI 기동 거부와 요청 로그
helm test <release> --namespace <ns> --logs                  # 디렉터리 종단 점검
```

- 이미지의 기동 거부는 slapd를 띄우기 전에 `[entrypoint] ERROR: <이유>`를 찍고 종료 코드 1로 끝납니다.
- `helm test`는 임시 항목 쓰기·삭제, `memberof`·`unique` overlay 로드, 모든 pod로의 복제 도달을 확인합니다. 실패한 test pod는 로그를 보라고 남겨 둡니다.
- 이슈에 첨부할 상태 스냅샷은 `scripts/export-incident-evidence.sh`로 만듭니다.

## 서버 기동 거부

entrypoint는 볼륨을 건드리기 전에 환경 변수를 모두 검증하므로, 잘못된 설정은 대개 `ERROR:` 한 줄과 crash loop로 드러납니다. 변수 설명은 [설정 레퍼런스](/oss/ldapium/configuration)에 있습니다.

| 로그(요약) | 원인 | 조치 |
|---|---|---|
| `LDAP_ADMIN_DN must sit under LDAP_ROOT_DN ... escape the commas` | `helm --set`이 DN을 쉼표에서 쪼갬 | 쉼표를 `\,`로 escape하거나 values 파일 사용 |
| `LDAP_REPLICATION_ENABLED requires an explicit shared LDAP_ADMIN_PASSWORD` | 복제인데 관리자 비밀번호 미지정 | 모든 노드에 같은 비밀번호 지정 |
| `existing LDAP configuration requires its original admin password` | 기존 config 볼륨에 비밀번호 없음 | 원래 비밀번호 지정 |
| `LDAP_ACCESSLOG_OPS contains extended or all` | Password Modify 시 accesslog가 slapd를 중단시킴(#398) | `writes reads bind` 사용 |
| `LDAP_SERVER_ID (N) exceeds the number of entries in LDAP_REPLICATION_PEERS (M)` | serverID는 peer 목록에서 자기 위치 | 자신을 포함한 전체 노드를 ordinal 순으로 나열 |
| `... is non-empty but unmarked` | 수동 복원 중 bootstrap 마커가 지워짐 | chart README 복원 절차대로 마커 재생성 |
| `the configuration volume (...) is kept but the database directory ... is missing` | data 볼륨만 사라짐(#387) | 그 ordinal의 data·config PVC를 **둘 다** 삭제 후 peer에서 재동기화, 단독이면 복원 |
| `already holds a database but /etc/openldap/slapd.d is empty` | 단독·serverID 1이 config 볼륨만 잃음(#528). 아무것도 바뀌지 않음 | **data 볼륨을 지우지 말고** 먼저 복사. 다른 노드에 디렉터리가 있으면 건수를 확인한 뒤 이 노드의 두 볼륨을 삭제, 없으면 [원문 복구](https://github.com/dasomel/ldapium/blob/v0.4.1/docs/troubleshooting.md#a-database-without-its-configuration) 절차 |
| `holds files but no database (data.mdb)` | 데이터베이스(또는 `accesslog`) 디렉터리에 파일은 있고 `data.mdb`가 없음 | 지목된 파일을 볼륨 밖으로 옮김(`lock.mdb`만 있으면 삭제 가능). `.bootstrapping` 파일이 있는 동안에는 파일을 복사해 넣지 않음 |

`ERROR:` 없이 나타나는 경우도 있습니다.

- **기존 볼륨에서 설정이 먹지 않음.** TLS, `LDAP_SIZE_LIMIT`, `LDAP_PASSWORD_HASH`, password policy, `LDAP_DB_MAX_SIZE`, 감사·accesslog 설정은 bootstrap 때만 기록됩니다. 이후에는 `cn=config`를 직접 고쳐야 합니다.
- **구버전 이미지로 롤백 후 `lt_dlopen(/usr/lib/openldap/ppm.so) failed`.** 신버전 이미지에서 `ldap.modules.ppmEnabled=false`(opt-in 모듈도 모두 끔)로 한 번 재시작한 뒤 롤백하거나 백업을 복원합니다.
- **쓰기가 실패하기 시작함.** `LDAPiumMDBUsageHigh`가 map 크기 80%에서 울립니다. `ldap.dbMaxSize`는 재시작해야 늘어납니다.

## TLS

- **handshake 실패.** 검증이 엄격(`LDAPTLS_REQCERT=demand`)해 알 수 없는 CA, 만료, 인증서에 없는 이름은 평문으로 낮아지지 않고 거부됩니다. Service 이름과 headless 이름(`*.<fullname>-headless.<ns>.svc.<clusterDomain>`)이 모두 있어야 합니다. `openssl x509 -in tls.crt -noout -subject -ext subjectAltName -dates`로 확인합니다.
- **기존 설치에 `tls.enabled=true`를 줬는데 변화 없음.** TLS 설정도 bootstrap 전용입니다. 새 볼륨으로 시작하거나 `olcTLS*`를 직접 고칩니다.
- **갱신한 인증서가 반영되지 않음.** slapd는 기동 시에만 키를 읽으므로 `rollout restart`가 필요합니다. CA를 한 번에 바꾸면 복제가 끊기니 [운영 및 백업/복구](/oss/ldapium/operations)의 2단계 교체를 따릅니다.
- **`ldap.hardening.requireTls`로 렌더 거부.** TLS를 먼저 켜야 하고, `metrics.enabled`와는 함께 쓸 수 없습니다(exporter가 평문 `ldap://127.0.0.1:389`로 붙음).
- **인증서 만료 알림이 없음.** `LDAPiumTLSCertificateExpiringSoon`은 `tlsCertificateExpirationExpr`을 지정해야 렌더됩니다.

## 복제

- **consumer가 `rc 49`로 조용히 멈춤.** 기본 admin 신원에서 복제 비밀번호가 관리자 비밀번호와 다를 때입니다. `WARNING: LDAP_REPLICATION_PASSWORD differs from the admin password ...`가 남지만 기동은 합니다. `dedicated` 신원이면 `cn=replicator` 비밀번호와 Secret이 어긋난 경우로, `scripts/replication-identity.sh reconcile`을 씁니다.
- **`LDAPiumReplicationLag`(30초) / `LDAPiumContextCSNDivergence`(300초).** TLS 불일치, DNS, 디스크, 시계, 네트워크 분할을 의심합니다. 노드마다 `ldapsearch -b <root DN> -s base contextCSN`을 비교하고, 원인을 고친 뒤, 쓰기를 중지하고 뒤처진 pod를 재시작한 다음 노드를 비교합니다.
- **같은 항목이 provider마다 다른데 알림이 없음.** 같은 항목을 밀리초 차이로 두 provider에 쓰면 OpenLDAP 2.6.15/2.6.16 원본의 syncrepl 결함(ITS#10664)으로 한쪽에 잘못된 항목이 남을 수 있고, `contextCSN`은 같아 보입니다. v0.3.0부터 이미지의 기본 빌드에 이를 고치는 패치가 들어 있습니다(삭제와 변경이 겹치는 #548은 별개이며 미해결). 로그의 `be_modify <dn> (122)`가 단서이며, 더 뒤의 `entryCSN`을 가진 쪽 기준으로 항목을 다시 써야 수렴합니다. 주기 감시는 `replication.check.divergence.enabled`입니다.
- **다른 노드에서 바꾼 비밀번호나 잠금이 되돌아감.** `ldap.lastBind.enabled`의 `pwdLastSuccess` 기록이 last-write-wins로 이길 수 있습니다. multi-provider에서는 끕니다.
- **복제 점검 CronJob이 렌더되지 않음.** `replication.identity=dedicated`와 `replication.check.image.repository`(python3 포함 파생 이미지)가 필요합니다. Job 종료 코드 1은 결함, 2는 판정 불가(노드 접근 불가 등)입니다.
- **재시작한 provider에서 아무것도 안 받고 오류도 없음.** 연결이 half-open인 상태입니다(#526). v0.4.0부터 `olcSyncrepl`에 `keepalive=10:3:5`를 넣어 약 25초 뒤 다시 연결합니다. 이전 릴리스는 약 2시간을 기다리므로, 네트워크가 안정된 때 consumer를 재시작하고 DN 목록을 비교한 뒤 업그레이드합니다. 커널은 응답하는 멈춘 provider는 감지하지 못합니다.
- **`LDAPiumReplicationPeerMissing`.** 이 provider에는 쓰기가 있는데 특정 peer가 그것을 받은 적이 없습니다(또는 peer가 불통일 때 exporter가 재시작). `contextCSN`, peer의 syncrepl 오류, `metrics` 컨테이너의 `dial failed`를 봅니다. TLS에서는 SAN 없는 peer 인증서도 원인입니다.
- **`LDAPiumReplicationPeerUnreachable`.** exporter가 계속 접속·bind에 실패합니다(분할, peer 다운, 신뢰하지 않는 인증서, 비밀번호 거부). delta는 마지막 값에 멈추므로 지연 알림은 조용할 수 있습니다. 복구 후 양쪽에 쓰기가 있었다면 `contextCSN`만 믿지 말고 노드를 비교합니다.
- **`contextCSN`은 같은데 재시작했던 provider에 변경이 없음.** 0.3.3 이하가 만든 세션 로그 때문입니다(#524). `scripts/replication-sessionlog.sh status`와 `check`로 확인하고 [이전 절차](/oss/ldapium/upgrading)를 따릅니다. 한 노드에서만 속성을 지우지 마십시오.
- **새 노드가 `session log: cannot tell what these peers use` 또는 `session log: not asking ...`로 종료.** peer와 다를 수 있는 설정을 추측하지 않습니다. `helm upgrade`나 rolling restart를 하지 말고 [원문 절차](https://github.com/dasomel/ldapium/blob/v0.4.1/docs/upgrading.md#a-node-that-refuses-to-start)를 따릅니다.
- **pod 0은 Ready인데 모든 bind가 `49`, 로그가 `WAITING: not creating a new directory`.** serverID 1이 빈 볼륨이고 모든 peer가 비어 있다고 확인되지 않았습니다(#528). 로그에 나온 peer를 띄우거나(새 설치에서는 모든 pod가 뜰 때까지 정상) 비밀번호·`ldaps://`·peer 목록을 고칩니다. 데이터를 가진 노드가 없는 새 클러스터에 한해 컨테이너 안에서 `touch /var/lib/openldap/run/confirm-new-cluster`를 한 번 실행합니다.
- **노드가 아무것도 서비스하지 않고 `first synchronisation` 또는 `WAITING: ... closed`.** 첫 복사 중입니다(#534). 그동안 사용자 bind는 `49`, 쓰기는 `53`이며 peer 로그에도 거부가 남습니다. 0.4.0에서 사본을 다 받고도 닫혀 있다면 위의 #552를 확인합니다. `these peers did not answer`면 peer를 띄우고, `the copy does not match its peers`면 DN 목록을 비교해 부족한 노드를 다시 만듭니다. peer를 영영 잃은 경우에만 `confirm-first-sync`를 쓰며, 그 peer만 가진 변경은 잃습니다. 닫힌 pod가 rolling update를 막으면 `helm upgrade`(또는 `helm rollback`) 후 그 pod를 삭제합니다([원문](https://github.com/dasomel/ldapium/blob/v0.4.1/docs/troubleshooting.md#an-unfinished-first-synchronisation)).
- **옛 이미지가 섞인 상태에서 빈 노드 추가.** 데이터를 가진 노드를 먼저 올리고 빈 노드는 하나씩 추가하면서 항목 수를 비교합니다.

## 백업과 복원

- **다른 사용자로 백업 파일을 못 읽음.** v0.4.0부터 `backup.sh`, 증거 내보내기, 백업 CronJob의 파일은 소유자 전용입니다. 같은 사용자나 root로 읽습니다.
- **백업 확인.** 정상 Job 로그는 `wrote manifest-<ts>.sha256 and verified both dumps against it`으로 끝납니다. 파일은 `scripts/verify-backup.sh <dir>/manifest-<ts>.sha256`으로 검증합니다. 즉시 실행은 `kubectl -n <ns> create job --from=cronjob/<fullname>-backup preflight-backup`입니다.
- **`LDAPiumBackupFailed`/`LDAPiumBackupStale`이 울리지 않음.** 두 규칙 모두 kube-state-metrics가 있어야 동작합니다.
- **새 chart의 백업 설정이 꺼져 있음.** `--reuse-values`는 새 키를 빈 값으로 보냅니다. 전체 values 파일로 업그레이드합니다.
- **복제 설치 복원이 되돌아감.** `-0`만 복원하면 다른 replica가 이깁니다. 0으로 줄이고 `-0` 외 PVC를 지운 뒤 `-0`만 복원·확인하고 늘립니다. 다른 ordinal의 PVC가 남은 채 `replicaCount: 1`로 빈 `-0`을 시작하지 마십시오(복제가 꺼져 새 디렉터리를 만듭니다). 손으로 `slapadd`했다면 `echo done > .first-sync`가 필요합니다(`restore.sh`는 자동).
- **`scripts/restore.sh` 거부.** `--confirm-offline is required`는 slapd를 멈추고 옵션을 주라는 뜻이고, `target config/data is not empty`는 빈 디렉터리에 복원하라는 뜻입니다(`--force-empty`는 오프라인 확인 뒤에만). `backup manifest not found`면 `--backup-dir`나 `--manifest`를 확인합니다.

## UI 로그인과 SSO

- **UI가 기동하지 않음.** 로그가 거부한 변수를 알려 줍니다. 흔한 것은 32바이트 미만 `SESSION_SECRET`, 권한이 느슨한 비밀 파일 경로, 잘못된 `UI_BASE_PATH`입니다.
- **Ready인데 동작하지 않음.** readiness probe는 LDAP에 접속하지 않습니다. `GET /api/health/ldap`(200/503)로 확인합니다.
- **uid 로그인만 실패.** uid → DN 변환이 익명 검색이라 익명 접근을 막으면 실패합니다. 전체 DN으로 로그인하거나 익명 검색을 허용합니다.
- **여러 사용자가 동시에 429 `login_rate_limited`.** 제한이 IP 단위라, `UI_TRUSTED_PROXIES`에 없는 프록시 뒤에서는 모두가 한도를 나눠 씁니다.
- **저장 시 403 `origin_mismatch`.** 프록시가 `Host`를 보존하고 `X-Forwarded-Proto: https`를 보내야 합니다. 끄는 옵션은 없습니다.
- **`/login?sso_error=not_authorized`.** Keycloak 사용자에게 `SSO_ADMIN_ROLE`(기본 `ldap-admin`)이 없습니다. `directory_account_not_found`는 `preferred_username`이 LDAP `uid` 하나로 풀리지 않은 경우입니다.
- **`UI_BASE_PATH` 설정 후 404.** 프록시가 접두사를 제거하면 안 되고, IdP redirect URI에도 접두사를 넣습니다.

## API 오류와 머신 인증

`/api` 오류 봉투의 `requestId`로 UI 로그를 찾습니다. 412 `revision_conflict`는 다시 읽고 새 `etag`로 재시도, 422 `size_limit_exceeded`는 `q`로 좁히거나 `ldap.limits.pagedTotal` 설정, 409 `backup_busy`는 진행 중인 백업이 끝나길 기다립니다. 전체 코드는 [관리 UI와 HTTP API](/oss/ldapium/management-ui)에 있습니다.

머신 bearer 인증은 기본 꺼짐입니다([머신 bearer 인증](/oss/ldapium/machine-auth)). 켠 뒤 UI가 뜨지 않으면 대개 `UI_TRUSTED_PROXIES`가 기본값 `private`이거나 `MACHINE_OIDC_AUDIENCE`가 `account`인 경우입니다.

| 증상 | 원인과 조치 |
|---|---|
| 모든 호출이 401 `token_invalid` | audience mapper 누락, issuer URL 불일치(끝의 `/` 포함), `MACHINE_ALLOWED_CLIENTS` 누락. 감사 로그의 `reason` 확인 |
| 쓰기가 403 `scope_denied` | 머신 쓰기 스위치가 기본 꺼짐. 의도한 동작 |
| 503(`Retry-After`) | issuer의 JWKS/discovery 불통이나 머신 LDAP bind 실패. 쿠키 로그인은 영향 없음 |
| 비활성화한 클라이언트 토큰이 계속 통함 | 발급된 토큰은 만료까지 유효. `MACHINE_ALLOWED_CLIENTS`에서 빼고 모든 UI replica를 교체 |

## Helm과 에어갭

| 증상 | 조치 |
|---|---|
| `cannot generate the admin password in an offline render` | `helm template`, ArgoCD, `--dry-run=client`, 새 namespace에서는 `auth.existingSecret`이나 `auth.adminPassword` 지정 |
| `admin Secret not found on upgrade` | Secret을 복구하거나 **원래** 비밀번호 지정 |
| `backup.enabled=true`에서 `helm install --wait`가 멈춤 | 백업 PVC가 첫 실행 전까지 `Pending`. StatefulSet `rollout status`로 대기 |
| 다른 릴리스 이름으로 재설치 후 비밀번호 불일치 | 남은 Secret은 이전 릴리스 것. 원래 비밀번호 지정 |

**실패한 업그레이드 후 `helm rollback --wait`가 시간 초과**되면, `OrderedReady` 때문에 잘못된 이미지로 뜬 pod를 지워 줘야 합니다.

```bash
helm rollback <release> -n <ns> --timeout 5m
kubectl -n <ns> delete pod <잘못된-이미지로-남은-pod> --wait=false
kubectl -n <ns> rollout status statefulset/<fullname> --timeout=5m
```

에어갭에서는 `scripts/offline-install.sh --verify-only`가 실패한 번들을 설치하지 말고, 설치 후 이미지 오류가 나면 런타임 도구(`ctr -n k8s.io images import` 등)로 archive를 로드합니다. `imagePullPolicy=Never`라 pull로 넘어가지 않습니다. 자세한 절차는 [에어갭 배포 가이드](/oss/ldapium/air-gap)에 있습니다.

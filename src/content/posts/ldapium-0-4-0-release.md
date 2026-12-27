---
title: "ldapium 0.4.1 릴리스: 0.4.0의 보안·데이터 안전 변경과 후속 수정"
description: "0.3.3 이하에서 올릴 때는 조치가 필요합니다. 0.4.1에서 고친 것, 0.4.0의 큰 변경, 업그레이드 순서, 설치 방법과 아직 고치지 못한 문제를 정리했습니다"
pubDate: 2026-12-28
tags: ["ldapium", "Release", "OpenLDAP", "LDAP", "Kubernetes", "Security", "Open Source"]
projects: ["ldapium"]
featured: false
draft: true
---

[ldapium 0.4.1](https://github.com/dasomel/ldapium/releases/tag/v0.4.1)을 릴리스했습니다. [0.4.0](https://github.com/dasomel/ldapium/releases/tag/v0.4.0)의 보안·데이터 안전 변경 위에 데이터 안전·보안 패치를 더한 릴리스입니다. 새 설정은 없고 OpenLDAP 버전(`appVersion`)은 `2.6.16` 그대로입니다.

ldapium은 OpenLDAP을 서버 이미지, 선택형 Web UI, Helm chart로 묶어 배포하고 운영하기 위한 프로젝트입니다.

> **업데이트 전에 확인하세요.** 0.3.3 이하에서 올릴 때는 **조치가 필요합니다.** 이미지만 바꾸면 일부 문제가 그대로 남습니다. 0.4.0 다중 provider 클러스터는 롤아웃 내내 쓰기를 멈춰야 합니다. 0.4.0 단독 설치는 따로 할 일이 없습니다.

## 0.4.1에서 고친 것

- **따라잡는 중인 노드가 보내지 않은 항목까지 peer가 받았다고 여기게 하던 문제.** 확인 응답을 받은 항목이 조용히 사라지는 원인 하나([#545](https://github.com/dasomel/ldapium/issues/545), 이슈는 열려 있음)였습니다. 이미지에 세 번째 OpenLDAP 패치를 추가했고, 모든 노드에 적용돼야 합니다. 이미 잃은 항목은 복구하지 않으며, 한계는 [변경 기록](https://github.com/dasomel/ldapium/blob/v0.4.1/docs/changes/issue-545/CHANGE.md#limits)에 있습니다.
- **새로 만들거나 재구축한 노드가 첫 복사를 마치고도 닫힌 채 멈추던 문제**([#552](https://github.com/dasomel/ldapium/issues/552), 0.4.0에 영향).
- **보안**: 두 이미지의 Debian `trixie-slim` base를 재고정해 glibc(CVE-2026-136270), zstd(CVE-2026-124851), shadow(CVE-2026-150246) 수정을 반영했습니다. ldapium에서 도달 가능한 것으로 알려진 것은 없습니다. 의존성과 base 이미지의 보안 업데이트는 이제 7일을 기다리지 않습니다.

## 0.4.0의 큰 변경

**데이터 안전**

- **세션 로그로 인한 변경 유실(#524)**: 0.3.3까지의 설정에서는 내려갔던 provider가 변경을 영구히 놓칠 수 있었고, `contextCSN`은 같고 알림도 없었습니다. **기존 다중 provider 클러스터는 직접 이전해야 합니다.** 업그레이드는 저장된 설정을 바꾸지 않습니다. 단일 replica는 해당하지 않습니다.
- **새 디렉터리 생성 조건(#528)**: serverID 1은 모든 peer가 비어 있다고 확인될 때만 디렉터리를 만듭니다. 새 클러스터는 마지막 노드가 뜬 뒤에야 쓸 수 있습니다.
- **config 볼륨을 잃어도 데이터베이스를 지우지 않습니다(#528).**
- **첫 복사 중인 노드는 닫혀 있습니다(#534)**: 복사가 끝났다고 확인되기 전에는 클라이언트 작업을 받지 않고 아무에게도 복제하지 않습니다.

**보안**

- 사용자가 자기 `uidNumber`, `gidNumber`, `homeDirectory`, `loginShell`, shadow 만료 속성, `authzTo`/`authzFrom`을 쓰지 못합니다. LDAP을 통한 self-service `chsh`는 더 이상 동작하지 않습니다. 기존 볼륨은 아래 6단계를 해야 적용됩니다.
- 여러 운영 스크립트가 LDAP 비밀번호를 명령줄에 올리지 않습니다. 백업 파일은 소유자 전용으로 만듭니다.
- 복제 비밀번호에 큰따옴표나 비 ASCII 문자가 있으면 `detect-config-drift.sh`와 `export-incident-evidence.sh` 출력에 일부 또는 전체가 남을 수 있었습니다. 기준선을 새로 만들고, 이전 버전의 증거 파일은 공유 전에 확인하세요.

**그 밖의 수정**

- 종료 중 slapd가 crash할 수 있던 문제(#539)를 고쳤습니다.
- 복제 peer를 감시하는 알림 두 개를 추가했고, 연결이 끊긴 provider를 약 2시간이 아니라 약 25초 뒤 다시 연결합니다(멈춘 provider는 감지하지 못합니다).

## 업그레이드 순서

아래는 요약입니다. 전체 명령은 [업그레이드 문서](/oss/ldapium/upgrading)를 따르세요.

### 0.3.3 이하에서

대상 버전을 0.4.1로 하고 7단계를 모두 수행합니다. **순서를 바꾸지 마세요.** 세션 로그는 어떤 노드든 재시작하기 *전에* 걷어내야 합니다.

1. 백업을 받고 검증합니다.
2. 다중 provider: 쓰기를 중지하고 모든 노드의 항목을 비교합니다. 5단계가 끝날 때까지 쓰기를 계속 중지합니다.
3. 다중 provider: 업그레이드 **전에** `v0.4.0` 또는 `v0.4.1` checkout의 스크립트로 세션 로그를 걷어냅니다(#524).
4. 복제 신원이 `prepare`나 `dedicated`라면: 6단계를 지금 먼저 하고, 예상하지 않은 `authzTo`/`authzFrom` 값을 삭제합니다. 노드가 재시작하기 전에 해야 합니다.
5. 업그레이드한 뒤 노드를 다시 비교합니다.
6. 단일 노드를 포함한 모든 기존 볼륨: 모든 노드의 self-service ACL 규칙을 교체하고 저장된 값을 검토합니다. 하지 않으면 이전 권한이 남습니다.
7. 백업·증거 파일은 이제 소유자만 읽을 수 있습니다. 다른 사용자로 읽는 작업이 있는지 확인합니다.

### 0.4.0에서

단일 노드 설치는 일반 사전 점검 외에 할 일이 없습니다. 다중 provider는 업그레이드 중에도 패치되지 않은 노드가 돌기 때문에 다음 순서를 따릅니다.

1. 백업을 받아 보존 정책이 지우지 못하는 곳에 둡니다.
2. 쓰기(비밀번호 정책 상태를 기록하는 로그인 포함)를 중지합니다.
3. 노드 사이 네트워크가 정상인지 확인합니다.
4. 노드를 비교하고 차이가 있으면 먼저 복구합니다.
5. 업그레이드합니다. 모든 노드가 0.4.1이 될 때까지 쓰기를 중지합니다.
6. 노드를 다시 비교한 뒤 쓰기를 허용합니다.

## 설치

새로 설치할 때의 예입니다. **기존 설치는 이 명령이 아니라 업그레이드 문서를 따르세요.**

```bash
printf 'auth:\n  adminPassword: "%s"\n' "$(openssl rand -base64 24)" |
helm install directory oci://ghcr.io/dasomel/charts/ldapium \
  --version 0.4.1 \
  --namespace directory --create-namespace \
  --set 'ldap.rootDN=dc=example\,dc=org' \
  -f -

helm test directory --namespace directory --logs
```

## 알려진 제약

**0.4.1에도 고치지 못한 문제가 있습니다.**

- 다중 provider에서 다른 노드에 쓰기가 있는 동안 한 노드를 재시작하면, 확인 응답을 받은 항목이 조용히 사라지거나([#545](https://github.com/dasomel/ldapium/issues/545), 원인 하나만 수정) 삭제한 항목이 되살아날 수 있습니다([#536](https://github.com/dasomel/ldapium/issues/536)). `contextCSN`은 같아지고 알림도 없습니다. 재시작 전에는 쓰기를 중지하세요([문제 해결](/oss/ldapium/troubleshooting)).
- 세션 로그를 쓰면 따라잡는 중인 노드의 삭제가 peer에 닿지 않을 수 있습니다([#557](https://github.com/dasomel/ldapium/issues/557)). 세션 로그를 제거하세요.
- serverID가 가장 낮은 노드의 시계를 뒤로 돌리면 그 노드의 새 쓰기가 peer에 닿지 않을 수 있습니다([#541](https://github.com/dasomel/ldapium/issues/541)). 시계를 뒤로 step하지 마세요.
- 노드가 재시작하는 동안 자식이 많은 부모 항목의 이름을 바꾸면 자식이 빠질 수 있습니다([#542](https://github.com/dasomel/ldapium/issues/542)).
- 기동 중인 slapd를 멈추면 crash할 수 있습니다([#554](https://github.com/dasomel/ldapium/issues/554)). 알려진 데이터 유실은 없습니다.
- `LDAP_WRITE_TIMEOUT`보다 오래 읽지 않은 consumer는 그 consumer나 provider를 재시작할 때까지 변경을 못 받을 수 있습니다([#546](https://github.com/dasomel/ldapium/issues/546)).
- 한 노드에서 항목을 삭제하는 동안 다른 노드가 그 항목을 바꾸면 노드가 영영 다르게 남을 수 있습니다([#548](https://github.com/dasomel/ldapium/issues/548)).
- 복제 신원이 `admin`(기본)이나 `prepare`일 때 관리자·복제 비밀번호에 `"`가 있으면 노드가 사본을 못 받거나 기동하지 않습니다. `"` 없는 비밀번호를 쓰세요.

문제가 있으면 [GitHub Issues](https://github.com/dasomel/ldapium/issues)에 남겨 주세요. 전체 변경 내역은 [CHANGELOG](https://github.com/dasomel/ldapium/blob/v0.4.1/CHANGELOG.md)에 있습니다.

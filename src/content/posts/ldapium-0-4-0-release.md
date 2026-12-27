---
title: "ldapium 0.4.0 릴리스: 보안·데이터 안전 릴리스"
description: "0.3.3에서 올릴 때는 조치가 필요합니다. 업그레이드 순서, 달라진 점, 설치 방법과 아직 고치지 못한 문제를 정리했습니다"
pubDate: 2026-12-28
tags: ["ldapium", "Release", "OpenLDAP", "LDAP", "Kubernetes", "Security", "Open Source"]
projects: ["ldapium"]
featured: false
draft: true
---

[ldapium 0.4.0](https://github.com/dasomel/ldapium/releases/tag/v0.4.0)을 릴리스했습니다. 보안과 데이터 안전에 관한 릴리스입니다. OpenLDAP 버전(`appVersion`)은 `2.6.16` 그대로입니다.

ldapium은 OpenLDAP을 서버 이미지, 선택형 Web UI, Helm chart로 묶어 배포하고 운영하기 위한 프로젝트입니다.

> **업데이트 전에 확인하세요.** 0.3.3에서 올릴 때는 **조치가 필요합니다.** 이미지만 바꾸면 일부 문제가 그대로 남습니다. 0.x라서 호환이 깨지는 동작 변화도 있습니다.

## 업그레이드 순서

**순서를 바꾸지 마세요.** 세션 로그는 어떤 노드든 재시작하기 *전에* 걷어내야 합니다. 아래는 요약입니다. 전체 명령은 [업그레이드 문서](/oss/ldapium/upgrading)를 따르세요.

1. 백업을 받고 검증합니다.
2. 다중 provider: 쓰기를 중지하고 모든 노드의 항목을 비교합니다. 5단계가 끝날 때까지 쓰기를 계속 중지합니다.
3. 다중 provider: 업그레이드 **전에** 세션 로그를 걷어냅니다(#524).
4. 복제 신원이 `prepare`나 `dedicated`라면: 6단계를 지금 먼저 하고, 예상하지 않은 `authzTo`/`authzFrom` 값을 삭제합니다. 노드가 재시작하기 전에 해야 합니다.
5. 업그레이드한 뒤 노드를 다시 비교합니다.
6. 단일 노드를 포함한 모든 기존 볼륨: 모든 노드의 self-service ACL 규칙을 교체하고 저장된 값을 검토합니다. 하지 않으면 이전 권한이 남습니다.
7. 백업·증거 파일은 이제 소유자만 읽을 수 있습니다. 다른 사용자로 읽는 작업이 있는지 확인합니다.

## 달라진 점

**데이터 안전**

- **세션 로그로 인한 변경 유실(#524)**: 0.3.3까지의 설정에서는 내려갔던 provider가 변경을 영구히 놓칠 수 있었고, `contextCSN`은 같고 알림도 없었습니다. **기존 다중 provider 클러스터는 직접 이전해야 합니다.** 업그레이드는 저장된 설정을 바꾸지 않습니다. 단일 replica는 해당하지 않습니다.
- **새 디렉터리 생성 조건(#528)**: serverID 1은 모든 peer가 비어 있다고 확인될 때만 디렉터리를 만듭니다. 새 클러스터는 마지막 노드가 뜬 뒤에야 쓸 수 있습니다.
- **config 볼륨을 잃어도 데이터베이스를 지우지 않습니다(#528).**
- **첫 복사 중인 노드는 닫혀 있습니다(#534)**: 복사가 끝났다고 확인되기 전에는 클라이언트 작업을 받지 않고 아무에게도 복제하지 않습니다.

**보안**

- 사용자가 자기 `uidNumber`, `gidNumber`, `homeDirectory`, `loginShell`, shadow 만료 속성, `authzTo`/`authzFrom`을 쓰지 못합니다. LDAP을 통한 self-service `chsh`는 더 이상 동작하지 않습니다. 기존 볼륨은 위 6단계를 해야 적용됩니다.
- 여러 운영 스크립트가 LDAP 비밀번호를 명령줄에 올리지 않습니다. 백업 파일은 소유자 전용으로 만듭니다.
- 복제 비밀번호에 큰따옴표나 비 ASCII 문자가 있으면 `detect-config-drift.sh`와 `export-incident-evidence.sh` 출력에 일부 또는 전체가 남을 수 있었습니다. 기준선을 새로 만들고, 이전 버전의 증거 파일은 공유 전에 확인하세요.

**그 밖의 수정**

- 종료 중 slapd가 crash할 수 있던 문제(#539)를 고쳤습니다.
- 복제 peer를 감시하는 알림 두 개를 추가했고, 연결이 끊긴 provider를 약 2시간이 아니라 약 25초 뒤 다시 연결합니다(멈춘 provider는 감지하지 못합니다).

## 그대로인 점

`appVersion`은 `2.6.16`입니다. 단일 노드 설치는 복제 관련 작업(2~4단계와 노드 비교)이 필요 없지만, 백업·업그레이드와 6·7단계는 해당합니다.

## 설치

새로 설치할 때의 예입니다. **기존 설치는 이 명령이 아니라 업그레이드 문서를 따르세요.**

```bash
printf 'auth:\n  adminPassword: "%s"\n' "$(openssl rand -base64 24)" |
helm install directory oci://ghcr.io/dasomel/charts/ldapium \
  --version 0.4.0 \
  --namespace directory --create-namespace \
  --set 'ldap.rootDN=dc=example\,dc=org' \
  -f -

helm test directory --namespace directory --logs
```

## 알려진 제약

**0.4.0에서도 고쳐지지 않은 문제가 있습니다.** 모두 다중 provider 클러스터에 해당합니다.

- 다른 노드에 쓰기가 있는 동안 한 노드를 재시작하면, 확인 응답을 받은 항목이 조용히 사라지거나([#545](https://github.com/dasomel/ldapium/issues/545)) 삭제한 항목이 되살아날 수 있습니다([#536](https://github.com/dasomel/ldapium/issues/536)). `contextCSN`은 같아지고 알림도 없습니다. 재시작 전에는 쓰기를 중지하세요([문제 해결](/oss/ldapium/troubleshooting)). #545는 0.3.3에서 시험했고, #536이 0.3.3에 있다는 것은 추정입니다.
- `LDAP_WRITE_TIMEOUT`보다 오래 읽지 않은 consumer는 그 consumer나 provider를 재시작할 때까지 변경을 못 받을 수 있습니다([#546](https://github.com/dasomel/ldapium/issues/546)).
- 한 노드에서 항목을 삭제하는 동안 다른 노드가 그 항목을 바꾸면 노드가 영영 다르게 남을 수 있습니다([#548](https://github.com/dasomel/ldapium/issues/548)).
- 릴리스 후에 발견했습니다. 새로 만들거나 재구축한 노드가 첫 복사를 마치고도 로그 없이 닫혀 있을 수 있습니다([#552](https://github.com/dasomel/ldapium/issues/552)). 드물고 데이터는 잃지 않습니다. `/var/lib/openldap/data/.first-sync`가 `done`인데 1분 뒤에도 닫혀 있으면 볼륨을 유지한 채 컨테이너를 재시작합니다. `pending`이면 아직 복사 중이므로 재시작하지 마세요. main에는 고쳐졌지만 0.4.0에는 들어 있지 않습니다.
- 복제 신원이 `admin`(기본)이나 `prepare`일 때 관리자·복제 비밀번호에 `"`가 있으면 노드가 사본을 못 받거나 기동하지 않습니다. `"` 없는 비밀번호를 쓰세요. 0.3.3에도 있는 문제입니다.

문제가 있으면 [GitHub Issues](https://github.com/dasomel/ldapium/issues)에 남겨 주세요. 전체 변경 내역은 [릴리스 노트](https://github.com/dasomel/ldapium/releases/tag/v0.4.0)에 있습니다.

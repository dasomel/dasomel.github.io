---
title: ldapium 개요
description: 업스트림 소스로 직접 빌드한 OpenLDAP 2.6.16 서버, 관리 UI, Helm chart를 묶은 디렉터리 스택과 기본값 없는 보안 원칙.
project: ldapium
path: ldapium/overview
order: 1700
lastModified: 2026-12-28
---

# ldapium 개요

> 기준 버전: ldapium v0.4.1 (2026-12-28 릴리스, OpenLDAP 2.6.16) · 2026-12-28 확인

**ldapium**은 Kubernetes에서 쓸 수 있는 OpenLDAP 기반 디렉터리 스택입니다. 업스트림 OpenLDAP 소스를 직접 빌드한 서버 이미지, 선택형 관리 UI, Helm chart를 하나의 저장소와 하나의 버전으로 제공합니다. 새 LDAP 구현이 아니라 upstream OpenLDAP을 재현 가능하게 빌드·배포·운영하기 위한 packaging 경계라는 점이 핵심입니다.

## 현재 상태

- 프로젝트 README가 밝힌 상태는 **prototype**입니다. README의 내용은 실제 실행 환경에서 확인했지만 작성자 외에는 아직 실행해 본 사람이 없다고 명시되어 있으므로, 설치 후 `helm test`로 직접 확인하는 것을 전제로 합니다.
- GitHub Release와 GHCR package(서버/UI 이미지, OCI chart)는 `0.1.0`, `0.1.1`, `0.2.0`, `0.2.1`, `0.3.0`, `0.3.1`, `0.3.2`, `0.3.3`, `0.4.0`, `0.4.1`에 대해 존재합니다.
- 하나의 git tag `vX.Y.Z`가 chart와 두 이미지를 같은 버전으로 발행합니다. chart의 `appVersion`은 이미지에 들어간 OpenLDAP 버전(`2.6.16`)을 뜻합니다.
- 다중 provider에는 미해결 데이터 정합성 문제(#545는 원인 하나만 0.4.1에서 수정, #536, #541, #542, #546, #548, #557)가 있으니 재시작 전에 [문제 해결](/oss/ldapium/troubleshooting)을 읽으십시오. 0.3.3 이하에서 올릴 때는 [업그레이드 7단계](/oss/ldapium/upgrading)가, 0.4.0 다중 provider에서 올릴 때는 [0.4.0 → 0.4.1 절차](/oss/ldapium/upgrading)가 필요합니다.

## 해결하려는 문제

기존 OpenLDAP 컨테이너와 chart는 최신 OpenLDAP 버전, ARM64 지원, 지속적인 유지보수, 관리 UI, 재현 가능한 Helm 배포를 한 번에 제공하기 어려웠습니다. ldapium은 다음 구성으로 이를 해결합니다.

- 업스트림 OpenLDAP 2.6.16 소스 직접 빌드(버전과 sha256 고정)와 패치 3건(syncrepl 수정 #432, 종료 시 crash 수정 #539, 복제 따라잡기 수정 #545)
- `linux/amd64`, `linux/arm64`를 각각 네이티브 runner에서 빌드(OpenLDAP `configure`의 런타임 probe가 에뮬레이션에서는 신뢰할 수 없기 때문)
- 기본 샘플 데이터 없음, 기본 관리자 비밀번호 없음
- Kubernetes용 Helm chart와 단독 Docker Compose 실행
- N-way multi-provider replication, 백업, 설치 검증용 `helm test`

## 보안 기본값

- **기본 관리자 비밀번호 없음**: 이미지와 chart 어디에도 비밀번호가 내장되어 있지 않습니다. 지정하지 않으면 새 단독 서버는 첫 기동 시 무작위 값을 생성하고, chart는 실제 `helm install`에서 관리자 Secret을 생성합니다. 클러스터를 읽을 수 없는 오프라인 렌더(`helm template`, GitOps)는 명시적인 비밀번호나 `auth.existingSecret` 없이는 실패합니다(fail closed).
- **샘플 데이터 없음**: 첫 기동 시 만들어지는 것은 root 항목, 관리자 항목, 기본으로 켜진 password policy 항목뿐입니다.
- **UI는 로그인한 사용자로 bind**: 권한 판단은 디렉터리 ACL이 합니다. 선택적 Keycloak SSO 경로만 role로 제한된 전용 LDAP 서비스 계정을 사용합니다.
- **최소 권한 실행**: Kubernetes에서 non-root, 모든 capability drop, read-only root filesystem으로 실행합니다.
- **공급망 증거**: 이미지에 build provenance attestation이 붙고, SPDX/CycloneDX SBOM이 각 GitHub Release에 첨부됩니다.

## 기능 영역

| 영역 | 내용 |
|---|---|
| Replication / HA | N-way multi-provider, 동일 항목 쓰기 경쟁 수정 패치, opt-in provider 간 발산 감지기 |
| 보안 | `ppolicy`, 기본 거부 ACL, LDAPS/StartTLS(TLS 1.2 하한), opt-in `requireTls`·`disallowAnonBind`·`requireAuthc` |
| 백업 / 복원 | 무결성 manifest를 갖는 정기 백업 CronJob, `verify-backup.sh`, 오프라인 `restore.sh` |
| 관측성 | Prometheus exporter sidecar, ServiceMonitor, 알림 규칙, Grafana 대시보드 |
| 관리 UI / API | DIT 브라우저, 사용자/그룹 관리, `/api/v1`과 OpenAPI 3.1, opt-in Keycloak 머신 bearer |
| 배포 | Helm, Docker Compose, 폐쇄망 번들 |

## 이미지

- `ghcr.io/dasomel/ldapium:0.4.1` — OpenLDAP 서버
- `ghcr.io/dasomel/ldapium-ui:0.4.1` — 관리 UI(Go backend + React frontend)
- `oci://ghcr.io/dasomel/charts/ldapium` `--version 0.4.1` — Helm chart

## 범위 밖으로 명시한 것

프로젝트 도입 가이드는 OpenLDAP MDB 투명 저장 암호화, FIPS 검증, OpenLDAP replication 의미론을 넘어서는 합의(consensus) 계층을 주장하지 않는다고 밝힙니다. 저장 시 암호화는 StorageClass 같은 플랫폼 경계의 책임입니다.

## 다음 문서

- [디렉터리 아키텍처](/oss/ldapium/architecture)
- [설치 및 배포 가이드](/oss/ldapium/getting-started)
- [에어갭 배포 가이드](/oss/ldapium/air-gap)
- [운영 및 백업/복구](/oss/ldapium/operations)
- [ldapium 배포 가이드](/oss/ldapium/deployment)
- [설정 레퍼런스](/oss/ldapium/configuration)
- [관리 UI와 HTTP API](/oss/ldapium/management-ui)
- [머신 bearer 인증](/oss/ldapium/machine-auth)
- [감사 로그와 관측성](/oss/ldapium/audit-observability)
- [운영 스크립트와 make 타깃](/oss/ldapium/operator-scripts)

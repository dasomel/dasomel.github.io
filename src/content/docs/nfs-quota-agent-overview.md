---
title: 스토리지 쿼터 개요
description: Kubernetes NFS PersistentVolume 용량을 NFS 서버 파일시스템의 Project Quota로 강제하는 방식과 설계 원칙.
project: NFS Quota Agent
path: nfs-quota-agent/overview
order: 1300
lastModified: 2026-12-28
---

# 스토리지 쿼터 개요

> 기준 버전: nfs-quota-agent v0.7.1 (2026-12-27 릴리스) · 2026-12-28 확인

**NFS Quota Agent**는 Kubernetes 클러스터의 NFS PersistentVolume(PV)에 대해 **NFS 서버의 로컬 파일시스템 수준에서** 용량 제한을 강제하는 Go 기반 에이전트입니다. NFS 서버 노드에서 DaemonSet(또는 호스트의 단일 바이너리)으로 실행되며 XFS·ext4·Btrfs를 지원합니다. 프로젝트 상태는 **Beta**입니다.

## 문제 배경 및 필요성

- **Kubernetes NFS의 한계**: csi-driver-nfs나 nfs-subdir-external-provisioner 같은 NFS 프로비저너는 PVC 요청 용량(`spec.resources.requests.storage: 10Gi`)을 PV 객체에 기록할 뿐, NFS 서버 디렉터리의 실제 사용량을 제한하지 않습니다.
- **공유 스토리지 고갈 리스크**: 한 워크로드가 계속 기록하면 같은 NFS export를 공유하는 다른 서비스까지 디스크 고갈로 영향을 받습니다.
- **해결 방식**: 에이전트가 PV를 감시해 PV 용량을 파일시스템 quota로 옮깁니다. 실제 차단은 애플리케이션이 아니라 커널의 quota 기능(XFS/ext4 project quota, Btrfs qgroup)이 수행합니다.

quota 명령은 NFS client 마운트를 통해서는 동작하지 않으므로, 에이전트는 반드시 **실제 NFS server node**에서 export 디렉터리에 직접 접근해야 합니다.

## 동작 요약

<Mermaid chart={`flowchart LR
  PV["NFS PV · Bound"] --> FILTER["provisioner 필터"]
  FILTER --> PATH["경로 매핑\nshare/subdir 또는 nfs.path"]
  PATH --> SIZE["quota 크기 결정\nPV capacity 또는 QuotaPolicy"]
  SIZE --> APPLY["파일시스템 quota 적용"]
  APPLY --> VERIFY["read-back 검증"]
  VERIFY --> ANN["PV annotation 갱신\nnfs.io/quota-status"]`} />

1. `Bound` 상태의 NFS PV 중 설정한 provisioner(또는 `--process-all-nfs`)에 해당하는 것만 처리합니다. Native NFS PV(`pv.Spec.NFS`)와 `nfs.csi.k8s.io` CSI PV를 모두 지원합니다.
2. CSI의 `share` + `subdir`, Native NFS의 `path`를 컨테이너 안의 로컬 경로(`--nfs-base-path`)로 변환합니다. v0.7.1부터 export를 벗어나거나 다른 볼륨과 겹치는 경로는 거부합니다.
3. project 이름(기본은 PV 이름 기반, `nfs.io/project-name`으로 지정 가능)에서 FNV 계열 해시로 project ID를 만들고, 충돌하면 다음 ID를 탐색합니다.
4. 파일시스템별 도구로 hard limit을 설정한 뒤, quota 도구의 리포트를 다시 읽어 설정값을 확인합니다. 커널이 limit을 강제하지 않는 파일시스템에는 적용하지 않습니다.
5. 결과를 PV annotation(`nfs.io/quota-status`, `failed`일 때 `nfs.io/quota-status-reason`, `nfs.io/enforced-limit-bytes`)에 기록합니다.

## 지원 파일시스템

| 파일시스템 | 적용 방식 | 전제 조건 |
|---|---|---|
| XFS | `xfs_quota` project quota | `prjquota`(`pquota`) 마운트 |
| ext4 | `chattr +P` + `setquota` project quota | `tune2fs -O project,quota`, `prjquota` 마운트, 커널 4.5+ / e2fsprogs 1.43+ |
| Btrfs | qgroup limit | `btrfs quota enable`, PV 디렉터리가 subvolume이어야 함 |

저장소의 `hack/compatibility-matrix.json`은 세 백엔드를 모두 실제 커널 위의 Air-Gap E2E(loopback 파일시스템 + Kind 클러스터)로 검증된 상태(`verified`)로 기록합니다. ext4 hard limit은 `CAP_SYS_RESOURCE`를 가진 root writer에게 적용되지 않으므로, ext4 export는 `root_squash`와 non-root 워크로드를 전제로 운영합니다.

## 핵심 기능

- **파일시스템 quota 강제**: XFS·ext4·Btrfs 백엔드, PV 용량 기반 hard limit(XFS/ext4는 KiB 단위로 내림)
- **QuotaPolicy CRD** (`quota.nfs.io/v1alpha1`, 선택): 네임스페이스 전체·라벨·PVC 이름·StorageClass 기준으로 기본값/최소/최대 quota를 선언
- **상태 추적**: PV annotation, 선택적 `events.k8s.io/v1` Kubernetes Events
- **관측성**: Prometheus 메트릭(`:9090/metrics`), ServiceMonitor, PrometheusRule, Grafana 대시보드 ConfigMap
- **운영 도구**: 내장 Web UI(선택적 Bearer 토큰 인증), 감사 로그, 사용량 이력, orphan 정리(dry-run 기본), advisory namespace 정책 뷰
- **CLI**: `run`, `status`, `top`, `report`, `cleanup`, `ui`, `audit`, `doctor`, `completion`, `version`
- **HA 게이트**: 외부 HA 도구가 관리하는 파일로 active/standby를 구분해 standby 노드의 quota 변경을 차단
- **배포·공급망**: Helm chart(DaemonSet), 멀티아치 이미지(amd64·arm64·arm/v7), cosign 서명 릴리스와 SBOM, 오프라인 검증 스크립트, air-gapped offline bundle

## v0.7.1에서 달라진 점

v0.7.1(2026-12-27)은 패치 릴리스지만 동작이 바뀝니다. 올리기 전에 [업그레이드 확인 사항](/oss/nfs-quota-agent/operations)을 읽으세요.

- 사용량 이력을 켠 에이전트의 메모리 부족 종료([#355](https://github.com/dasomel/nfs-quota-agent/issues/355)) 해결: 오래된 표본 솎아내기와 순차 읽기
- export를 벗어나는 PV 경로와 겹치는 볼륨 거부(`UnsafePath`, `PathOverlap`)
- 읽을 수 없는 limit은 "quota 없음"이 아니라 `unknown`, 백그라운드 사용량 수집, PV 상태·강제 여부 메트릭과 새 알림 7개
- 감사 로그에 삭제 기록, `cleanup`이 에이전트의 매핑 파일을 읽어 limit을 해제
- 읽기 전용 `doctor`, `status`·`top`의 JSON 출력, Helm 값 검증

아직 열린 문제: 일부 부분 quota 보고서가 "quota 없음"으로 읽힐 수 있고([#340](https://github.com/dasomel/nfs-quota-agent/issues/340)), `cleanup` 후속 과제가 남아 있습니다([#316](https://github.com/dasomel/nfs-quota-agent/issues/316)). HA·멀티 노드 클러스터와 운영 환경 장기 부하는 검증되지 않았습니다.

## v0.7.0에서 달라진 점

v0.7.0(2026-12-23)은 quota 강제 상태의 정확성과 데이터 안전에 집중했습니다. chart와 이미지는 함께 올립니다.

- 파일시스템이 limit을 강제하지 않으면(`prjquota` 없는 마운트, qgroup 미활성) 에이전트가 Ready가 되지 않고 PV는 `failed`(`LimitsNotEnforced`) — 업그레이드 전에 확인
- orphan 정리가 클러스터의 PV로 식별되는 사용 중인 볼륨 데이터를 목록에 올리거나 지우지 않음. Web UI의 정리·삭제도 dry-run과 유예 기간을 따름
- 삭제된 볼륨의 경로를 다시 쓰는 새 PV에 quota 적용, `QuotaPolicy` 조회 실패 시 기존 limit 유지
- PV annotation `nfs.io/quota-status-reason`, 선택적 대시보드 API 토큰(`webUI.auth.existingSecret`), 교차 출처 쓰기 요청 거부
- Go 빌더 1.27.5, `golang.org/x/net` 0.64.0, `k8s.io` 0.37.4

직전 v0.6.0(2026-11-13)은 매핑 캐시, API 한도 플래그(기본 50/100), reconcile 단계별 히스토그램 등 성능·관측성 개선 릴리스였습니다.

## 문서 구성

| 문서 | 내용 |
|---|---|
| [스토리지 아키텍처](/oss/nfs-quota-agent/architecture) | 패키지 구조, reconcile 흐름, 파일시스템 백엔드 |
| [기능 및 CRD 가이드](/oss/nfs-quota-agent/feature-guide) | QuotaPolicy, PV annotation, Events, 메트릭 |
| [설치 및 설정](/oss/nfs-quota-agent/getting-started) | 사전 조건, Helm 배포, air-gapped 설치 |
| [운영 및 모니터링](/oss/nfs-quota-agent/operations) | 알림, 튜닝, HA, 장애 대응 |
| [부가 기능 가이드](/oss/nfs-quota-agent/features) | 감사 로그, 이력, orphan 정리, CLI |
| [웹 UI](/oss/nfs-quota-agent/web-ui) | 대시보드 탭과 REST API |
| [CLI 레퍼런스](/oss/nfs-quota-agent/cli-reference) | 명령별 플래그·기본값·출력 형식 |
| [Helm 값 레퍼런스](/oss/nfs-quota-agent/helm-values) | 전체 values, 렌더링 리소스, RBAC |
| [보안 및 릴리스 검증](/oss/nfs-quota-agent/security) | 권한·Pod Security, 입력 검증, 서명 검증 |
| [문제 해결](/oss/nfs-quota-agent/troubleshooting) | 상태 사유·증상·알림별 원인과 조치, 알려진 문제 |

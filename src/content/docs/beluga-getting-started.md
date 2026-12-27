---
title: 클러스터 설치 가이드
description: Vagrant VM 4대 → k3s → Cilium/MetalLB → DNS → Argo CD GitOps까지 make up 한 번으로 부트스트랩하고 검증하는 방법.
project: Beluga
path: beluga/getting-started
order: 1502
lastModified: 2026-12-27
---

# 클러스터 설치 가이드

> 기준 버전: Beluga v0.2.0 (2026-11-14 릴리스) · 2026-12-27 확인

Vagrant 기준 환경(마스터 1대 + 워커 3대)에서 Beluga를 띄우는 절차입니다. 이 경로가 참조 토폴로지이며, Colima 단일 노드와 Kakao Cloud는 마지막 절에서 다룹니다.

## 1. 요구 사항

VM 4대와 전체 데이터 스택을 함께 띄우므로 가벼운 데모가 아닙니다.

| 프로파일 | 마스터 | 워커 3대(각) | 추가 구성 |
|---|---|---|---|
| 32 | 2 vCPU / 4GB | 4 vCPU / 8GB | Trino coordinator 단독, OpenMetadata 꺼짐 |
| 48 | 2 vCPU / 4GB | 4 vCPU / 10GB | OpenMetadata, Trino worker 켜짐 |
| 64 (저장소 기본) | 2 vCPU / 6GB | 4 vCPU / 12GB | 48과 같고 메모리만 더 큼 |

- v0.2.0의 `configs/cluster.env`는 `BELUGA_PROFILE=64`와 VM 메모리를 고정하고 `scripts/common/env.sh`가 이 파일을 먼저 읽습니다. 그래서 호스트 RAM 자동 감지는 동작하지 않고 환경 변수 `BELUGA_PROFILE`도 덮어써집니다. 기본값은 VM에 합계 42GB를 할당하므로, 작은 호스트에서는 이 파일의 `BELUGA_PROFILE`, `MASTER_MEMORY`, `WORKER_MEMORY`를 위 표에 맞춰 함께 고칩니다(프로파일 값은 32·48·64만 허용).
- 하이퍼바이저는 VMware Fusion(arm64, 기본 `vmware_desktop`) 또는 VirtualBox(amd64)이며 `configs/cluster.env`의 `VAGRANT_PROVIDER`로 고릅니다.
- 도구: Vagrant, kubectl, helm. 32GB 호스트에서 32 프로파일을 써도 메모리 예산이 빠듯하므로 다른 무거운 VM과 동시에 띄우지 않는 편이 좋습니다.

## 2. 클러스터 구동

```bash
git clone https://github.com/dasomel/beluga.git
cd beluga
git checkout v0.2.0
make up        # = bash scripts/up.sh
```

`scripts/up.sh`는 다섯 단계로 진행합니다.

1. Vagrant VM 4대 기동
2. 노드 준비와 k3s 설치(마스터 → 워커)
3. Cilium(CNI)과 MetalLB(LoadBalancer) 설치
4. 마스터의 dnsmasq와 워커 DNS 설정
5. Argo CD 부트스트랩과 app-of-apps 등록. 이후 `beluga-platform`·`beluga-data` 두 차트가 GitOps로 배포됩니다.

Argo CD는 기본 브랜치를 추적하므로, 실제로 동기화되는 매니페스트는 체크아웃한 태그가 아니라 원격 저장소의 기본 브랜치입니다.

## 3. 호스트 DNS와 인증서

서비스 도메인은 `*.local.beluga.internal`이고, MetalLB가 APISIX에 붙이는 IP는 `192.168.77.200`입니다. 둘 중 하나로 호스트 DNS를 맞춥니다.

```bash
# 옵션 A (macOS 권장): 마스터의 dnsmasq를 리졸버로 사용
sudo mkdir -p /etc/resolver
echo 'nameserver 192.168.77.10' | sudo tee /etc/resolver/local.beluga.internal

# 옵션 B: /etc/hosts에 beluga 블록을 멱등 등록 (--on / --off / --remove 지원)
bash scripts/hosts.sh --apply
```

80번 포트는 443으로 301 리다이렉트되고, 인증서는 cert-manager의 클러스터 내부 CA가 발급합니다. 브라우저·curl이 이 CA를 신뢰하도록 등록하거나 `curl --cacert`로 지정해야 합니다. CA 인증서는 다음처럼 꺼냅니다.

```bash
kubectl -n cert-manager get secret beluga-internal-ca-secret -o jsonpath='{.data.ca\.crt}' | base64 -d > beluga-ca.crt
```

| 호스트 | 서비스 |
|---|---|
| `trino`, `superset`, `airflow` | 조회·BI·오케스트레이션 UI |
| `catalog`, `s3`, `filer` | Lakekeeper(Iceberg REST와 UI), SeaweedFS S3, SeaweedFS filer |
| `flink` | Flink UI |
| `argocd`, `grafana`, `sso` | GitOps, 대시보드, Keycloak |
| `manager` | Beluga Manager 콘솔과 API |
| `metadata` | OpenMetadata (48·64GB 프로파일) |

각 호스트 이름 뒤에 `.local.beluga.internal`이 붙습니다.

## 4. 자격 증명과 kubeconfig

저장소에는 비밀번호가 없습니다. 부트스트랩이 `openssl rand`로 값을 만들어 Secret `beluga-credentials`(`platform-system`)에 저장하고, 차트 values 기본값은 `SET-AT-BOOTSTRAP` placeholder입니다.

```bash
bash scripts/kubeconfig.sh         # 저장소 로컬 .kube/config 생성 (--merge: ~/.kube/config에 beluga 컨텍스트 병합)
bash scripts/credentials.sh        # 서비스별 URL·계정·비밀번호 요약 (--raw: key=value만)
make status                        # VM과 전체 파드 상태
```

## 5. 데모 데이터 확인

별도의 데모 실행 명령은 없습니다. 클릭스트림 생성기, Debezium 커넥터, Flink SQL 잡은 차트와 함께 배포되고, 데이터는 Iceberg `lake` 네임스페이스의 `events_enriched`, `orders`, `customers`에 쌓입니다. Trino UI나 Superset에서 `iceberg.lake.events_enriched` 등을 조회해 확인합니다.

dbt(`dbt_shop_medallion`, 매일)와 Iceberg 유지보수(`iceberg_table_maintenance`, 매시) DAG는 **일시정지 상태로 생성**됩니다. 실행은 [운영 가이드](/oss/beluga/operations)를 참고해 명시적으로 켭니다.

## 6. 검증

"렌더 통과"와 "실제 동작"을 구분합니다.

```bash
make validate   # 클러스터 없이: helm template 렌더, YAML, 버전·라이선스 일관성, 정적 계약 검사
make lint       # shellcheck + helm lint
make test       # tests/run-all.sh: 01~31 라이브 검증 전부 (클러스터 필요)
```

`tests/run-all.sh`는 클러스터 상태(01), Kafka·CDC(02), Flink·Iceberg(03), Trino(04), Airflow·Superset(05)부터 권한 회귀, 게이트웨이 SSO, Manager 감사 DB·SSO 변경, dbt, Iceberg 유지보수, CDC WAL, 경보 파이프라인(31)까지 31개 스크립트를 순서대로 실행합니다. 일부는 조건이 없으면 건너뜁니다: `tests/27`은 `DBT_RUN_ID`, `tests/28`은 `MAINT_RUN_ID`, `tests/30`은 `MANAGER_LAKEKEEPER_LIVE=1`이 필요하고, `tests/25`는 `--create-pr` 없이는 PR을 만들지 않으므로 `make test`에서는 PR 생성 단계를 건너뜁니다.

## 7. 다른 배포 경로

- **Colima 단일 노드**: 기존 Colima k3s 실습 환경에서 접근·라이브 테스트를 하는 가이드(`docs/colima-single-node.md`)입니다. 설치 자동화는 아니며, `make up`/`make down`은 Vagrant 전용입니다. 노드가 하나이므로 `EXPECTED_NODES=1 make test`로 실행합니다.
- **Kakao Cloud**: `csp/kakao-cloud/`의 OpenTofu와 `kakao-up.sh`로 같은 토폴로지(마스터 1 + 워커 3, 프로파일 64)를 만듭니다. 노드는 사설망에 두고 bastion의 squid로 egress하며, 게이트웨이는 NLB → 워커 NodePort 31080/31443 → APISIX로 노출합니다. 도메인은 `kakao.beluga.internal`입니다. 2026-10-16에 한 번 실제 적용했고 과금 리소스를 만듭니다.

정리는 `make down`(Vagrant VM 전체 삭제)입니다. 다른 make 타깃과 스크립트 옵션은 [운영 도구 레퍼런스](/oss/beluga/tooling), 차트 값은 [차트 값 레퍼런스](/oss/beluga/chart-values)에 정리했습니다.

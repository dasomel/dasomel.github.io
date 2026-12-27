---
title: Cluster Setup Guide
description: Bootstrapping four Vagrant VMs → k3s → Cilium/MetalLB → DNS → Argo CD GitOps with a single make up, and verifying the result.
project: Beluga
path: beluga/getting-started
order: 1502
lastModified: 2026-12-27
---

# Cluster Setup Guide

> Based on Beluga v0.2.0 (released 2026-11-14) · checked 2026-12-27

This is how to bring up Beluga on the Vagrant reference environment (one master + three workers). That path is the reference topology; Colima single-node and Kakao Cloud are covered in the last section.

## 1. Requirements

Beluga runs four VMs and a full data stack, so it is not a lightweight demo.

| Profile | Master | Each of 3 workers | Extras |
|---|---|---|---|
| 32 | 2 vCPU / 4GB | 4 vCPU / 8GB | Trino coordinator only, OpenMetadata off |
| 48 | 2 vCPU / 4GB | 4 vCPU / 10GB | OpenMetadata and Trino worker on |
| 64 (repository default) | 2 vCPU / 6GB | 4 vCPU / 12GB | Same as 48 with more memory |

- In v0.2.0 `configs/cluster.env` hard-codes `BELUGA_PROFILE=64` and the VM memory, and `scripts/common/env.sh` reads that file first. Host RAM auto-detection therefore never runs, and a `BELUGA_PROFILE` environment variable is overwritten. The default allocates 42GB to the VMs in total, so on a smaller host edit `BELUGA_PROFILE`, `MASTER_MEMORY` and `WORKER_MEMORY` in that file together to match the table above (only 32, 48 and 64 are accepted as profiles).
- Hypervisor: VMware Fusion (arm64, default `vmware_desktop`) or VirtualBox (amd64), selected with `VAGRANT_PROVIDER` in `configs/cluster.env`.
- Tools: Vagrant, kubectl, helm. Even profile 32 on a 32GB host has a tight memory budget, so avoid running other heavy VMs at the same time.

## 2. Bring up the cluster

```bash
git clone https://github.com/dasomel/beluga.git
cd beluga
git checkout v0.2.0
make up        # = bash scripts/up.sh
```

`scripts/up.sh` runs five steps.

1. Start the four Vagrant VMs
2. Prepare nodes and install k3s (master, then workers)
3. Install Cilium (CNI) and MetalLB (LoadBalancer)
4. Configure dnsmasq on the master and DNS on the workers
5. Bootstrap Argo CD and register the app-of-apps; the `beluga-platform` and `beluga-data` charts are then deployed by GitOps

Argo CD tracks the default branch, so the manifests it actually syncs come from the remote default branch, not from the tag you checked out.

## 3. Host DNS and certificates

The service domain is `*.local.beluga.internal`, and MetalLB gives APISIX the address `192.168.77.200`. Set up host DNS one of two ways.

```bash
# Option A (recommended on macOS): use the master's dnsmasq as resolver
sudo mkdir -p /etc/resolver
echo 'nameserver 192.168.77.10' | sudo tee /etc/resolver/local.beluga.internal

# Option B: add the beluga block to /etc/hosts idempotently (--on / --off / --remove also work)
bash scripts/hosts.sh --apply
```

Port 80 redirects to 443 with a 301, and certificates are issued by the cluster's internal CA in cert-manager. Make your browser and curl trust that CA, or pass it with `curl --cacert`. Extract it like this:

```bash
kubectl -n cert-manager get secret beluga-internal-ca-secret -o jsonpath='{.data.ca\.crt}' | base64 -d > beluga-ca.crt
```

| Host | Service |
|---|---|
| `trino`, `superset`, `airflow` | Query, BI and orchestration UIs |
| `catalog`, `s3`, `filer` | Lakekeeper (Iceberg REST and UI), SeaweedFS S3, SeaweedFS filer |
| `flink` | Flink UI |
| `argocd`, `grafana`, `sso` | GitOps, dashboards, Keycloak |
| `manager` | Beluga Manager console and API |
| `metadata` | OpenMetadata (48/64 GB profiles) |

Each host name is followed by `.local.beluga.internal`.

## 4. Credentials and kubeconfig

There are no passwords in the repository. Bootstrap generates values with `openssl rand` into the Secret `beluga-credentials` (`platform-system`), and chart values default to the `SET-AT-BOOTSTRAP` placeholder.

```bash
bash scripts/kubeconfig.sh         # creates the repo-local .kube/config (--merge: merges a beluga context into ~/.kube/config)
bash scripts/credentials.sh        # URL, account and password summary per service (--raw: key=value only)
make status                        # VM and pod status
```

## 5. Check the demo data

There is no separate demo command. The clickstream generator, the Debezium connector and the Flink SQL jobs are deployed with the charts, and data lands in `events_enriched`, `orders` and `customers` in the Iceberg `lake` namespace. Query `iceberg.lake.events_enriched` and the others from the Trino UI or Superset.

The dbt (`dbt_shop_medallion`, daily) and Iceberg maintenance (`iceberg_table_maintenance`, hourly) DAGs are **created paused**. Turn them on explicitly as described in the [operations guide](/oss/en/beluga/operations).

## 6. Verification

Beluga separates "it renders" from "it works".

```bash
make validate   # no cluster: helm template render, YAML, version/license consistency, static contract checks
make lint       # shellcheck + helm lint
make test       # tests/run-all.sh: all live checks 01-31 (needs a cluster)
```

`tests/run-all.sh` runs 31 scripts in order, from cluster health (01), Kafka and CDC (02), Flink and Iceberg (03), Trino (04) and Airflow/Superset (05) through authorization regressions, gateway SSO, the Manager audit DB and SSO changes, dbt, Iceberg maintenance, CDC WAL and the alerting pipeline (31). Some skip when a precondition is missing: `tests/27` needs `DBT_RUN_ID`, `tests/28` needs `MAINT_RUN_ID`, `tests/30` needs `MANAGER_LAKEKEEPER_LIVE=1`, and `tests/25` creates a PR only with `--create-pr`, so `make test` skips the PR creation steps.

## 7. Other deployment paths

- **Colima single node**: a guide (`docs/colima-single-node.md`) for access and live testing on an existing Colima k3s lab. It is not an installer, and `make up`/`make down` are Vagrant-only. With one node, run `EXPECTED_NODES=1 make test`.
- **Kakao Cloud**: OpenTofu in `csp/kakao-cloud/` plus `kakao-up.sh` build the same topology (1 master + 3 workers, profile 64). Nodes stay private and egress through a squid proxy on the bastion; the gateway is exposed as NLB → worker NodePort 31080/31443 → APISIX. The domain is `kakao.beluga.internal`. It was applied live once on 2026-10-16 and creates billable resources.

To tear down, run `make down` (destroys all Vagrant VMs). Other make targets and script options are in the [Operations Tooling Reference](/oss/en/beluga/tooling), and chart values in the [Chart Values Reference](/oss/en/beluga/chart-values).

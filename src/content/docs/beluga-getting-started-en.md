---
title: Cluster Setup Guide
description: Bootstrapping four Vagrant VMs → k3s → Cilium/MetalLB → DNS → Argo CD GitOps with a single make up, and verifying the result.
project: Beluga
path: beluga/getting-started
order: 1502
lastModified: 2026-12-28
---

# Cluster Setup Guide

> Based on Beluga v0.3.0 (released 2026-12-28) · checked 2026-12-28

This is how to bring up Beluga on the Vagrant reference environment (one master + three workers). That path is the reference topology; Colima single-node and Kakao Cloud are covered in the last section.

## 1. Requirements

Beluga runs four VMs and a full data stack, so it is not a lightweight demo. The host needs at least 32GB of RAM.

| Profile | Master | Each of 3 workers | Extras |
|---|---|---|---|
| 32 (repository default) | 2 vCPU / 6GB | 4 vCPU / 8GB | Trino coordinator only, OpenMetadata off |
| 48 | 2 vCPU / 4GB | 4 vCPU / 10GB | OpenMetadata and Trino worker on |
| 64 | 2 vCPU / 6GB | 4 vCPU / 12GB | Same as 48 with more memory |

- In v0.3.0 `configs/cluster.env` hard-codes `BELUGA_PROFILE=32` and the VM memory (30GB across the VMs), and `scripts/common/env.sh` reads that file first. Host RAM auto-detection therefore still never runs, and a `BELUGA_PROFILE` environment variable is overwritten. For profile 48 or 64, edit `BELUGA_PROFILE`, `MASTER_MEMORY` and `WORKER_MEMORY` in that file together to match the table above (only 32, 48 and 64 are accepted as profiles). v0.2.0 hard-coded 64 the same way.
- Profile 32 has almost no memory headroom: on the 2026-12-28 lab `master-1` used about 111 to 123% of its allocatable memory. Avoid running other heavy VMs at the same time.
- Hypervisor: VMware Fusion (arm64, default `vmware_desktop`) or VirtualBox (amd64), selected with `VAGRANT_PROVIDER` in `configs/cluster.env`.
- Tools: Vagrant, kubectl, helm, python3. The Vagrant box is pinned to `dasomel/ubuntu-26.04-xfs` 0.3.7, and `make up` checks the catalog SHA-256 against the repository lock file before downloading it.

## 2. Bring up the cluster

```bash
git clone https://github.com/dasomel/beluga.git
cd beluga
git checkout v0.3.0
make up        # = bash scripts/up.sh
```

`scripts/up.sh` runs five steps.

1. Start the four Vagrant VMs
2. Prepare nodes and install k3s v1.36.7+k3s1 (master, then workers); a new cluster uses embedded etcd as its datastore
3. Install Cilium (CNI) and MetalLB (LoadBalancer), and scale CoreDNS replicas
4. Configure dnsmasq on the master and DNS on the workers
5. Bootstrap Argo CD and register the app-of-apps; the operators (cert-manager, CloudNativePG with the Barman Cloud Plugin, Strimzi, Flink) and bootstrap Secrets are created in this step too, and the `beluga-platform` and `beluga-data` charts are then deployed by GitOps

Argo CD tracks the default branch, so the manifests it actually syncs come from the remote default branch, not from the tag you checked out. If you already have a cluster built with v0.2.0, read the [upgrade notes](/oss/en/beluga/operations) first. On a SQLite cluster without `K3S_DATASTORE=sqlite` in `configs/cluster.env`, `make up` stops.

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
bash scripts/credentials.sh        # names, accounts and Secret locations only (no secret values)
bash scripts/credentials.sh --show user-password-admin   # one value (only the value on stdout)
bash scripts/credentials.sh --show-all                   # full summary per service (includes secrets; --raw for key=value)
make status                        # VM and pod status
```

## 5. Check the demo data

There is no separate demo command. The clickstream generator, the Debezium connector and the Flink SQL jobs are deployed with the charts, and data lands in `events_enriched`, `orders` and `customers` in the Iceberg `lake` namespace. Query `iceberg.lake.events_enriched` and the others from the Trino UI or Superset.

Since v0.3.0 the dbt (`dbt_shop_medallion`, daily) and Iceberg maintenance (`iceberg_table_maintenance`, hourly at :30) DAGs are **created active**. Clusters where they were registered earlier keep them paused. See the [operations guide](/oss/en/beluga/operations).

## 6. Verification

Beluga separates "it renders" from "it works".

```bash
make validate   # no cluster: helm template render, YAML, version/license consistency, static contract checks
make lint       # shellcheck + helm lint
make test       # tests/run-all.sh: check scripts 01-56 (needs a cluster)
```

`tests/run-all.sh` runs 56 scripts in order: cluster health, Kafka and CDC, Flink and Iceberg, Trino and Airflow/Superset (01-05), authorization, gateway, SSO, Manager, dbt, maintenance and alerting (06-31), node clock, pipeline E2E, PostgreSQL restore, backup copy, cluster DNS and remote logging (32-38), per-namespace default-deny (39-47), and Kafka TLS negative checks through audit logs, CA trust, the central log store and query latency (48-56). Some skip when a precondition is missing: `tests/27` needs `DBT_RUN_ID`, `tests/28` needs `MAINT_RUN_ID`, `tests/30` needs `MANAGER_LAKEKEEPER_LIVE=1`, `tests/33` needs `PIPELINE_E2E=1`, `tests/34` needs `RESTORE_DRILL=1`, `tests/49` needs `NEW_TABLE_DENY=1`, and `tests/25` creates a PR only with `--create-pr`. The latency limits of `tests/56` are regression limits measured on the Vagrant lab, not an SLO.

## 7. Other deployment paths

- **Colima single node**: a guide (`docs/colima-single-node.md`) for access and live testing on an existing Colima k3s lab. It is not an installer, and `make up`/`make down` are Vagrant-only. With one node, run `EXPECTED_NODES=1 make test`, after applying the single-node value overrides in the [troubleshooting guide](/oss/en/beluga/troubleshooting).
- **Kakao Cloud**: OpenTofu in `csp/kakao-cloud/` plus `kakao-up.sh` build the same topology (1 master + 3 workers, profile 64). Nodes stay private and egress through a squid proxy on the bastion; the gateway is exposed as NLB → worker NodePort 31080/31443 → APISIX. The domain is `kakao.beluga.internal`. It was applied live once on 2026-10-16 and destroyed on 2026-10-21, so no Kakao cluster exists now and it is kept as a static profile. Applying it creates billable resources.

To tear down, run `make down` (destroys all Vagrant VMs). Other make targets and script options are in the [Operations Tooling Reference](/oss/en/beluga/tooling), and chart values in the [Chart Values Reference](/oss/en/beluga/chart-values).

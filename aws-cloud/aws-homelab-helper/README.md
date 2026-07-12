# Start Here: The komebacklabs Single-Node k3s Homelab

Welcome. This directory is the **source-of-truth onboarding guide** for engineers who
need to understand how this cluster works and how to ship applications onto it.

If you read nothing else, read this page and [reference.md](reference.md).

> The canonical description of the running infrastructure is
> [../migration/01_single_node_migration.md](../migration/01_single_node_migration.md).
> Older docs that mention an NLB, ACM TLS termination, Route53 wildcards, the AWS Load
> Balancer Controller, or a separate worker node describe a **previous** two-node
> architecture and are **legacy**. When they conflict with this guide, this guide wins.

---

## What this environment actually is

A **single** `m5a.large` EC2 instance running **k3s** (lightweight Kubernetes) in
`us-east-1`. That one node is both the control plane and the only worker. In front of it
sits **Cloudflare**, which owns DNS and TLS for `komebacklabs.com` and proxies traffic to
the node's **Elastic IP**. Inside the node, **Traefik** routes by hostname to your apps.

There is a second, separate VM in the same VPC called **cerebro-VM**. It is your
workstation: it has `kubectl`, the cluster `kubeconfig`, and AWS credentials baked in. You
run all your `kubectl` and `helm` commands from there (or SSH/SSM into the k3s node when
you need host-level access).

```mermaid
flowchart LR
    user["Browser / API client"]
    cf["Cloudflare edge<br/>DNS + TLS (Flexible SSL)<br/>*.komebacklabs.com"]
    eip["Elastic IP<br/>100.29.253.229"]

    subgraph vpc ["AWS VPC 10.0.0.0/16 (us-east-1a)"]
        subgraph node ["m5a.large k3s-single-node"]
            traefik["Traefik<br/>HostPort 80/443"]
            ingress["Ingress (traefik class)"]
            svc["ClusterIP Service"]
            pod["Your Pods"]
        end
        cerebro["cerebro-VM<br/>kubectl + kubeconfig + AWS creds"]
    end

    user -->|"HTTPS"| cf
    cf -->|"HTTP :80 to origin"| eip
    eip --> traefik
    traefik --> ingress --> svc --> pod
    cerebro -->|"kubectl to private IP :6443"| node
```

---

## The four questions this guide answers

| # | Question | Where |
|---|----------|-------|
| 1 | How is networking configured in AWS, and what IAM roles are built into the infrastructure? | [01-infrastructure.md](01-infrastructure.md) |
| 2 | I want to build a new app and have it integrate cleanly. How do routing, DNS, and manifests work, and what are the nuances? | [02-writing-manifests.md](02-writing-manifests.md) |
| 3 | What improvements can we make to the infrastructure and to future apps (cost-aware)? | [04-improvements.md](04-improvements.md) |
| 4 | The Terraform layout and IAM permissions need cleanup. What's the proposal? | [04-improvements.md](04-improvements.md) |

Plus two practical resources:

- [03-new-app-prompt.md](03-new-app-prompt.md) — a copy-paste prompt to bootstrap a new app
  (both "code it from scratch" and "deploy it to this cluster"), with a pre-flight checklist.
- [reference.md](reference.md) — every real ID, ARN, hostname, and reserved name in one place.
- [templates/](templates/) — a golden-path, env-driven manifest set you render and apply.

---

## Answers at a glance

**Q1 — Networking & IAM (short version).** One VPC (`10.0.0.0/16`), one public subnet in
`us-east-1a`, an Internet Gateway, no NAT. A single security group `k3s_node_sg` allows
ports `80`/`443` from the internet, `6443` (Kubernetes API) only from inside the VPC, all
traffic from itself (for the flannel CNI), and all egress. The node carries an **instance
role** (`k8_worker_role`) for host-level AWS access (SSM, ECR image pulls, uploading OIDC
keys to S3). Pods get their own AWS access through **IRSA** roles — chiefly `k3s-app-role`
— via an OIDC provider whose public keys are hosted in an S3 bucket. Full detail in
[01-infrastructure.md](01-infrastructure.md).

**Q2 — New app integration (short version).** DNS is already a wildcard: `*.komebacklabs.com`
points at the node. So "integrating" an app is really three things: (a) pick a hostname
that is **not** one of the reserved Cloudflare Zero Trust names, (b) deploy a `Deployment`
+ `ClusterIP` `Service` into the `production` (or `default`/`staging`) namespace with the
right ServiceAccount, and (c) create an `Ingress` with `ingressClassName: traefik` and your
hostname. Cloudflare + Traefik handle the rest. Nuances (namespaces gating IRSA, the
`worker` nodeSelector, `gp3` storage, single-node RWO limits, env-vars-over-hardcoding) are
in [02-writing-manifests.md](02-writing-manifests.md).

**Q3 & Q4 — Improvements & Terraform cleanup (short version).** Cost-aware infra wins,
a concrete Terraform folder restructure, an IAM simplification proposal, removal of stale
NLB/ALB/external-dns leftovers, and an urgent security callout about plaintext API keys in
the repo and state file — all in [04-improvements.md](04-improvements.md).

---

## Where things live in the repo

| Path | What it is |
|------|------------|
| [../01_terraform/](../01_terraform/) | The infrastructure as code (VPC, EC2/k3s, IAM, OIDC). |
| [../01_terraform/k8_nodes/](../01_terraform/k8_nodes/) | The single-node EC2, security group, EIP, IAM, IRSA, k3s bootstrap script. |
| [../01_terraform/oidc/](../01_terraform/oidc/) | The S3-hosted OIDC provider that makes IRSA work. |
| [../01_terraform/vpc/](../01_terraform/vpc/) | VPC, subnet, IGW, route table, Secrets Manager secrets. |
| [../migration/01_single_node_migration.md](../migration/01_single_node_migration.md) | The authoritative rebuild/runbook for the current architecture. |
| [../k8-manifest/hablatap/](../k8-manifest/hablatap/) | A real example app deployment (see caveats in guide 02). |
| [start-here/](.) | You are here. |

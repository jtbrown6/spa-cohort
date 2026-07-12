# Reference — Canonical Values

One place for every real ID, ARN, hostname, and name in this environment. When something in
another doc says "see reference.md," it's pointing here. Values are drawn from
[../01_terraform/](../01_terraform/) and [../migration/01_single_node_migration.md](../migration/01_single_node_migration.md).

> If you change infrastructure, update this file too — it's meant to stay authoritative.

---

## Account & region

| Key | Value |
|-----|-------|
| AWS Account ID | `654654567863` |
| Region | `us-east-1` |
| Primary AZ | `us-east-1a` |

## Networking

| Key | Value |
|-----|-------|
| VPC name | `komebacklabs-vpc` |
| VPC ID | `vpc-0e9e84764fe2574d5` |
| VPC CIDR | `10.0.0.0/16` |
| Public subnet | `public_subnet_1` — `10.0.1.0/24` (us-east-1a) |
| Internet Gateway | `komebacklabs-igw` |
| Security group | `k3s_node_sg` |
| Open ingress | `80` & `443` from `0.0.0.0/0`; `6443` from `10.0.0.0/16` only; all from self |
| Egress | all to `0.0.0.0/0` |

## Compute & access

| Key | Value |
|-----|-------|
| k3s node name | `k3s-single-node` |
| Instance type | `m5a.large` (2 vCPU / 8 GB) |
| Node labels | `node-role.kubernetes.io/control-plane`, `node-role.kubernetes.io/worker=true` |
| Elastic IP | `100.29.253.229` |
| EIP allocation ID | `eipalloc-0b5d0ef9900e35b30` |
| Kubernetes API | private IP `:6443` (reachable inside VPC only) |
| Admin workstation | `cerebro-VM` (separate EC2, same VPC, not Terraform-managed) |
| Node access | `kubectl` from cerebro-VM; SSM/SSH into node for host work |

## IRSA / OIDC

| Key | Value |
|-----|-------|
| OIDC S3 bucket | `komebacklabs-oidc-bucket` |
| OIDC issuer URL | `https://s3.us-east-1.amazonaws.com/komebacklabs-oidc-bucket` |
| OIDC audience | `sts.amazonaws.com` |
| JWKS path | `/.well-known/jwks.json` |
| Discovery path | `/.well-known/openid-configuration` |

## IAM roles

| Role | ARN | Use | Status |
|------|-----|-----|--------|
| Node instance role | `arn:aws:iam::654654567863:role/k8_worker_role` (profile `k8_worker_profile`) | SSM, ECR pull, EC2 describe, S3 OIDC upload | Active |
| **App IRSA role** | `arn:aws:iam::654654567863:role/k3s-app-role` | Pods → S3 `komebacklabs-app-*`, Secrets Manager `k3s/*`, SSM Param `k3s/*` | **Active (use for apps)** |
| EBS CSI IRSA role | `arn:aws:iam::654654567863:role/k3s-ebs-csi-driver-role` | EBS volume provisioning | Active |
| External DNS IRSA role | `arn:aws:iam::654654567863:role/k3s-external-dns-role` | Route53 | Stale (Cloudflare now) — remove |
| ALB controller IRSA role | `arn:aws:iam::654654567863:role/k3s-aws-load-balancer-controller-role` | ELB/ALB/NLB | Stale (no LB) — remove |

`k3s-app-role` trusted ServiceAccounts: `system:serviceaccount:{default,production,staging}:*`.
**Deploy apps into `production`.**

## Secrets (AWS Secrets Manager)

| Secret ID | Notes |
|-----------|-------|
| `k3s/openai-api-key` | OpenAI key. New secrets must use the `k3s/` prefix to be readable by `k3s-app-role`. |
| `k3s/gemini-api-key` | Gemini key. |

> 🔴 The plaintext values are currently committed in
> [../01_terraform/vpc/vpc.tf](../01_terraform/vpc/vpc.tf) and the local state. See
> [04-improvements.md](04-improvements.md) §A1.

## Storage

| Key | Value |
|-----|-------|
| Default StorageClass | `gp3` (do **not** use `ebs-gp3`/`gp2`) |
| Provisioner | `ebs.csi.aws.com` |
| Binding mode | `WaitForFirstConsumer` |
| Access mode | `ReadWriteOnce` (single node → effectively 1 replica per PVC) |

## Container registry (ECR)

| Key | Value |
|-----|-------|
| Registry | `654654567863.dkr.ecr.us-east-1.amazonaws.com` |
| Image ref pattern | `654654567863.dkr.ecr.us-east-1.amazonaws.com/<app>/<component>:<tag>` |
| Auth | node instance role via ECR credential provider (no `imagePullSecrets`) |
| Tagging | explicit, immutable tags (date or git SHA) — never `:latest` |

## DNS & TLS (Cloudflare)

| Key | Value |
|-----|-------|
| DNS authority | Cloudflare (apex `komebacklabs.com`) |
| Wildcard record | `*.komebacklabs.com` A → `100.29.253.229`, **Proxied** |
| SSL mode | **Flexible** (Cloudflare↔visitor HTTPS; Cloudflare↔origin HTTP :80) |
| Ingress class | `traefik` |
| Free-SSL coverage | apex + first-level `*.komebacklabs.com` only (nested `*.x.komebacklabs.com` needs a paid cert) |

### Reserved hostnames (Cloudflare Zero Trust — do NOT use as Ingress hosts)

```
remote.komebacklabs.com
markdown2.komebacklabs.com
sessions.komebacklabs.com
spanish2.komebacklabs.com
api2.komebacklabs.com
iac.komebacklabs.com
ide.komebacklabs.com
livechat.komebacklabs.com
livetech.komebacklabs.com
```

Safe cluster hostname examples: `hablatap.komebacklabs.com`, `api.komebacklabs.com`,
`notes.komebacklabs.com`, `test.komebacklabs.com`.

## Installed platform components

| Component | Namespace | Purpose |
|-----------|-----------|---------|
| Traefik | `traefik` | Ingress controller, HostPort 80/443 |
| cert-manager | `cert-manager` | TLS for the pod-identity-webhook (and future origin TLS) |
| Pod Identity Webhook | `default` | Injects IRSA env vars into annotated pods |
| EBS CSI driver | `kube-system` | Dynamic `gp3` volumes |
| External Secrets Operator | `external-secrets-system` | Secrets Manager → Kubernetes Secrets |

## Legacy / superseded docs (for context only)

These describe the **previous** two-node + NLB + Route53 architecture. Read for history, not
as instructions:
- [../01_terraform/04_traefik.md](../01_terraform/04_traefik.md) (NLB + NodePort 30080)
- [../01_terraform/DNS.md](../01_terraform/DNS.md) (Route53 + ALB controller + ExternalDNS)
- [../connect-2-k8s.md](../connect-2-k8s.md) (SSM port-forward access — still useful technique)
- The current truth is [../migration/01_single_node_migration.md](../migration/01_single_node_migration.md).

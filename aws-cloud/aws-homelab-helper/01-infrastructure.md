# 01 — How the Infrastructure Works (and Why)

> **Audience:** a new engineer who has used Kubernetes somewhere else but has never seen
> *this* cluster. This is written as a lesson, not just a reference. Each section explains
> **what** the component is, **why** it exists here, and **how** it connects to the next
> piece. By the end you should be able to trace a packet from a browser all the way to a
> pod, and trace an AWS API call from a pod all the way to IAM.

This guide answers **Question 1: how is networking configured in AWS, and what IAM roles
are built into the infrastructure?**

---

## 0. The mental model in one paragraph

We run a single EC2 instance with **k3s** (a small, fully-conformant Kubernetes
distribution). One box is both the control plane and the worker. We deliberately avoid
expensive AWS load balancers: instead, **Cloudflare** terminates TLS at its edge and
forwards plain HTTP to the box's **Elastic IP**, where **Traefik** (running with a host
port) accepts it and routes by hostname. For AWS permissions, the **node** has a classic
EC2 instance role, but **individual pods** get scoped credentials through **IRSA** (IAM
Roles for Service Accounts), which is normally an EKS feature we recreated by hand using an
**S3-hosted OIDC provider**. That last trick is the cleverest part of the whole setup, so
we spend real time on it below.

---

## 1. The VPC: a deliberately tiny network

Defined in [../01_terraform/vpc/vpc.tf](../01_terraform/vpc/vpc.tf).

| Component | Value | Why it exists |
|-----------|-------|---------------|
| VPC | `komebacklabs-vpc` / `vpc-0e9e84764fe2574d5` / `10.0.0.0/16` | The private network everything lives in. `/16` gives us 65k addresses — far more than we need, but it's free and keeps subnetting simple. |
| Public subnet | `public_subnet_1` / `10.0.1.0/24` / `us-east-1a` | One subnet, one AZ. `map_public_ip_on_launch = true` so instances are internet-reachable. |
| Internet Gateway | `komebacklabs-igw` | The door between the VPC and the internet. Without it, nothing is reachable and nothing can pull container images. |
| Route table | `0.0.0.0/0 -> igw` | Sends all non-local traffic to the IGW. Associated with the subnet. |

**Why no NAT gateway?** A NAT gateway costs ~$32/month plus data processing. Because our
single node lives in a **public** subnet with a public IP, it can reach the internet
directly through the IGW for outbound traffic (image pulls, AWS APIs). A NAT gateway is
only needed when you want private instances to reach out without being reachable inbound —
we don't have private instances, so we skip the cost.

**Why a single AZ?** The previous architecture used a Network Load Balancer, and an NLB
requires at least two subnets in two AZs. Once we removed the NLB (see the migration doc),
the second subnet became dead weight, so the design collapsed to one AZ. The trade-off is
explicit: **we have no AZ redundancy.** For a homelab that is an acceptable cost decision.

### Secrets Manager lives here too

`vpc.tf` also declares two AWS Secrets Manager secrets, `k3s/openai-api-key` and
`k3s/gemini-api-key`. The `k3s/` prefix is intentional — the application IAM policy
(below) only grants access to secrets under that prefix. Apps read these at runtime via
External Secrets (Section 7).

> **Security note (covered in depth in [04-improvements.md](04-improvements.md)):** the
> *plaintext values* of these keys are currently committed in `vpc.tf` and stored in the
> local `terraform.tfstate`. That is a real exposure and should be remediated.

---

## 2. The single node: one box doing everything

Defined in [../01_terraform/k8_nodes/ec2.tf](../01_terraform/k8_nodes/ec2.tf) and bootstrapped
by [../01_terraform/k8_nodes/k3s-controlplane.sh](../01_terraform/k8_nodes/k3s-controlplane.sh).

- **Instance:** `m5a.large` (2 vCPU, 8 GB), Ubuntu 22.04, 60 GB gp3 root volume, tagged
  `k3s-single-node`.
- **What runs on it:** k3s **server** (the control plane: API server, scheduler,
  controller-manager, etcd-equivalent via embedded SQLite/kine) *and* the kubelet that runs
  your workload pods. There is no separate worker.

### The k3s install flags, explained

From the bootstrap script:

```bash
curl -sfL https://get.k3s.io | INSTALL_K3S_EXEC="server \
  --disable servicelb \
  --disable traefik \
  --node-name=k3s-single-node \
  --tls-san=127.0.0.1 \
  --tls-san=${ELASTIC_IP} \
  --tls-san=${PRIVATE_IP} \
  --write-kubeconfig-mode=644" sh -
```

| Flag | Why |
|------|-----|
| `--disable servicelb` | k3s ships "klipper" (a built-in `LoadBalancer` implementation). We don't use `Service type=LoadBalancer`; Traefik binds host ports directly. Disabling it avoids confusion and a wasted controller. |
| `--disable traefik` | k3s bundles an old Traefik by default. We disable the bundled one and install our **own** Traefik via Helm so we control its config (host ports, providers, resources). |
| `--node-name` | Stable, predictable node name used by `nodeSelector`s and labels. |
| `--tls-san` (x3) | The API server's TLS certificate must list every address clients use to reach it, or TLS fails. `127.0.0.1` for on-box access, the **private IP** so cerebro-VM can connect over the VPC, and the **Elastic IP** for optional external access. |
| `--write-kubeconfig-mode=644` | Makes the generated kubeconfig readable so it can be copied to cerebro-VM. |

### The single most important label

A normal multi-node cluster taints the control plane so workloads don't land on it. Here
there's only one node, so the bootstrap script does the opposite — it removes the taint
expectation and **labels the node as a worker**:

```bash
kubectl label nodes k3s-single-node node-role.kubernetes.io/worker=true --overwrite
```

This matters because Traefik's Helm values and every app manifest use
`nodeSelector: node-role.kubernetes.io/worker: "true"`. Without this label, **nothing
would schedule** — Traefik and your apps would sit `Pending` forever. Remember this when
debugging; it is the #1 "why won't my pod schedule" gotcha on this cluster.

---

## 3. The security group: one node, one firewall

Defined in [../01_terraform/k8_nodes/ec2.tf](../01_terraform/k8_nodes/ec2.tf) as `k3s_node_sg`.

| Rule | Port(s) | Source | Why |
|------|---------|--------|-----|
| HTTP in | 80 | `0.0.0.0/0` | Cloudflare's edge connects to the origin on port 80 (Flexible SSL). This is the main app traffic path. |
| HTTPS in | 443 | `0.0.0.0/0` | Reserved for a future move to origin TLS (cert-manager / Cloudflare Origin CA). Open now so you don't have to touch Terraform later. |
| K8s API in | 6443 | **VPC CIDR only** (`10.0.0.0/16`) | The Kubernetes API is sensitive. Restricting it to the VPC means only in-VPC machines (cerebro-VM) can reach it — never the public internet. |
| Self | all | the SG itself | The flannel CNI needs pods/node to talk to themselves freely. A self-referencing rule is the idiomatic way to allow intra-node pod networking. |
| Egress | all | `0.0.0.0/0` | Outbound to pull images (ECR, Docker Hub), call AWS APIs, and reach the S3 OIDC bucket. |

**The key security idea:** the only things exposed to the internet are the web ports
(80/443). The cluster's control plane (6443) is private. This is why we don't need a
bastion or a VPN — the management plane simply isn't on the internet, and the data plane is
fronted by Cloudflare.

---

## 4. The Elastic IP: a stable front door

Defined in [../01_terraform/k8_nodes/ec2.tf](../01_terraform/k8_nodes/ec2.tf) as `aws_eip.k3s_node`
(`100.29.253.229`).

**Why an EIP instead of the auto-assigned public IP?** Two reasons:

1. **Stability for DNS.** Cloudflare's `*.komebacklabs.com` A record points at a fixed IP.
   If the IP changed on every reboot, DNS would break constantly. An EIP is a permanent,
   reusable address.
2. **It avoids a boot race.** The IP must appear in the API server's TLS certificate
   (the `--tls-san` above). By pre-allocating the EIP *before* the instance boots and
   hardcoding it into the bootstrap script, k3s can put the correct, final IP into its
   cert on first boot. If we let the cert capture the temporary auto-assigned IP, kubectl
   over that address would fail TLS.

The EIP was allocated in the console and **imported** into Terraform (see the `import`
block in [../01_terraform/main.tf](../01_terraform/main.tf)) rather than created by Terraform —
so Terraform manages it going forward but didn't have to destroy/recreate it.

Cost note: an EIP **attached** to a running instance is ~$3.60/month. This replaced a
~$15/month NLB — a deliberate cost win.

---

## 5. IAM Layer 1 — the node's instance role

This is the part of Question 1 about "IAM roles built into the infrastructure." There are
**two distinct layers** of AWS identity in this cluster, and conflating them is a common
source of confusion. Layer 1 is the **node** identity. Layer 2 (next section) is the **pod**
identity.

Defined in [../01_terraform/k8_nodes/iam.tf](../01_terraform/k8_nodes/iam.tf): the role
`k8_worker_role`, attached to the instance via the `k8_worker_profile` instance profile.

| Permission | Why the node needs it |
|------------|------------------------|
| `AmazonSSMManagedInstanceCore` (managed policy) | Lets you `aws ssm start-session` into the box without SSH keys or open port 22. The SSM agent dials *out* to AWS, so no inbound rule is needed. |
| ECR pull (`ecr:GetAuthorizationToken`, `BatchGetImage`, etc.) | The kubelet needs to pull your private images from ECR. The node authenticates to ECR using *this role* (see Section 8). |
| `ec2:Describe*` | Legacy cloud-provider niceties; harmless, low-privilege read-only. |
| S3 OIDC upload (`s3:PutObject`/`GetObject`/`ListBucket` on `komebacklabs-oidc-bucket`) | On first boot the node extracts k3s's public signing keys (JWKS) and uploads them to the OIDC bucket. This is what bootstraps IRSA (Section 6). |

**Mental model:** the instance role is the identity for *infrastructure* tasks — pulling
images, being managed, publishing OIDC keys. It is intentionally **not** how your
application code gets AWS access. Apps use Layer 2.

---

## 6. IAM Layer 2 — IRSA, the heart of the design

This is the most important and least obvious part of the cluster. Take your time here.

### The problem IRSA solves

Suppose a pod needs to read a secret from AWS Secrets Manager. The naive options are bad:

- **Give the node role the permission.** Then *every* pod on the node can read *every*
  secret — no isolation. On a single-node cluster that's especially dangerous.
- **Bake static AWS keys into the image or a Secret.** Long-lived credentials that leak
  and never rotate. Also bad.

**IRSA** is the good option: each pod assumes a *specific, narrowly-scoped IAM role* using
a short-lived token, and AWS verifies that token cryptographically. This is how EKS does
it natively. We rebuilt it by hand on k3s.

### How it works, step by step

```mermaid
flowchart TD
    k3s["k3s API server<br/>signs ServiceAccount tokens<br/>with its private key"]
    s3["S3 bucket komebacklabs-oidc-bucket<br/>hosts public JWKS + discovery doc<br/>(this IS the OIDC provider URL)"]
    oidcprov["IAM OIDC Provider<br/>registered with issuer = bucket URL<br/>audience = sts.amazonaws.com"]
    webhook["Pod Identity Webhook<br/>injects AWS_ROLE_ARN +<br/>AWS_WEB_IDENTITY_TOKEN_FILE into pods"]
    pod["Pod with annotated ServiceAccount"]
    sts["AWS STS"]
    role["IAM role e.g. k3s-app-role"]

    k3s -->|"public keys uploaded at boot"| s3
    s3 -->|"AWS fetches keys to validate tokens"| oidcprov
    webhook -->|"mutates pod spec at creation"| pod
    pod -->|"presents signed SA token (web identity)"| sts
    sts -->|"validates signature against OIDC provider"| oidcprov
    sts -->|"if trust policy matches, returns temp creds"| role
    role -->|"temporary credentials"| pod
```

1. **k3s signs ServiceAccount tokens.** Every Kubernetes ServiceAccount token is a JWT
   signed by the API server's private key. We configured k3s with
   `service-account-issuer=https://s3.us-east-1.amazonaws.com/komebacklabs-oidc-bucket`
   and `api-audiences=sts.amazonaws.com` (see the bootstrap script's `config.yaml`).
2. **The public keys live in S3.** On boot the node runs
   `kubectl get --raw /openid/v1/jwks` and uploads the result to
   `s3://komebacklabs-oidc-bucket/.well-known/jwks.json`. The bucket also serves a
   `.well-known/openid-configuration` discovery document. The bucket is **publicly
   readable** for these two paths — that's required, and it's fine because public keys are
   meant to be public.
3. **AWS trusts that bucket as an OIDC provider.** [../01_terraform/oidc/s3.tf](../01_terraform/oidc/s3.tf)
   registers an `aws_iam_openid_connect_provider` whose URL is the bucket and whose client
   ID is `sts.amazonaws.com`. Now AWS STS knows how to validate any token k3s signs.
4. **The Pod Identity Webhook wires it into pods.** When a pod uses a ServiceAccount that
   is annotated with `eks.amazonaws.com/role-arn: <arn>`, the webhook mutates the pod to
   add `AWS_ROLE_ARN` and `AWS_WEB_IDENTITY_TOKEN_FILE` env vars and projects the token as
   a file. The AWS SDK automatically picks these up — your code doesn't change.
5. **STS hands back temporary credentials.** The SDK calls
   `sts:AssumeRoleWithWebIdentity` with the token. STS validates the signature against the
   OIDC provider and checks the role's **trust policy** (which restricts *which*
   ServiceAccounts and namespaces may assume it). If it matches, the pod gets short-lived,
   auto-rotating credentials for exactly that role.

> The webhook needs TLS for its admission endpoint, which is why **cert-manager** is
> installed as a prerequisite. cert-manager generates the webhook's serving certificate.

### The IRSA roles that exist today

All defined in [../01_terraform/k8_nodes/irsa.tf](../01_terraform/k8_nodes/irsa.tf).

| Role | ARN | Trusted ServiceAccount(s) | Grants | Status |
|------|-----|---------------------------|--------|--------|
| **App role** | `arn:aws:iam::654654567863:role/k3s-app-role` | any SA in `default`, `production`, `staging` | S3 `komebacklabs-app-*`, Secrets Manager `k3s/*`, SSM Parameter `k3s/*` | **Active — this is the one your apps use.** |
| **EBS CSI** | `arn:aws:iam::654654567863:role/k3s-ebs-csi-driver-role` | `kube-system:ebs-csi-controller-sa` | AWS managed `AmazonEBSCSIDriverPolicy` | Active — lets the storage driver create EBS volumes. |
| **External DNS** | `arn:aws:iam::654654567863:role/k3s-external-dns-role` | `kube-system:external-dns` | Route53 record management | **Stale.** DNS is now Cloudflare, not Route53. Safe to remove. |
| **ALB controller** | `arn:aws:iam::654654567863:role/k3s-aws-load-balancer-controller-role` | `kube-system:aws-load-balancer-controller` | huge ELB/EC2 policy | **Stale.** No NLB/ALB anymore. Safe to remove (~200 lines). |

**The trust-policy nuance that bites people:** `k3s-app-role` only trusts ServiceAccounts
in **`default`, `production`, or `staging`**. If you deploy an app into a namespace named
anything else (e.g. `hablatap`, `voice-tutor`), the pod's token *will be signed correctly*
but STS will **reject the assume-role** because the namespace isn't in the trust policy.
This exact mismatch is documented in
[../k8-manifest/hablatap/REVIEW_FINDINGS.md](../k8-manifest/hablatap/REVIEW_FINDINGS.md).
**Use `production` for real apps.** (See [02-writing-manifests.md](02-writing-manifests.md).)

---

## 7. Secrets at runtime — External Secrets Operator

We never put real secret values in manifests. Instead:

1. The secret lives in AWS Secrets Manager under `k3s/<name>` (e.g. `k3s/openai-api-key`).
2. A `SecretStore` tells the External Secrets Operator (ESO) to authenticate to AWS using
   a ServiceAccount's IRSA token (`auth.jwt.serviceAccountRef`).
3. An `ExternalSecret` says "read `k3s/openai-api-key` and materialize it as a Kubernetes
   `Secret` named X." ESO creates and refreshes that Secret (default every 1h).
4. Your Deployment consumes the Kubernetes Secret with a normal `secretKeyRef`.

So the chain is: **Secrets Manager → IRSA (k3s-app-role) → ESO → Kubernetes Secret → env
var in your pod.** Nothing sensitive is ever committed to git in your app repo. Example in
[../k8-manifest/hablatap/external-secret.yaml](../k8-manifest/hablatap/external-secret.yaml).

---

## 8. Pulling images from ECR

Your images live in private ECR repos like
`654654567863.dkr.ecr.us-east-1.amazonaws.com/<app>/<component>:<tag>`.

The node authenticates to ECR using its **instance role** (Section 5) via the **ECR
credential provider** binary, which the kubelet calls automatically for any image matching
`*.dkr.ecr.*.amazonaws.com`. This means:

- You do **not** need `imagePullSecrets` in your manifests.
- You do **not** need to manage docker login credentials in the cluster.

The credential provider is configured at the host level (see Phase 17 of the migration doc
and [../k8-manifest/ecr-pull-secrets.md](../k8-manifest/ecr-pull-secrets.md)). If you ever
get `ImagePullBackOff` on an ECR image, the usual causes are: the tag doesn't exist, the
repo doesn't exist, or the credential provider isn't configured on the node — not your
manifest.

---

## 9. Storage — EBS CSI driver

The **EBS CSI driver** (running with `k3s-ebs-csi-driver-role`) lets a PersistentVolumeClaim
dynamically provision a real AWS EBS volume. The default StorageClass is **`gp3`** with
`volumeBindingMode: WaitForFirstConsumer` (the volume is created in the same AZ as the pod,
once the pod is scheduled).

**Single-node consequence:** EBS volumes are `ReadWriteOnce` (one node at a time) and are
AZ-bound. With one node this is fine for a single replica, but it means a Deployment that
mounts a PVC effectively **cannot run more than one replica**, and the node is a single
point of failure for that data. Plan stateful workloads accordingly (see
[02-writing-manifests.md](02-writing-manifests.md) and [04-improvements.md](04-improvements.md)).

---

## 10. DNS & TLS — the Cloudflare path

DNS for `komebacklabs.com` is hosted at **Cloudflare**, not Route53. The relevant record:

```
*.komebacklabs.com   A   100.29.253.229   (Proxied — orange cloud)
```

- **Proxied** means Cloudflare sits in the request path: it terminates TLS at its edge with
  its free Universal SSL cert, gives you DDoS protection, and then connects to your origin.
- **SSL mode is Flexible:** Cloudflare → visitor is HTTPS, but Cloudflare → origin is plain
  **HTTP on port 80**. That's why the security group opens port 80 and Traefik listens on
  HostPort 80 with no certificate. The origin never needs a cert in this mode.

```mermaid
sequenceDiagram
    participant U as Browser
    participant CF as Cloudflare edge
    participant T as Traefik (HostPort 80)
    participant I as Ingress/Service
    participant P as Pod
    U->>CF: HTTPS GET app.komebacklabs.com
    CF->>T: HTTP GET (to EIP:80), Host: app.komebacklabs.com
    T->>I: route by Host header (traefik IngressClass)
    I->>P: forward to ClusterIP -> pod
    P-->>U: response (HTTPS re-encrypted by Cloudflare)
```

### The reserved-hostname rule

Cloudflare **Zero Trust** also publishes a separate set of hostnames that tunnel to
on-prem/private targets. Because the public wildcard technically matches everything, you
must **not** create a Kubernetes Ingress whose host collides with a Zero Trust name, or
behavior becomes ambiguous. The reserved list is in [reference.md](reference.md). For
cluster apps, pick fresh first-level names like `hablatap.komebacklabs.com` or
`api.komebacklabs.com`.

> **Free-SSL nuance:** Cloudflare's free Universal SSL covers the apex and *first-level*
> wildcard (`*.komebacklabs.com`). It does **not** cover nested wildcards like
> `*.k8s.komebacklabs.com` without a paid certificate. So prefer `app.komebacklabs.com`
> over `app.k8s.komebacklabs.com`.

---

## 11. How you actually operate the cluster — cerebro-VM

You do **not** typically SSM into the k3s node to run kubectl. Instead:

- **cerebro-VM** is a separate EC2 instance in the same VPC (it is *not* Terraform-managed).
- It has a `kubeconfig` at `~/.kube/config` whose `server:` points at the k3s node's
  **private IP** on `:6443` (allowed by the security group's VPC-only rule). It also has
  AWS credentials configured, so `aws` and `kubectl`/`helm` both work there.
- You can run code-server on it for a browser IDE, or SSH/SSM into it.

If you ever rebuild the node, the private IP can change — update the `server:` line in
cerebro-VM's kubeconfig (Phase 20 of the migration doc). SSM into the k3s node itself
remains available for host-level work (checking `journalctl -u k3s`, host ports, etc.).

---

## 12. Putting it all together — two end-to-end traces

**Inbound web request to `hablatap.komebacklabs.com`:**
browser → Cloudflare (TLS terminate) → HTTP to EIP `100.29.253.229:80` → Traefik HostPort
80 → matches Ingress by Host header → ClusterIP Service → Pod.

**A pod reading the OpenAI key:**
ESO pod (using `k3s-app-role` via IRSA) → `sts:AssumeRoleWithWebIdentity` validated by the
S3 OIDC provider → temp creds → `secretsmanager:GetSecretValue` on `k3s/openai-api-key` →
ESO writes a Kubernetes Secret → your backend pod reads it as the `OPENAI_API_KEY` env var.

If you understand those two traces, you understand this cluster. Next, learn to write
manifests that fit it: [02-writing-manifests.md](02-writing-manifests.md).

# 04 — Improvements & Cleanup

This page answers **Question 3 (what can we improve, keeping cost reasonable?)** and
**Question 4 (the Terraform structure and IAM need cleanup)**. Items are ordered roughly by
value-to-effort. Nothing here has been applied — these are proposals. A 🔴 marks a security
item you should act on soon.

---

## A. Security (do these first)

### A1. 🔴 Plaintext API keys in code and state

[../01_terraform/vpc/vpc.tf](../01_terraform/vpc/vpc.tf) hardcodes the **real OpenAI and
Gemini API keys** as `secret_string` values, and those values are also stored in cleartext
in the local `terraform.tfstate` / `terraform.tfstate.backup`, which are in the repo.

**Risk:** anyone with repo access has live API keys. Git history keeps them even if you
delete the lines.

**Remediation:**
1. **Rotate both keys now** (assume they're compromised).
2. Stop committing values. Set the secret value out-of-band instead of in HCL — e.g. create
   the secret with Terraform but populate it with `aws secretsmanager put-secret-value`, or
   pass via a `TF_VAR_*` variable that is never committed, or manage the value entirely
   outside Terraform.
3. Move state off local disk into an **encrypted remote backend** (S3 + DynamoDB lock, with
   SSE). Add `*.tfstate*` to `.gitignore`.
4. Consider scrubbing history (e.g. `git filter-repo`) once keys are rotated.

### A2. OIDC bucket is world-readable (acceptable, but understand it)

`komebacklabs-oidc-bucket` is intentionally public for `.well-known/*` (JWKS + discovery).
That's correct — public keys are meant to be public — but keep the bucket scoped to only
those objects and avoid putting anything else in it.

---

## B. Cost-aware infrastructure improvements

The current bill is ~$42/month (see the migration doc's cost summary). These keep it there
or lower while improving robustness.

| Improvement | Benefit | Cost impact |
|-------------|---------|-------------|
| **Automate the full bootstrap** (Helm, Traefik, cert-manager, pod-identity-webhook, EBS CSI, ECR provider) into `user_data` or a second script | Today these are manual SSM steps after every rebuild; automation makes the node reproducible and disposable | $0 |
| **EBS snapshot backups (DLM)** for any PVC holding real data | Single node = single point of data loss; scheduled snapshots are cheap insurance | A few cents/GB-month |
| **ECR lifecycle policies** | Old image tags accumulate and cost storage; expire untagged/old images automatically | Saves a little, prevents creep |
| **Right-size the node** | If RAM/CPU headroom is consistently large, a smaller instance saves money; if you're tight, this is where the SPOF pressure shows | Potential savings |
| **t3a savings plan for cerebro-VM** | The migration doc notes ~$7.64/mo additional savings from a 3-yr partial-upfront commit | Net savings |
| **Move off Cloudflare Flexible SSL to origin TLS** (optional) | Flexible SSL leaves Cloudflare→origin unencrypted. cert-manager + Cloudflare Origin CA (or Let's Encrypt DNS-01) gives end-to-end TLS; port 443 + the `cert-manager` IRSA role are already prepared | $0 (uses free certs) |
| **Monitoring/alerting on a budget** | A lightweight uptime check (Cloudflare health check, or an external pinger) tells you when the single node is down | $0–low |

**SPOF acknowledgement:** the single-node design is a deliberate cost trade-off. Document it
as accepted risk. If a workload ever becomes important enough to need HA, that's the trigger
to reconsider (a second node + real load balancing costs materially more).

---

## C. Future-application improvements

- **Adopt the golden-path template** ([templates/](templates/)) as the standard so every app
  is consistent (namespace, IRSA SA, ESO, gp3, traefik) and avoids the hablatap-class bugs.
- **Move toward Helm charts or Kustomize** once you have 3+ apps — the migration of
  [../k8-manifest/applist.md](../k8-manifest/applist.md) apps will repeat the same shapes.
  A single parameterized chart beats many copied YAML trees.
- **Per-app IRSA roles** instead of the shared `k3s-app-role` for anything sensitive
  (least privilege; see D3).
- **Dedicated namespaces per app** once the IAM trust policy supports it (D3), for cleaner
  RBAC and resource quotas.
- **Set ResourceQuotas/LimitRanges** on `production` so one misbehaving app can't starve the
  node.
- **Standardize health endpoints and probes** (the new-app prompt enforces this).

---

## D. Terraform restructure & IAM cleanup (Question 4)

### D1. The problem

- Knowledge is split across `migration/`, `01_terraform/*.md`, and the `.tf` files, so the
  "truth" is hard to find.
- `irsa.tf` is one ~630-line file mixing four roles, two of which are dead.
- Real ARNs, account IDs, the EIP, and the OIDC bucket name are **hardcoded** throughout
  (e.g. in `iam.tf`, `irsa.tf`, the bootstrap script) instead of flowing from
  variables/locals/outputs.
- `terraform.tfstate` is local and committed.
- Dead code: `nlb.tf` (stub), `k3s-worker.sh` (two-node era), the ALB + external-dns IRSA
  roles and their outputs.

### D2. Proposed folder structure

A clearer, conventional layout (illustrative — adjust names to taste):

```
01_terraform/
  README.md                  # points at start-here/ as the narrative; this is the "how to run" doc
  main.tf                    # provider + module wiring + backend config
  variables.tf               # account_id, region, domain, oidc_bucket, eip_allocation_id, etc.
  locals.tf                  # derived names/ARNs built from variables (no hardcoding)
  outputs.tf                 # root outputs (node IPs, role ARNs)
  backend.tf                 # encrypted remote state (S3 + DynamoDB lock)
  modules/
    vpc/                     # vpc, subnet, igw, route table  (secrets move OUT of here)
    node/                    # was k8_nodes: ec2, eip, security group, bootstrap script
    iam/                     # instance role only
    irsa/                    # one file per role: app.tf, ebs_csi.tf  (alb/external-dns removed)
    oidc/                    # s3 oidc provider
    secrets/                 # secretsmanager secrets (values injected, not committed)
  docs/                      # move 00_instructions.md, 04_traefik.md, DNS.md here as reference
```

Key moves:
- Rename `k8_nodes` → `modules/node` (it's a single node now; the name is misleading).
- Split `irsa.tf` into one file per role and delete the two stale roles.
- Pull all literals (`654654567863`, bucket name, EIP, `komebacklabs.com`,
  `100.29.253.229`) into `variables.tf` + `locals.tf`; reference them everywhere, including
  templating the bootstrap script via `templatefile()` so the EIP isn't hardcoded in the
  shell.
- Carve Secrets Manager out of the VPC module into its own `secrets/` module, and stop
  committing values (see A1).
- Add `backend.tf` for encrypted remote state; `.gitignore` local state.

> This is a **restructure, not a rebehavior**. Done carefully with `terraform state mv` for
> renamed modules, it can be a no-op to the running infrastructure. Validate with
> `terraform plan` showing zero changes after each move.

### D3. IAM simplification / "open it up sensibly"

The current `k3s-app-role` was scoped tightly (namespaces `default`/`production`/`staging`;
resources limited to `komebacklabs-app-*`, `k3s/*`). That tightness is what caused the
hablatap namespace mismatch. Options, with trade-offs:

| Option | What | Trade-off |
|--------|------|-----------|
| **Broaden the trust policy** | Add the namespaces you actually use (or use a wildcard `system:serviceaccount:*:*` for the lab) | Simpler onboarding; weaker isolation. Acceptable for a homelab, not for prod. |
| **Broaden resource scope** | Widen Secrets Manager from `k3s/*` if you outgrow the prefix, or add more services | Fewer surprises; larger blast radius. Keep a prefix convention. |
| **Keep tight, document loudly** | Leave scopes as-is, make Rule 1 in [02](02-writing-manifests.md) the loud guardrail | Best security; requires discipline (use `production`). |
| **Per-app roles (long term)** | A role per app, each least-privileged | Best isolation; most Terraform. Worth it for sensitive apps. |

**Recommendation for this lab:** keep the `k3s/` and `komebacklabs-app-*` prefixes, but make
the namespace trust explicit and generous enough for your real namespaces (at minimum keep
`production`), and document the convention. Reserve per-app roles for anything that touches
data you'd be unhappy to leak.

### D4. Dead-resource cleanup checklist

Safe to remove (all currently unused after the single-node migration):
- [ ] `aws_iam_role.alb_ingress_controller` + `aws_iam_policy.aws_load_balancer_controller`
      + attachment + the two outputs in [../01_terraform/k8_nodes/outputs.tf](../01_terraform/k8_nodes/outputs.tf)
      and `irsa.tf` (~200 lines).
- [ ] `aws_iam_role.external_dns` + `aws_iam_policy.external_dns` + attachment + output
      (DNS is Cloudflare now).
- [ ] [../01_terraform/k8_nodes/nlb.tf](../01_terraform/k8_nodes/nlb.tf) (already just a stub comment).
- [ ] [../01_terraform/k8_nodes/k3s-worker.sh](../01_terraform/k8_nodes/k3s-worker.sh) (two-node era).
- [ ] The unused `vpc_azs` variable noted in the migration backlog.
- [ ] Stale ALB/NLB ARN files in [../01_terraform/arn-outputs/](../01_terraform/arn-outputs/)
      (`alb_role_arn.txt`, `acm_arn.txt`, `route53-zoneID.txt`) once you confirm nothing reads them.

Each removal should show a clean, expected `terraform plan` (destroy of the unused role/policy
only) before applying.

---

## E. Suggested priority order

1. 🔴 **A1** rotate keys + get values out of code/state.
2. **D4** delete dead IAM/files (low risk, immediate clarity).
3. **B: automate bootstrap** (makes the node reproducible — everything else gets easier).
4. **D2/D3** restructure Terraform + de-hardcode + remote state.
5. **C: golden-path template + Helm** as you bring `applist.md` apps online.
6. **B: backups, ECR lifecycle, optional origin TLS** as polish.

See [reference.md](reference.md) for the canonical values these changes touch.

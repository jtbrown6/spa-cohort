# 02 — Writing Manifests for This Cluster

This guide answers **Question 2: I want to build a new app and have it integrate cleanly —
how do routing, DNS, and manifests work, and what are the nuances?**

The good news: because DNS is already a wildcard and the platform pieces (Traefik, ESO,
EBS CSI, IRSA) are already installed, deploying an app is mostly about following a small
set of **cluster-specific conventions**. Get these right and your app "just works." Get one
wrong and you hit a specific, predictable failure. This page is that checklist, with the
reasoning behind each rule.

> Want a working starting point instead of reading rules? Copy the golden-path template in
> [templates/](templates/) and fill in the env vars. This page explains *why* the template
> looks the way it does.

---

## The 9 rules (non-negotiable conventions)

### Rule 1 — Deploy into `production` (or `default`/`staging`)

The `k3s-app-role` IRSA trust policy only trusts ServiceAccounts in these three namespaces:

```
system:serviceaccount:default:*
system:serviceaccount:production:*
system:serviceaccount:staging:*
```

If you deploy into any other namespace, your pod's ServiceAccount **cannot assume**
`k3s-app-role`, so External Secrets can't fetch secrets and any AWS SDK call fails. **Use
`production` for real apps.** (If you truly need a new namespace, that's an IAM change — see
[04-improvements.md](04-improvements.md).)

> This is exactly the bug recorded in
> [../k8-manifest/hablatap/REVIEW_FINDINGS.md](../k8-manifest/hablatap/REVIEW_FINDINGS.md):
> the manifests originally used a `hablatap` namespace that the role doesn't trust.

### Rule 2 — Every pod needs `nodeSelector: node-role.kubernetes.io/worker: "true"`

The single node is labeled `node-role.kubernetes.io/worker=true`, and Traefik + the app
manifests select on it. Always include:

```yaml
spec:
  template:
    spec:
      nodeSelector:
        node-role.kubernetes.io/worker: "true"
```

Omitting it usually still works today (only one node), but including it keeps manifests
portable and matches the documented pattern. It is **required** if you ever add nodes.

### Rule 3 — Use a ServiceAccount annotated for IRSA

Any pod that talks to AWS (Secrets Manager, S3, SSM Parameter Store) — including pods that
rely on External Secrets — must run as a ServiceAccount annotated with the app role:

```yaml
apiVersion: v1
kind: ServiceAccount
metadata:
  name: <app>-sa
  namespace: production
  annotations:
    eks.amazonaws.com/role-arn: arn:aws:iam::654654567863:role/k3s-app-role
```

Then reference it: `spec.template.spec.serviceAccountName: <app>-sa`.

### Rule 4 — Secrets come from AWS Secrets Manager via External Secrets

Never hardcode secrets. The pattern is a `SecretStore` (authenticates to AWS using your
IRSA ServiceAccount) plus an `ExternalSecret` (maps an AWS secret to a Kubernetes Secret):

```yaml
apiVersion: external-secrets.io/v1beta1
kind: SecretStore
metadata:
  name: aws-secretsmanager
  namespace: production
spec:
  provider:
    aws:
      service: SecretsManager
      region: us-east-1
      auth:
        jwt:
          serviceAccountRef:
            name: <app>-sa
---
apiVersion: external-secrets.io/v1beta1
kind: ExternalSecret
metadata:
  name: <app>-secrets
  namespace: production
spec:
  refreshInterval: 1h
  secretStoreRef:
    name: aws-secretsmanager
    kind: SecretStore
  target:
    name: <app>-secrets          # <-- the Kubernetes Secret that gets created
    creationPolicy: Owner
  data:
  - secretKey: openai_api_key     # key inside the Kubernetes Secret
    remoteRef:
      key: k3s/openai-api-key     # path in AWS Secrets Manager (must be under k3s/)
```

Then your Deployment consumes it. **The Secret name your Deployment references must equal
the `target.name` above** — see the hablatap caveat below for how this goes wrong.

> New secrets must live under the `k3s/` prefix in Secrets Manager, because `k3s-app-role`
> only grants `secretsmanager:GetSecretValue` on `arn:aws:secretsmanager:*:*:secret:k3s/*`.

### Rule 5 — Expose with an `Ingress` using `ingressClassName: traefik`

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: <app>-ingress
  namespace: production
spec:
  ingressClassName: traefik
  rules:
  - host: <app>.komebacklabs.com
    http:
      paths:
      - path: /
        pathType: Prefix
        backend:
          service:
            name: <app>-frontend
            port:
              number: 80
```

You do **not** create DNS records, and you do **not** configure TLS — the wildcard already
resolves to the node and Cloudflare handles TLS. The Ingress host just has to be a real
first-level name under `komebacklabs.com` that isn't reserved (Rule 9).

### Rule 6 — Services are `ClusterIP`

Apps stay internal. Traefik is the only thing that faces the network. Use `type: ClusterIP`
(the default) for every Service. Never use `type: LoadBalancer` (klipper is disabled) and
avoid `NodePort` (the NLB that needed it is gone).

### Rule 7 — Use the `gp3` StorageClass for PVCs

```yaml
spec:
  storageClassName: gp3
  accessModes: ["ReadWriteOnce"]
```

`gp3` is the only (default) StorageClass. **Do not use `ebs-gp3` or `gp2`** — they don't
exist here and the PVC will hang in `Pending`.

### Rule 8 — Pin images to ECR with explicit tags; set requests/limits

- Image refs look like
  `654654567863.dkr.ecr.us-east-1.amazonaws.com/<app>/<component>:<tag>`.
- **Use real, immutable tags** (e.g. a date or git SHA), not `:latest`. `:latest` makes
  rollbacks and "what's actually running" ambiguous.
- No `imagePullSecrets` needed (the node pulls via its instance role).
- Always set `resources.requests` and `resources.limits`. On an 8 GB single node,
  one unbounded pod can starve everything else. Use the hablatap values as a sane baseline
  (backend ~256Mi/200m request, frontend ~64Mi/50m request).

### Rule 9 — Pick a hostname that isn't reserved by Cloudflare Zero Trust

The public wildcard catches every first-level name, but several are claimed by Cloudflare
Zero Trust tunnels (e.g. `ide.`, `remote.`, `iac.`). Do not reuse them as Ingress hosts.
The full reserved list is in [reference.md](reference.md). Safe examples:
`hablatap.komebacklabs.com`, `api.komebacklabs.com`, `notes.komebacklabs.com`.

---

## The single-node constraints to design around

| Constraint | Consequence | What to do |
|------------|-------------|------------|
| One node, one AZ | No HA; a reboot is downtime | Keep workloads stateless where possible; accept the SPOF for a homelab |
| EBS PVC is `ReadWriteOnce` + AZ-bound | A Deployment mounting a PVC can't scale past 1 replica | Use `replicas: 1` for PVC-backed apps, or externalize state (S3, managed DB) |
| 8 GB RAM total (minus system/k3s/Traefik) | Easy to over-commit | Always set requests/limits; be conservative |
| `WaitForFirstConsumer` binding | PVC stays `Pending` until a pod schedules | Normal — don't panic if a fresh PVC isn't `Bound` yet |

---

## The standard set of manifests for an app

A typical app on this cluster is 8–10 small documents. Order matters for first apply:

```mermaid
flowchart TD
    ns["Namespace (use production)"] --> sa["ServiceAccount (IRSA annotated)"]
    sa --> ss["SecretStore"]
    ss --> es["ExternalSecret -> creates K8s Secret"]
    sa --> pvc["PVC (gp3) — if stateful"]
    cm["ConfigMap (nginx, etc.)"] --> fe
    es --> be["Backend Deployment + Service"]
    pvc --> be
    be --> fe["Frontend Deployment + Service"]
    fe --> ing["Ingress (traefik) -> hostname"]
```

Apply order (so dependencies exist first):
namespace → serviceaccount → secretstore/externalsecret → pvc → configmap →
backend deployment+service → frontend deployment+service → ingress.

Use the ready-made [templates/app.yaml.tmpl](templates/app.yaml.tmpl), which encodes all of
the above with environment variables so nothing is hardcoded.

---

## Learn from the example app — `hablatap` (and its real bugs)

[../k8-manifest/hablatap/](../k8-manifest/hablatap/) is a real two-tier app (nginx frontend
+ Node backend) and a good structural reference. **However, it currently contains several
known issues** — they're great teaching examples of exactly the rules above. Do **not**
copy it blindly:

| Issue | File | Why it breaks | Correct per this guide |
|-------|------|---------------|------------------------|
| Wrong StorageClass | [pvc.yaml](../k8-manifest/hablatap/pvc.yaml) uses `ebs-gp3` | No such StorageClass → PVC stuck `Pending` | Rule 7: use `gp3` |
| Secret name mismatch | [deployment-backend.yaml](../k8-manifest/hablatap/deployment-backend.yaml) reads Secret `openai-key`, but [external-secret.yaml](../k8-manifest/hablatap/external-secret.yaml) creates `hablatap-secrets` | Backend can't find the Secret → pod won't start | Rule 4: the `secretKeyRef.name` must equal `ExternalSecret.target.name` |
| Legacy ingress host | [ingress.yaml](../k8-manifest/hablatap/ingress.yaml) uses `voice-tutor.cloud.komebacklabs.com` | Nested `*.cloud.` isn't covered by free Cloudflare SSL and reflects the old Route53 design | Rule 5/9: use a first-level host like `hablatap.komebacklabs.com` |
| Empty file | `svc.yaml` is 0 bytes | Noise; services are already split into backend/frontend | Delete it |
| API version drift | ExternalSecret uses `external-secrets.io/v1beta1` | Newer ESO may prefer `v1` | Verify with `kubectl api-resources \| grep externalsecret` and match the installed CRD version |

> These caveats are documented, not auto-fixed, on purpose — the live manifests are left
> untouched so you can see the "before." The corrected, internally-consistent version is in
> [templates/app.yaml.tmpl](templates/app.yaml.tmpl).

---

## Env-variables-first: keep configuration out of YAML

Prefer environment variables and template substitution over hardcoded values, so the same
manifest works across apps and environments:

- **Non-secret config** (ports, hostnames, image tags, namespace) → render from env vars
  with `envsubst` (see [templates/README.md](templates/README.md)) or pass through your
  CI/CD. Inside the pod, surface them as plain `env:` entries.
- **Secret config** (API keys, DB passwords) → AWS Secrets Manager → External Secrets →
  `secretKeyRef`. Never as literal `env.value` and never committed to git.
- **Per-app, frequently-changed bits** (nginx routing) → ConfigMap, so you can change
  routing without rebuilding the image.

The rule of thumb: **if a value differs between two apps or two deploys, it should be a
variable or a Secret, not a literal in the YAML.**

---

## Quick verification after deploying

```bash
# from cerebro-VM
kubectl get pods -n production
kubectl get externalsecret -n production          # SecretSynced should be True
kubectl get pvc -n production                      # Bound (after a pod schedules)
kubectl get ingress -n production                  # host listed
kubectl describe ingress <app>-ingress -n production

# end-to-end (after ~30s for Cloudflare)
curl -I https://<app>.komebacklabs.com             # expect HTTP/2 200
```

Common failure → cause map:

- Pod `Pending` → missing `worker` label/nodeSelector, or PVC `Pending` (wrong StorageClass).
- `ImagePullBackOff` → tag/repo doesn't exist (not a manifest problem; see guide 01 §8).
- ExternalSecret not `SecretSynced` → wrong namespace (Rule 1) or AWS secret not under `k3s/`.
- `525 SSL handshake failed` from Cloudflare → SSL mode must be **Flexible** (origin is HTTP).
- `404` from Traefik → Ingress host typo or `ingressClassName` not `traefik`.

Ready to start something new? See [03-new-app-prompt.md](03-new-app-prompt.md).

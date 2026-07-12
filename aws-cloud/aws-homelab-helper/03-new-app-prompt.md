# 03 — Starting a New Application

This page gives you two copy-paste prompts and a pre-flight checklist so a new app is
"cluster-shaped" from day one — not retrofitted painfully at deploy time.

- **Prompt A** — for when you're **writing a brand-new app from scratch** and want it
  designed for this hosting environment from the first commit.
- **Prompt B** — for when the app **already exists** and you want to **deploy it** here.

Both assume the platform described in [01-infrastructure.md](01-infrastructure.md) and the
rules in [02-writing-manifests.md](02-writing-manifests.md).

---

## Prompt A — Design a new app for this environment (use while coding)

> Paste this to your coding assistant (or use it as your own design checklist) **before**
> you start building, so the app is born compatible with the cluster.

```
I am building a new application that will be deployed to a single-node k3s cluster on AWS
(homelab). Design and implement the app so it fits this environment from the start. Hard
constraints and conventions you MUST follow:

ARCHITECTURE / RUNTIME
- The app will run as containers in Kubernetes on ONE node (8 GB RAM, 2 vCPU shared with
  the whole cluster). Keep memory/CPU modest and set sensible resource requests/limits.
- Prefer a stateless backend. If you need persistence, assume a single ReadWriteOnce EBS
  volume (one replica only) OR an external store (S3 / managed DB). Do NOT assume
  multi-replica shared storage.
- Expose exactly one HTTP entrypoint (a frontend or an API) on a well-known container port.
  Internal services talk to each other over ClusterIP DNS names, not the public internet.

CONFIGURATION
- Read ALL configuration from environment variables. No hardcoded hostnames, ports, URLs,
  bucket names, or credentials anywhere in the code.
- Read ALL secrets (API keys, DB passwords) from environment variables that will be
  injected from Kubernetes Secrets at runtime. Never bake secrets into the image, code, or
  committed config. Provide a .env.example listing every variable.
- Make the listen port and any upstream URLs configurable via env vars with sane defaults.

HTTP / NETWORKING
- Provide a health check endpoint (e.g. GET /health or /api/health) that returns 200 when
  ready. Kubernetes liveness/readiness probes will call it.
- The app sits behind Cloudflare (which terminates TLS) and Traefik. So serve plain HTTP
  inside the container; do NOT try to manage TLS certs in the app. Respect
  X-Forwarded-Proto / X-Forwarded-For headers when generating URLs or logging client IPs.
- Keep request bodies and timeouts reasonable; if you handle uploads or long AI calls, make
  limits/timeouts configurable.

CONTAINER
- Produce a small, multi-stage Dockerfile targeting linux/amd64. Run as non-root.
- Expose the port via EXPOSE and document it. Include a container HEALTHCHECK.
- The image will be pushed to AWS ECR and pulled by tag (date or git SHA), never :latest.

DELIVERABLES
- Source code, Dockerfile(s), a .env.example, and a short README describing every env var
  and the health endpoint(s). Do not write Kubernetes manifests yet — those come from the
  cluster's golden-path template.

Ask me for the app's purpose and tech stack, then build it within these constraints.
```

Why these constraints map to the platform:

| Constraint in the prompt | Platform reason |
|--------------------------|-----------------|
| Env-vars-only config, `.env.example` | Manifests are rendered from env vars; nothing hardcoded ([02](02-writing-manifests.md)). |
| Secrets from env injected by K8s | Comes from Secrets Manager → External Secrets → Secret → env ([01 §7](01-infrastructure.md)). |
| Plain HTTP, trust `X-Forwarded-*` | Cloudflare terminates TLS; Traefik forwards HTTP ([01 §10](01-infrastructure.md)). |
| Health endpoint | Liveness/readiness probes in every Deployment. |
| Single RWO volume / stateless | Single node, AZ-bound EBS, RWO ([01 §9](01-infrastructure.md)). |
| Modest resources | 8 GB shared node. |
| amd64, non-root, ECR, tagged | Node arch + ECR pull path ([01 §8](01-infrastructure.md)). |

---

## Prompt B — Deploy an existing app to the cluster

> Paste this when the app is built and you want manifests + a deploy plan.

```
Help me deploy an existing containerized app to my single-node k3s cluster on AWS.
Generate Kubernetes manifests by filling in the golden-path template at
start-here/templates/app.yaml.tmpl and give me the exact apply order. Follow ALL of these
cluster rules:

- Namespace MUST be `production` (the k3s-app-role IRSA trust policy only trusts
  default/production/staging).
- Every pod sets nodeSelector node-role.kubernetes.io/worker: "true".
- Pods that need AWS use a ServiceAccount annotated:
  eks.amazonaws.com/role-arn: arn:aws:iam::654654567863:role/k3s-app-role
- Secrets come from AWS Secrets Manager under the k3s/ prefix, surfaced via a
  SecretStore + ExternalSecret. The Deployment's secretKeyRef.name MUST equal the
  ExternalSecret target.name.
- Services are ClusterIP. Ingress uses ingressClassName: traefik with host
  <name>.komebacklabs.com (a first-level name, NOT under *.cloud., and NOT a reserved
  Zero Trust name — check start-here/reference.md).
- PVCs (only if stateful) use storageClassName: gp3, accessModes [ReadWriteOnce],
  replicas: 1.
- Images are ECR refs (654654567863.dkr.ecr.us-east-1.amazonaws.com/<app>/<comp>:<tag>)
  with explicit tags; no imagePullSecrets needed.
- Set resources.requests and resources.limits on every container.

Here are my app details: <name, components, ports, container images/tags, which secrets it
needs from k3s/*, whether it needs persistence, and the desired hostname>.
Produce: the rendered manifests and the kubectl apply sequence.
```

---

## Pre-flight checklist (run through this before `kubectl apply`)

**Naming & DNS**
- [ ] Chosen hostname is a first-level `*.komebacklabs.com` name (e.g. `notes.komebacklabs.com`).
- [ ] Hostname is **not** in the reserved Zero Trust list ([reference.md](reference.md)).
- [ ] No new DNS record needed — the wildcard already resolves. (Confirm with `dig`.)

**Identity & secrets**
- [ ] Namespace is `production` (or `default`/`staging`).
- [ ] ServiceAccount is annotated with `k3s-app-role`.
- [ ] Every secret exists in Secrets Manager under `k3s/<name>`
      (`aws secretsmanager describe-secret --secret-id k3s/<name>`).
- [ ] `ExternalSecret.target.name` == the Secret name your Deployment references.

**Workload**
- [ ] `nodeSelector` worker label on every pod template.
- [ ] `resources.requests`/`limits` set; totals fit comfortably under ~6 GB usable.
- [ ] Liveness/readiness probes point at a real health path.
- [ ] If stateful: `storageClassName: gp3`, `ReadWriteOnce`, `replicas: 1`.
- [ ] Image is an ECR ref with an explicit, existing tag (verify it's pushed).

**Edge / TLS**
- [ ] Cloudflare SSL mode is **Flexible** (origin serves HTTP on :80). Otherwise expect a
      `525` handshake error.
- [ ] App serves plain HTTP in-container and trusts `X-Forwarded-*`.

**Apply order**
- [ ] namespace → serviceaccount → secretstore/externalsecret → pvc → configmap →
      backend deploy+svc → frontend deploy+svc → ingress.

---

## The build-and-push-to-ECR flow (reference)

```bash
# 1. Build for the node's architecture (amd64) and tag with a date/SHA
docker build --platform linux/amd64 \
  -f Dockerfile.backend \
  -t 654654567863.dkr.ecr.us-east-1.amazonaws.com/<app>/backend:$(date +%Y%m%d) .

# 2. Log in to ECR (uses your local AWS creds / cerebro-VM creds)
aws ecr get-login-password --region us-east-1 \
  | docker login --username AWS --password-stdin \
    654654567863.dkr.ecr.us-east-1.amazonaws.com

# 3. (First time only) create the repo
aws ecr create-repository --repository-name <app>/backend --region us-east-1 || true

# 4. Push
docker push 654654567863.dkr.ecr.us-east-1.amazonaws.com/<app>/backend:$(date +%Y%m%d)

# 5. Update the image tag in your manifest / .env and apply
```

> You need a machine that can build images (amd64). cerebro-VM or a small build box works;
> the k3s node itself is not your build server. See
> [../k8-manifest/applist.md](../k8-manifest/applist.md) for the broader build/registry plan.

Next: cost and structural improvements in [04-improvements.md](04-improvements.md).

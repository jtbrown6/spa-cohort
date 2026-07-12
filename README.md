# Spanish Notes

A React + Vite single-page app for browsing, searching, and studying personal Spanish-learning notes, organized by week and lesson. It's mobile-first and built to be self-hosted.

## Features

- Documentation-style reading UI over ~44 weeks of notes
- Search and All / Favorites / Unread filters
- Progress tracking (read + favorites), saved locally in your browser
- Tap-to-hear pronunciation via the browser's built-in speech synthesis (no API keys, no cost)
- Conjugation reference tables
- Installable as a PWA

## Tech stack

- React 19 + Vite 6 + TypeScript
- Tailwind and React are loaded from CDNs at runtime (via `index.html`), so no local Tailwind build step
- Content lives in `src/data.ts`; state persists to `localStorage`

## Run with Docker (recommended)

**Prerequisites:** Docker + Docker Compose.

```bash
docker compose up -d --build
```

Then open http://localhost:8080.

### How it works

- A multi-stage `Dockerfile` builds the app with Node 22, then serves the static output with nginx.
- `nginx.conf` handles SPA routing (fallback to `index.html`), asset caching, and gzip.
- `docker-compose.yml` maps host port `8080` to container port `80`.
- **Note:** because Tailwind and React load from CDNs, the container needs outbound internet access to render. It is not fully offline/air-gapped.

## Run locally (dev)

**Prerequisites:** Node.js.

```bash
npm install
npm run dev
```

Other scripts: `npm run build` (production build) and `npm run preview` (preview the build).

## Deploy to AWS k3s

Static SPA (nginx) on the single-node k3s homelab. Host: `notes.komebacklabs.com`. Manifests live in [`k8-manifest/`](k8-manifest/).

### Prerequisites

- Build machine with Docker (amd64) — e.g. cerebro-VM (not the k3s node)
- AWS creds that can push to ECR in `us-east-1`
- `kubectl` pointed at the cluster kubeconfig (from cerebro-VM)

### Build and push to ECR

```bash
# From the spa-cohort repo root
aws ecr create-repository --repository-name spanish-notes/frontend --region us-east-1 || true

TAG=$(date +%Y%m%d)
IMAGE=654654567863.dkr.ecr.us-east-1.amazonaws.com/spanish-notes/frontend:$TAG

docker build --platform linux/amd64 -t "$IMAGE" .

aws ecr get-login-password --region us-east-1 \
  | docker login --username AWS --password-stdin \
    654654567863.dkr.ecr.us-east-1.amazonaws.com

docker push "$IMAGE"
```

Update the image tag in [`k8-manifest/deployment.yaml`](k8-manifest/deployment.yaml) to match `$TAG` before apply.

### Apply order

```bash
# Namespace (once)
kubectl create namespace production --dry-run=client -o yaml | kubectl apply -f -

# Workload then edge
kubectl apply -f k8-manifest/deployment.yaml
kubectl apply -f k8-manifest/service.yaml
kubectl apply -f k8-manifest/ingress.yaml
```

Or all at once:

```bash
kubectl apply -f k8-manifest/
```

### Verify

```bash
kubectl get pods,svc,ingress -n production -l app=spanish-notes
kubectl get pods -n production -l app=spanish-notes -w   # until Ready

curl -I https://notes.komebacklabs.com                  # expect HTTP/2 200
curl -s https://notes.komebacklabs.com/health           # expect healthy
```

Cloudflare SSL mode must stay **Flexible** (origin serves plain HTTP on :80). No new DNS record is needed — `*.komebacklabs.com` already points at the node EIP.

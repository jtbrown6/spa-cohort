# Golden-Path Manifest Template

A single, env-driven manifest set that already follows every cluster convention in
[../02-writing-manifests.md](../02-writing-manifests.md). Render it with your values and
apply. Run all commands from **cerebro-VM** (it has kubectl + the kubeconfig).

## Files

| File | Purpose |
|------|---------|
| [app.yaml.tmpl](app.yaml.tmpl) | The full manifest set with `${VAR}` placeholders. |
| [.env.example](.env.example) | Every variable the template consumes, with safe defaults. |
| this README | How to render and apply. |

## What's in the template

Namespace, ServiceAccount (IRSA-annotated), SecretStore + ExternalSecret, PVC (`gp3`), an
nginx ConfigMap, backend + frontend Deployments (with the `worker` nodeSelector and
resource requests/limits), two ClusterIP Services, and a Traefik Ingress. It is internally
consistent — the Deployment's `secretKeyRef.name` matches the `ExternalSecret.target.name`,
the StorageClass is `gp3`, the namespace is IRSA-trusted, and the hostname is first-level.

## Render & apply

```bash
# 1. Copy and edit your values
cp .env.example .env
$EDITOR .env

# 2. Load them into your shell
set -a; source .env; set +a

# 3. Render (envsubst substitutes ${VARS}); review before applying
envsubst < app.yaml.tmpl > /tmp/${APP_NAME}.yaml
less /tmp/${APP_NAME}.yaml

# 4. Pre-flight: confirm prerequisites exist
aws secretsmanager describe-secret --secret-id "$AWS_SECRET_ID" --region "$AWS_REGION"
kubectl get storageclass gp3
kubectl get ingressclass traefik

# 5. Apply (the template is ordered so dependencies come first)
kubectl apply -f /tmp/${APP_NAME}.yaml

# 6. Verify
kubectl get pods -n "$NAMESPACE"
kubectl get externalsecret -n "$NAMESPACE"     # SecretSynced should be True
kubectl get ingress -n "$NAMESPACE"
curl -I https://${APP_HOSTNAME}                 # expect HTTP/2 200 (after ~30s)
```

> No `envsubst`? It ships with gettext: `brew install gettext` (mac) or
> `apt-get install gettext-base` (Ubuntu). Alternatively, copy `app.yaml.tmpl`, hand-edit
> the placeholders, and `kubectl apply` the result.

## Customizing

- **Stateless app?** Delete the `PersistentVolumeClaim` document and the `volumes` /
  `volumeMounts` blocks in the backend Deployment.
- **API-only (no frontend)?** Delete the frontend Deployment, its Service, and the nginx
  ConfigMap; point the Ingress `backend.service.name` at `${APP_NAME}-backend` and its port.
- **Multiple secrets?** Add more entries under `ExternalSecret.spec.data` and more
  `secretKeyRef` env vars in the Deployment.
- **More than one replica?** Only safe if the Deployment does **not** mount the RWO PVC
  (single node, AZ-bound EBS). Keep PVC-backed Deployments at `replicas: 1`.

## Common pitfalls (all pre-handled by this template)

- Namespace not trusted by `k3s-app-role` → here it's `production` by default.
- `secretKeyRef` name ≠ ExternalSecret target → here both are `${APP_NAME}-secrets`.
- Wrong StorageClass → here it's `gp3`.
- Missing `worker` nodeSelector → present on both Deployments.
- TLS on origin → none; Cloudflare terminates TLS (keep SSL mode **Flexible**).

See [../reference.md](../reference.md) for the reserved hostname list and all canonical values.

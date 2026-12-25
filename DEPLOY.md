# Deploying Khelo

**Live at https://khelo.shobitpuri.com since 2026-12-22.** What runs there, and how to update it, is in the homelab repo: `kubernetes/apps/khelo/khelo/README.md`. The `k8s/` folder here is only an example.

This is a short guide for the agent that deploys Khelo to the homelab Kubernetes cluster. HANDOVER.md has the full background.

## What runs

One small Node.js container (node:22-alpine with the `ws` package). It does three things on port 8080:

- `/` and every file under `web/`: the app, as plain ES modules (HTML, CSS and JS are gzipped when the browser accepts it). A missing file with an extension gets 404; any other path redirects to `/` and keeps the query string, so `/?room=ABCD` keeps working.
- `/healthz`: answers `ok`. The app also uses this to decide whether to show "Play together on a TV".
- `/ws`: the WebSocket relay that connects the TV screen to the phones.

Rooms live in memory. **Run exactly one replica** (the Deployment uses `replicas: 1` and `Recreate`). A restart ends any games in progress, and the TV makes a fresh room when it reconnects.

## Where it goes

- Host: `khelo.shobitpuri.com` (`games.shobitpuri.com` is already taken). If you pick another name, change it only in `k8s/ingress.yaml`. The app reads its own address from the browser, so it needs no other change.
- Namespace: `khelo`.

## Steps

1. Build and push the image from the repo root:
   ```sh
   docker build --tag REGISTRY/khelo:3.2.0 .
   docker push REGISTRY/khelo:3.2.0
   ```
   For a single-node homelab without a registry, import the image into the node instead (for example `k3s ctr images import`, or `kind load docker-image`) and set `imagePullPolicy: IfNotPresent`.
2. In `k8s/`, replace these placeholders:
   - `REGISTRY/khelo:3.2.0` in `deployment.yaml`.
   - `INGRESS_CLASS` in `ingress.yaml`: use the class the cluster's other `*.shobitpuri.com` apps use (`kubectl get ingressclass`).
   - `CLUSTER_ISSUER` in `ingress.yaml`: use the cert-manager issuer those apps use (`kubectl get clusterissuer`). If TLS ends at Cloudflare or a wildcard certificate is already in place, drop the annotation and the `tls` block, or point `secretName` at the existing wildcard secret, matching how the other apps do it.
3. Apply:
   ```sh
   kubectl apply --kustomize k8s
   kubectl --namespace khelo rollout status deployment/khelo
   ```
4. DNS and Cloudflare: add `khelo` the same way as the other homelab apps (proxied A/CNAME record, or a route in the existing Cloudflare Tunnel that points at the ingress or at `http://khelo.khelo.svc.cluster.local`). Cloudflare proxies WebSockets with no extra setting.

## Timeouts

Phones and the TV stay connected for a whole game. The server pings every client every 25 seconds, which keeps the connection under Cloudflare's 100-second idle limit and most proxies' defaults.

- ingress-nginx: the annotations in `ingress.yaml` raise the read and send timeouts to an hour.
- Traefik: WebSockets work with no change. Remove the two nginx annotations if you like; they are ignored.

## Check that it works

```sh
curl https://khelo.shobitpuri.com/healthz      # prints ok
```

Then open `https://khelo.shobitpuri.com/#big` on a laptop. A four-letter code and a QR code should appear. Scan the QR code with a phone, type a name and join: the name shows up on the laptop. If the code never appears, the WebSocket at `/ws` is blocked: check the ingress class, and the proxy's WebSocket settings.

## Scaling

Keep one replica. Rooms live in the server's memory, so a TV and its phones must reach the same pod, and with several replicas behind one Service they would land on different pods and fail to find each other. One pod measured 600 busy rooms (4,200 connections) at 22% of a core and 113 MB. The 256Mi memory limit allows roughly 1,500 such rooms. In practice your home connection's upload speed runs out first: a busy six-phone room sends about 10 KB/s.

## Updating

There is no build step. The image copies `web/` as it is. After a change, build and push a new image tag and update `deployment.yaml`.

## Settings

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `8080` | HTTP and WebSocket port |
| `PUBLIC_DIR` | `../web` next to `server.js` (the image sets `/app/web`) | Folder served as the site |

Sending `SIGHUP` reloads every file in the site folder without dropping rooms (handy in development).

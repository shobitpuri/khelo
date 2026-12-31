# Deploying Khelo

**Live at https://khelo.shobitpuri.com since 2026-12-22.** What runs there, and how to update it, is in the homelab repo: `kubernetes/apps/khelo/khelo/README.md`. The `k8s/` folder here is only an example.

This is a short guide for the agent that deploys Khelo to the homelab Kubernetes cluster. HANDOVER.md has the full background.

## What runs

One small Node.js container (node:22-alpine with the `ws`, `iovalkey` and `pg` packages). It does three things on port 8080:

- `/` and every file under `web/`: the app, as plain ES modules (HTML, CSS and JS are gzipped when the browser accepts it). A missing file with an extension gets 404; any other path redirects to `/` and keeps the query string, so `/?room=ABCD` keeps working.
- `/healthz`: answers `ok`. The app also uses this to decide whether to show "Play together on a TV".
- `/ws`: the rooms. The server runs the games; every device is a window onto its room.

Rooms are kept in Valkey when `STORE_URL` is set. Then running games survive updates and crashes, and more than one replica works. Without it, rooms live in memory: **run exactly one replica**, and a restart ends running games.

## Where it goes

- Host: `khelo.shobitpuri.com` (`games.shobitpuri.com` is already taken). If you pick another name, change it only in `k8s/ingress.yaml`. The app reads its own address from the browser, so it needs no other change.
- Namespace: `khelo`.

## Steps

1. Build and push the image from the repo root:
   ```sh
   docker build --tag REGISTRY/khelo:5.7.0 .
   docker push REGISTRY/khelo:5.7.0
   ```
   For a single-node homelab without a registry, import the image into the node instead (for example `k3s ctr images import`, or `kind load docker-image`) and set `imagePullPolicy: IfNotPresent`.
2. In `k8s/`, replace these placeholders:
   - `REGISTRY/khelo:5.7.0` in `deployment.yaml`.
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

With `STORE_URL` and `ADDRESS` set, any replica can take any connection and any room. An update hands running games to the new pod: use `RollingUpdate` with `maxUnavailable: 0`, and `terminationGracePeriodSeconds: 20`. Players notice a blink (0.2 s in the tests); after a crash, about 5 s.

Rooms need no disk: a room is a few KB and is forgotten after an hour without players. If Valkey stops, running games go on in memory. The numbers of the back room do need one, so run Valkey with a small volume (1 GB is plenty) and `--save "" --appendonly yes --dir /data --maxmemory 128mb --maxmemory-policy noeviction`, as in `k8s/valkey.yaml`.

More replicas on one machine don't make play faster. They let updates happen mid-game.

## The back room

The owner's private page: who plays now, how long, which games, and who comes back. It does not exist until it has a password.

1. Choose a password of 12 characters or more, and put it in a secret:
   ```sh
   kubectl --namespace khelo create secret generic khelo-back-room --from-literal=password='...'
   ```
   `deployment.yaml` reads it as `BACK_ROOM_PASSWORD`. Restart the deployment after a change. A new password signs everyone out.
2. Open `/back-room`. To hide it better, set `BACK_ROOM_PATH` to another address.
3. For cities instead of countries: in Cloudflare, turn on **Rules > Settings > Managed Transforms > Add visitor location headers**.

Counting starts with the update, not with the password. Until Valkey has a disk, the page warns that the numbers can be lost.

## Accounts

Optional. Without a database there is no trace of accounts, and everything else works. When the database is away, people play as guests, and results wait until it is back.

1. A Postgres 16 or 17 with an empty database and a user that may make tables in it. Khelo makes and updates its own tables. 2 GB is plenty.
2. Put its address in a secret, read by `deployment.yaml` as `DATABASE_URL`:
   ```sh
   kubectl --namespace khelo create secret generic khelo-database --from-literal=url='postgres://khelo:...@khelo-postgres:5432/khelo'
   ```
3. **Back it up every day, and try to restore it once.** Accounts can't be made again like rooms can.
4. Only Khelo should reach it. Give the container 384 MB: checking a password takes 32 MB for a moment.

The back room has a page for people, `/back-room/people`: who asked for help, codes for a new password, new accounts, names, devices, blocking, deleting, and a list of what the owner did.

## Updating

There is no build step. The image copies `web/` as it is. After a change, build and push a new image tag and update `deployment.yaml`.

## Settings

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `8080` | HTTP and WebSocket port |
| `STORE_URL` | none | Valkey, for example `redis://khelo-valkey:6379`. Rooms outlive the server |
| `ADDRESS` | `127.0.0.1:PORT` | Where other servers reach this one: the pod's IP and port |
| `DATABASE_URL` | none | Postgres for accounts. Without it there are none |
| `DATABASE_LINES` | `5` | Connections to it, for each server |
| `BACK_ROOM_PASSWORD` | none | Opens the back room. 12 characters or more |
| `BACK_ROOM_PATH` | `/back-room` | Its address |
| `TIME_ZONE` | `Asia/Kolkata` | Where a day starts, for the numbers |
| `PUBLIC_DIR` | `../web` next to `server.js` (the image sets `/app/web`) | Folder served as the site |

Sending `SIGHUP` reloads every file in the site folder without dropping rooms (handy in development).

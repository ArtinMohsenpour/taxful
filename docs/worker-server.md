# Worker server (hosted test environment)

The website runs on Vercel. Everything that must stay running runs on one small
Linux server: the ClamAV scanner, the KoSIT XRechnung validator, the Mustang
ZUGFeRD service and the document worker. Files are in `infrastructure/server/`
and `infrastructure/worker/`.

| Service             | Reachable from                        | Notes                                             |
| ------------------- | ------------------------------------- | ------------------------------------------------- |
| `proxy` (Caddy)     | Internet, ports 80/443                | Automatic HTTPS; every request needs the token    |
| `invoice-validator` | Proxy and worker only, no internet    | `/kosit/*` through the proxy                      |
| `zugferd-generator` | Proxy and worker only, no internet    | `/zugferd/*` through the proxy                    |
| `document-scanner`  | Worker only (outbound for signatures) | ClamAV 1.5, `clamav-debian` image (amd64 + arm64) |
| `document-worker`   | Not reachable; outbound to Neon/R2/AI | Read-only filesystem                              |
| `security-worker`   | Not reachable; profile `email`        | Start after SMTP is configured                    |

The website calls the validators over HTTPS with `DOCUMENT_SERVICES_TOKEN`
(`src/lib/documents/service-endpoint.ts`). Non-loopback service URLs must use
HTTPS and a token of at least 32 characters, otherwise exports fail closed. The
worker reaches the validators on the private Docker network; those hostnames are
allowed explicitly through `DOCUMENT_SERVICES_PRIVATE_HOSTS`.

Customer email-template logo uploads scan on the website itself. ClamAV has no
authentication and is never exposed, so on Vercel those uploads report the
scanner as unavailable. The document workflow scans in the worker and is not
affected. The invoice email worker is local-only (Mailpit) and does not run here.

## Server requirements

Ubuntu 24.04, 2+ vCPU, 8+ GB RAM (ClamAV alone needs about 3 GB while loading
signatures), 40+ GB disk, a public IPv4 address. Open inbound TCP 80 and 443 to
everyone and TCP 22 only to the administrator's IP. Oracle Cloud images also
contain host `iptables` rules; open 80/443 there as well (step 2).

## Setup

1. Install Docker and Git:

   ```bash
   sudo apt-get update && sudo apt-get install -y ca-certificates curl git
   curl -fsSL https://get.docker.com | sudo sh
   sudo usermod -aG docker "$USER"   # log out and back in afterwards
   ```

2. Oracle Cloud only — allow HTTP/HTTPS in the host firewall:

   ```bash
   sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
   sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
   sudo netfilter-persistent save
   ```

3. Get the code and create the secrets file:

   ```bash
   git clone https://github.com/ArtinMohsenpour/taxful.git ~/taxful
   cd ~/taxful/infrastructure/server
   cp server.env.example server.env && chmod 600 server.env
   ```

   Fill in `server.env`. Without a domain, `SERVICES_DOMAIN` can be
   `<ip-with-dashes>.sslip.io`. Generate the token with `openssl rand -hex 32`.
   `DATABASE_URL` is Neon's direct (unpooled) connection.

4. Start everything:

   ```bash
   docker compose --env-file server.env up -d --build
   docker compose ps
   ```

5. Set on Vercel and redeploy:

   ```
   DOCUMENT_SERVICES_TOKEN=<same token>
   XRECHNUNG_VALIDATOR_URL=https://<SERVICES_DOMAIN>/kosit/
   ZUGFERD_SERVICE_URL=https://<SERVICES_DOMAIN>/zugferd
   ```

## Checks

```bash
# From anywhere: without the token every path is 404.
curl -s -o /dev/null -w '%{http_code}\n' https://<SERVICES_DOMAIN>/kosit/server/health
# With the token: 200.
curl -s -o /dev/null -w '%{http_code}\n' -H "Authorization: Bearer <token>" \
  https://<SERVICES_DOMAIN>/kosit/server/health
# On the server: the worker reports "ready" once ClamAV is up.
docker compose logs --tail 20 document-worker
```

The portal's processing status shows the worker as online once its heartbeat
reaches the database.

## Updating

```bash
cd ~/taxful && git pull
cd infrastructure/server && docker compose --env-file server.env up -d --build
```

Rebuild after any change to `src/` or `scripts/`: the worker runs the same
code as the website, and both must be on the same commit, because the worker
shares the database schema and storage contract.

## Known behaviour

A freshly started Mustang container can reject its first ZUGFeRD generation
request; the next attempt succeeds. Retry the export once after a restart.

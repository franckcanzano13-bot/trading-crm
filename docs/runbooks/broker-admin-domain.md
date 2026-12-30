# Broker admin plane — domain, DNS, cert

Each broker signs into their back office on `<broker-slug>.<BROKER_ADMIN_ROOT>`
by default, or on a domain the broker owns if they bring their own. The
tenant-resolver on the API picks the broker by the `X-Forwarded-Host` header,
so the only moving parts outside the API are **DNS** and **TLS**.

As of 30/12/2026 the staging/prod plane root is **`brokrstack.com`**, on
Cloudflare. Traefik uses the same host-based routing — one wildcard cert
covers every broker under the root.

## Architecture

```
<slug>.brokrstack.com
   │   DNS *.brokrstack.com A 142.93.228.173 (Cloudflare, DNS only)
   ▼
droplet :443 → Traefik router "broker-admin"
   │   HostRegexp(^[a-z0-9-]+\.brokrstack\.com$)
   │   TLS: cert from "le-dns" resolver (DNS-01 via Cloudflare)
   ▼
web container :3000
   │   Next.js rewrite /api/* → http://api:5500
   ▼
api container :5500
   resolveBrokerByAdminHost(host) → broker.admin_domain match
```

## Adding a new broker — default path

The superadmin wizard writes `broker.admin_domain = <slug>.<BROKER_ADMIN_ROOT>`
when the "Admin domain" field is left empty. Nothing else is needed:

- DNS already resolves (wildcard).
- Cert already issued (wildcard, auto-renewed by Traefik).
- Traefik already routes any `*.brokrstack.com` to the web service.

The broker admin can sign in on `https://<slug>.brokrstack.com/admin/login`
immediately after the wizard finishes.

## Adding a new broker — custom domain

Phase 2. When a broker wants to use a domain they own (e.g. `crm.hd-group.com`):

1. In the wizard, type that host in the "Admin domain" field.
2. The broker's DNS admin creates `CNAME crm.hd-group.com → brokrstack.com`.
3. Add a per-broker router to the compose, or (future) add an on-demand ACME
   HTTP-01 pipeline. Not implemented yet — any custom admin_domain stays dark
   until the DNS and the router both resolve.

## Rotating the Cloudflare API token

The `le-dns` resolver uses `CF_DNS_API_TOKEN` (scoped `Zone:DNS:Edit` on
`brokrstack.com` only).

1. Create a new token in the same shape at
   https://dash.cloudflare.com/profile/api-tokens
2. Update `/opt/tradexlabel/.env` on the droplet:
   ```bash
   sed -i 's#^CF_DNS_API_TOKEN=.*#CF_DNS_API_TOKEN=<new>#' /opt/tradexlabel/.env
   ```
3. Restart Traefik: `docker compose -f /opt/tradexlabel/docker-compose.yml up -d traefik`
4. Revoke the old token on Cloudflare.

The wildcard cert itself does **not** rotate — Traefik keeps the existing one
in `acme-dns.json` and uses the new token only for the next renewal.

## Changing BROKER_ADMIN_ROOT

Buy a new domain, point `*.<new-root>` and `<new-root>` A records at
`142.93.228.173` (DNS only, grey cloud on Cloudflare), create a new token,
then on the droplet:

```bash
cd /opt/tradexlabel
sed -i 's#^BROKER_ADMIN_ROOT=.*#BROKER_ADMIN_ROOT=<new-root>#' .env
sed -i 's#^CF_DNS_API_TOKEN=.*#CF_DNS_API_TOKEN=<new-token>#' .env
docker compose up -d traefik
```

Existing broker `admin_domain` values in the database do not auto-migrate —
update them by hand if you need every broker to move to the new root:

```sql
UPDATE brokers
   SET admin_domain = REGEXP_REPLACE(admin_domain, '\.<old-root>$', '.<new-root>');
```

## Verifying the plane after a change

```bash
# 1. DNS resolves to the droplet
dig +short foo.brokrstack.com
# → 142.93.228.173

# 2. Cert is a wildcard for the right root (Traefik started OK)
echo | openssl s_client -connect foo.brokrstack.com:443 -servername foo.brokrstack.com 2>/dev/null \
  | openssl x509 -noout -ext subjectAltName

# 3. Web + API reachable via the admin host
curl -sS -o /dev/null -w "code=%{http_code}\n" https://foo.brokrstack.com/admin/login
# → 200 (even for a broker that doesn't exist — the page loads, login then 401s)

curl -sS -o /dev/null -w "code=%{http_code}\n" https://foo.brokrstack.com/api/v1/health
# → 200
```

## Failure modes

| Symptom | Likely cause | Fix |
|---|---|---|
| `curl: (6) Could not resolve host` | DNS record missing or wrong | Add `A *` and `A @` records (DNS only) on Cloudflare |
| 404 at Traefik, no cert loaded | `BROKER_ADMIN_ROOT` empty in prod `.env` | Set the env, restart Traefik |
| Cert warning "self-signed" or "Traefik Default Cert" | `CF_DNS_API_TOKEN` missing / wrong scope | Rotate token (above), check Traefik logs for `acme: error` |
| 200 on `/`, 401 on login with "no broker on this host" | Broker `admin_domain` in DB does not match the host | Update `brokers.admin_domain` or re-run the wizard |
| ACME rate-limited | Too many retries from a mis-scoped token | Wait 1 h, verify the token with `curl -H "Authorization: Bearer $TOKEN" https://api.cloudflare.com/client/v4/user/tokens/verify` |

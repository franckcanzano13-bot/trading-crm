# Affiliate integration — push leads via the API

*Written for an affiliate/partner's technical integrator.* You send leads to the
broker from your own landing pages or backend; the broker's CRM attributes every
lead to you and computes your commissions automatically. This is a
**server-to-server** integration authenticated by your **API key** — keep the key
on your server, never in page JavaScript.

> The broker side (creating your affiliate account, choosing CPA/CPL/rev-share
> terms, paying out) is covered in `broker-integration-kit.md` §7. This page is
> the API reference you hand to the partner.

## 1. What the broker gives you

From **CRM → Affiliates**, the broker creates your partner account and gives you:

- an **API key** (secret — treat it like a password);
- a **tracking code** (e.g. `AFF-7K3QD9`), a human-friendly id for your account;
- your **commission terms** (CPA, CPL, revenue-share, or hybrid).

## 2. Base URL and authentication

Base URL is the broker's API host, e.g. for the demo environment:

```
https://api.staging.tradexlabel.com
```

Replace it with the host the broker gave you for your own domain
(`https://api.trade.yourbroker.com`). Authenticate **every** request with your key,
in a header (preferred) or a query parameter:

```
x-api-key: <YOUR_API_KEY>
# or, if you cannot set headers:  ?api_key=<YOUR_API_KEY>
```

## 3. Create a lead — `POST /api/v1/affiliate/lead`

Call this the moment someone registers interest on your side (form submit, landing
conversion, etc.).

**Body** (JSON):

| Field          | Required | Notes                                                    |
|----------------|----------|----------------------------------------------------------|
| `email`        | ✅       | Valid email. The lead's natural key — see dedup below.    |
| `first_name`   | ✅       | Non-empty.                                                |
| `last_name`    | ✅       | Non-empty.                                                |
| `phone`        | –        | Recommended. Use E.164, e.g. `+33612345678`.              |
| `country`      | –        | ISO country code or name.                                 |
| `language`     | –        | Defaults to `en`.                                         |
| `ip_address`   | –        | The lead's IP. If omitted, the caller's IP is recorded.   |
| `utm_source`   | –        | Campaign metadata (see §5).                               |
| `utm_medium`   | –        | Campaign metadata.                                        |
| `utm_campaign` | –        | Campaign metadata.                                        |

**Example**

```bash
curl -sS -X POST "https://api.staging.tradexlabel.com/api/v1/affiliate/lead" \
  -H "x-api-key: $AFFILIATE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "jane.doe@example.com",
    "first_name": "Jane",
    "last_name": "Doe",
    "phone": "+33612345678",
    "country": "FR",
    "language": "fr",
    "utm_source": "google",
    "utm_medium": "cpc",
    "utm_campaign": "eu-forex-q1"
  }'
```

**Success — `201 Created`**

```json
{ "data": { "lead_id": "b1f2...", "status": "NEW" } }
```

**Errors**

| HTTP | Body `code`     | Meaning                                              |
|------|-----------------|------------------------------------------------------|
| 401  | `UNAUTHORIZED`  | API key missing (`API key required`) or wrong (`Invalid API key`). |
| 403  | `INACTIVE`      | Your affiliate account is not `ACTIVE` — contact the broker. |
| 400  | (validation)    | A required field is missing or malformed (e.g. bad email). |

## 4. Your stats — `GET /api/v1/affiliate/stats`

Pull your own performance and commission ledger (last 100 commissions).

```bash
curl -sS "https://api.staging.tradexlabel.com/api/v1/affiliate/stats" \
  -H "x-api-key: $AFFILIATE_API_KEY"
```

**Response**

```json
{
  "data": {
    "total_leads": 128,
    "total_ftds": 37,
    "total_commission": 9250.0,
    "total_paid": 6000.0,
    "pending_payout": 3250.0,
    "tracking_code": "AFF-7K3QD9",
    "commissions": [
      { "id": "c_...", "type": "CPL", "amount": 25.0, "status": "PENDING", "created_at": "2026-12-20T10:12:00.000Z" }
    ]
  }
}
```

`pending_payout` = `total_commission − total_paid`.

## 5. Attribution and UTM

- **Attribution is by your API key.** Every lead you post is tied to your affiliate
  account automatically — there is no pixel or cookie to install.
- **UTM fields are optional metadata** stored on the lead so you and the broker can
  slice campaigns in reports. Put the same `utm_source` / `utm_medium` /
  `utm_campaign` you use on your ad links into the lead payload. They do **not**
  affect attribution (the key already does that), only reporting.

## 6. How commissions are earned

| Term            | When it triggers                                                        |
|-----------------|-------------------------------------------------------------------------|
| **CPL**         | Automatically when the lead is created (if your terms are CPL or hybrid and a CPL amount is set). |
| **CPA**         | On the lead's **first deposit (FTD)**.                                   |
| **Revenue-share** | On the FTD and ongoing per the broker's terms.                        |
| **Hybrid**      | CPL at lead-time **and** CPA/rev-share at FTD.                           |

Commissions start in `PENDING` and move to paid as the broker settles them
(reflected in `total_paid` / `pending_payout`).

## 7. Good practices

- **Keep the key server-side.** Never ship it in browser code or a mobile app
  bundle; proxy lead submission through your backend.
- **Deduplicate by email.** Posting the same email twice creates a second lead;
  submit a given person once.
- **Phone in E.164** (`+<country><number>`), no spaces — it powers the broker's
  click-to-call.
- **Get consent.** Only send personal data you are allowed to share; you are the
  data controller for the leads you source.
- **Handle errors.** On `401`/`403`, stop and alert — do not retry in a loop with a
  bad key. On `400`, fix the payload. Transient `5xx` can be retried with backoff.

## 8. Go-live checklist

- [ ] API key stored as a server-side secret
- [ ] Base URL set to the broker's API host (not the demo)
- [ ] `POST /affiliate/lead` returns `201` with a test lead the broker can see in CRM → Leads
- [ ] UTM values wired from your ad links into the payload
- [ ] `GET /affiliate/stats` returns your account and reconciles with the broker's view
- [ ] Error handling for 401/403/400 in place

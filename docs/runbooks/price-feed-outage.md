# Price feed outage, geo-block or expired key

Sources (market data scope of 16 Dec 2026):

| Asset class | Primary | Fallback |
|---|---|---|
| Crypto (BTC, ETH, XRP, SOL, ADA, DOGE) | Binance WebSocket (free) | Coinbase Exchange WebSocket (free), used per symbol after 5 s of Binance silence |
| Forex + gold/silver | Live-Rates.com streaming (`LIVE_RATES_API_KEY`) | none |

There is **no simulated feed and no hard-coded price**. A quote older than
`PRICE_MAX_AGE_MS` (default 15 s) is not tradable: new orders, manual closes
and SL/TP edits get `503 PRICE_UNAVAILABLE`, and the position monitor skips
SL/TP, pending orders and stop-out for that symbol (an account with one stale
position is not stopped out at all) until prices come back.

`GET /api/v1/health` lists every source with `status`, `lastTick` and `tickCount`.

## Live-Rates: one connection per key

Live-Rates accepts a single streaming connection per key; a second one kicks
the first. One process (API replica or position-monitor) holds the Redis lock
`lock:live-rates-feed`, keeps the socket and publishes ticks on the Redis
channel `prices:live-rates`; the other processes read them there. If the
leader dies, the lock expires after 15 s and another process takes over.

## Symptoms

- `health.priceSources.<name>.status != 'live'` or `lastTick` older than 60 s.
- Clients get `PRICE_UNAVAILABLE` on orders for some symbols.
- Logs:
  - `[Binance] WebSocket upgrade refused (HTTP 451)`: the host is geo-blocked (Binance blocks US IPs and some cloud egress ranges). Coinbase covers crypto.
  - `[LiveRates] feed refused` with `Wrong/Expired Key`: subscription expired or key wrong.
  - `[LiveRates] feed refused` with `Another connection from this key`: something outside this deployment (a developer laptop, a second environment) uses the same key. Each environment needs its own key.
  - `No LIVE_RATES_API_KEY`: forex and metals are intentionally disabled.

## Immediate actions

1. Check the health endpoint on every API replica and on the position-monitor host.
2. Binance 451/403: permanent for this host. Coinbase keeps crypto priced; to restore Binance, move the workload to a region Binance serves.
3. Live-Rates key refused: renew or fix the key in `.env`, then `docker compose up -d api position-monitor`. After a refusal the leader waits 5 minutes before reconnecting (it does not fight over the single connection).
4. Redis down: each process can no longer share the Live-Rates feed. Followers lose forex prices (trading suspended on forex in those processes) until Redis is back.

## While prices are missing

- Nothing needs to be paused by hand: trading on the affected symbols is already suspended.
- Tell brokers which instruments are unavailable and since when.
- Do not run bulk trades or dealer programs until prices are back.

## After

Record start/end, affected symbols and source in the incident log. If a source failed permanently, open a roadmap item for a second provider for that asset class.

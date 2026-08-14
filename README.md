# Dhan proxy (read-only)

The static dashboard can't hold your Dhan token or call `api.dhan.co` directly (CORS + the
token would be public). This tiny proxy holds the token **as a secret** and exposes clean,
CORS-enabled read-only endpoints:

```
GET /positions   → [{ sym, name, sector, qty, entry, last, stop }]   (holdings + super-order stops)
GET /funds       → { availableBalance }
GET /health      → { ok: true }
```

It only issues **GET** requests to Dhan. It never places, modifies or cancels orders.

---

## ⚠️ Token safety — read first
- The token you shared in chat is now exposed. **Regenerate it** in Dhan (Web → DhanHQ Trading APIs)
  before relying on this, and use the fresh one.
- **Never** put the token in `data.js`, `worker.js`, `server.js`, or any file you commit to GitHub.
  It goes in only as an **environment variable / Worker secret**, as shown below.
- The token grants trading rights on your account. Keep it like a password.

---

## Option A — test locally in 30 seconds (Node 18+)
```bash
cd swing-dashboard/proxy
export DHAN_TOKEN='paste-your-FRESH-token-here'   # not saved to any file
node server.js                                    # → http://localhost:8787
```
Then in `assets/js/data.js`:
```js
dhanProxyUrl: "http://localhost:8787"
```
Open `index.html` (or `python3 -m http.server` in the site folder) → the badge turns
**Dhan (live)** and your real holdings load. Quick check: `curl localhost:8787/positions`.

## Option B — host it free on Cloudflare Workers
```bash
npm i -g wrangler
wrangler login
wrangler init swing-dhan          # choose "Hello World" worker; replace src/index.js with worker.js
wrangler secret put DHAN_TOKEN    # paste your FRESH token when prompted (stored encrypted)
wrangler deploy                   # prints https://swing-dhan.<you>.workers.dev
```
Optional: lock it to your site only — `wrangler secret put ALLOW_ORIGIN` → `https://<user>.github.io`.
Then set `dhanProxyUrl` in `data.js` to the deployed URL and push. Done.

---

## Caveats (so the numbers are honest)
- **Live price (LTP):** Dhan's `/holdings` may not include a live last price, and the quote/market
  feed needs a **Data API subscription** (your account showed "unauthorized" for market data). If LTP
  isn't returned, the proxy sets `last = avgCostPrice`, so unrealised P&L shows 0 until you either
  subscribe to the data feed or keep `last` updated in `data.js`. Everything else (qty, avg, funds,
  stops, sizing) works without a data plan.
- **Stops:** pulled from your active **super orders** and matched to holdings by trading symbol.
  If a holding has no super-order SL, its stop shows blank (set it in `data.js` or place a super order).
- Field names follow Dhan API **v2** at time of writing; the mapping functions accept several
  variants, but if Dhan changes a field, tweak `mapPositions()` in `worker.js` / `server.js`.

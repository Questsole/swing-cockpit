/* ============================================================================
   server.js  —  local Dhan proxy for testing (READ-ONLY). Node 18+ (built-in fetch).

   Run it WITHOUT putting your token in any file:
       export DHAN_TOKEN='paste-your-token-here'      # macOS/Linux
       node server.js
   Then in assets/js/data.js set:
       dhanProxyUrl: "http://localhost:8787"
   Open the dashboard — it flips to "Dhan (live)".

   Endpoints:  GET /positions   GET /funds   GET /health
   Only GETs to Dhan. Never places/cancels orders.
   ============================================================================ */

const http = require("http");
const DHAN = "https://api.dhan.co/v2";
const TOKEN = process.env.DHAN_TOKEN;
const PORT = process.env.PORT || 8787;

if (!TOKEN) {
  console.error("✗ Set your token first:  export DHAN_TOKEN='...'  then  node server.js");
  process.exit(1);
}
const H = { "access-token": TOKEN, "Accept": "application/json" };

const dget = (path) =>
  fetch(DHAN + path, { headers: H }).then(r => r.ok ? r.json() : Promise.reject(`${path} -> ${r.status}`));

function mapPositions(holdings, supers) {
  const stopBySym = {};
  (Array.isArray(supers) ? supers : []).forEach(o => {
    const sym = o.tradingSymbol || o.symbol;
    const sl = o.stopLossPrice ?? o.slPrice ?? o.triggerPrice ?? o.slTriggerPrice;
    if (sym && sl) stopBySym[sym] = Number(sl);
  });
  return (Array.isArray(holdings) ? holdings : []).map(h => {
    const qty = Number(h.availableQty ?? h.totalQty ?? h.netQty ?? 0);
    const entry = Number(h.avgCostPrice ?? h.costPrice ?? h.buyAvg ?? 0);
    const last = Number(h.lastTradedPrice ?? h.ltp ?? entry);
    return {
      sym: h.tradingSymbol || h.symbol || "?", name: h.tradingSymbol || "", sector: "",
      qty, entry, last, stop: stopBySym[h.tradingSymbol] ?? null
    };
  }).filter(p => p.qty > 0);
}

http.createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Content-Type", "application/json");
  const send = (o, code = 200) => { res.statusCode = code; res.end(JSON.stringify(o)); };
  try {
    if (req.url.startsWith("/health")) return send({ ok: true });

    if (req.url.startsWith("/positions")) {
      const [holdings, supers] = await Promise.all([
        dget("/holdings").catch(() => []),
        dget("/super/orders").catch(() => [])
      ]);
      return send(mapPositions(holdings, supers));
    }

    if (req.url.startsWith("/funds")) {
      const f = await dget("/fundlimit").catch(() => ({}));
      return send({ availableBalance: f.availabelBalance ?? f.availableBalance ?? null, raw: f });
    }

    send({ error: "unknown route" }, 404);
  } catch (e) {
    send({ error: String(e) }, 502);
  }
}).listen(PORT, () => console.log(`✓ Dhan proxy on http://localhost:${PORT}  (positions, funds, health)`));

/* ============================================================================
   worker.js  —  Cloudflare Worker proxy for the Swing Cockpit (READ-ONLY).

   It holds your Dhan access-token as a SECRET (never in this file) and exposes
   CORS-enabled endpoints the static site can read:
       GET /positions   holdings (+ super-order stops) mapped for the dashboard
       GET /funds        available balance
       GET /health       ping

   It only ever does GET requests to Dhan. It never places or cancels orders.

   DEPLOY (see proxy/README.md):
     npm i -g wrangler
     wrangler init swing-dhan         (paste this file into src/index.js)
     wrangler secret put DHAN_TOKEN   (paste your token when prompted)
     wrangler deploy
   Then set CONFIG.dhanProxyUrl in assets/js/data.js to the deployed URL.
   ============================================================================ */

const DHAN = "https://api.dhan.co/v2";

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const cors = {
      "Access-Control-Allow-Origin": env.ALLOW_ORIGIN || "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Content-Type": "application/json"
    };
    if (req.method === "OPTIONS") return new Response(null, { headers: cors });

    const H = { "access-token": env.DHAN_TOKEN, "Accept": "application/json" };
    const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: cors });

    try {
      if (url.pathname === "/health") return json({ ok: true });

      if (url.pathname === "/positions") {
        const [holdings, supers] = await Promise.all([
          fetch(`${DHAN}/holdings`, { headers: H }).then(r => r.json()).catch(() => []),
          fetch(`${DHAN}/super/orders`, { headers: H }).then(r => r.ok ? r.json() : []).catch(() => [])
        ]);
        return json(mapPositions(holdings, supers));
      }

      if (url.pathname === "/funds") {
        const f = await fetch(`${DHAN}/fundlimit`, { headers: H }).then(r => r.json()).catch(() => ({}));
        // Dhan spells it "availabelBalance"
        return json({ availableBalance: f.availabelBalance ?? f.availableBalance ?? null, raw: f });
      }

      return json({ error: "unknown route" }, 404);
    } catch (e) {
      return json({ error: String(e) }, 502);
    }
  }
};

/* ---- shared mapping (holdings + super-order stops -> dashboard positions) ---- */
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
      sym: h.tradingSymbol || h.symbol || "?",
      name: h.tradingSymbol || "",
      sector: "",
      qty, entry, last,
      stop: stopBySym[h.tradingSymbol] ?? null
    };
  }).filter(p => p.qty > 0);
}

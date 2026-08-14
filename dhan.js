/* ============================================================================
   dhan.js  —  data layer. Returns { positions, funds, source }.

   HOW IT WORKS
   - If CONFIG.dhanProxyUrl is set, it fetches live data from YOUR serverless
     proxy (which holds the Dhan token — never put the token in this file).
     Expected proxy endpoints:
        GET {proxy}/positions  -> [ {sym,name,sector,qty,entry,last,stop?} , ... ]
        GET {proxy}/funds      -> { availableBalance, ... }   (optional)
   - Otherwise it falls back to OPEN_POSITIONS from data.js (seed data).

   The browser CANNOT call api.dhan.co directly (CORS + the token would be
   exposed). See README for a ready-to-deploy Cloudflare Worker proxy.
   ============================================================================ */

const Dhan = (() => {

  async function getData() {
    const proxy = (window.CONFIG && CONFIG.dhanProxyUrl || "").replace(/\/+$/, "");
    if (proxy) {
      try {
        const [pos, funds] = await Promise.all([
          fetch(proxy + "/positions").then(r => r.ok ? r.json() : Promise.reject(r.status)),
          fetch(proxy + "/funds").then(r => r.ok ? r.json() : null).catch(() => null)
        ]);
        const positions = normalise(pos);
        if (positions.length) return { positions, funds, source: "Dhan (live)" };
      } catch (e) {
        console.warn("Dhan proxy failed, using seed data:", e);
      }
    }
    return { positions: normalise(window.OPEN_POSITIONS || []), funds: null, source: "Sample data" };
  }

  // accept a few shapes and coerce numbers
  function normalise(arr) {
    if (!Array.isArray(arr)) return [];
    return arr.map(p => ({
      sym:     p.sym || p.symbol || p.tradingSymbol || "?",
      name:    p.name || p.securityName || p.sym || "",
      sector:  p.sector || "",
      qty:     num(p.qty ?? p.netQty ?? p.quantity),
      entry:   num(p.entry ?? p.avg ?? p.avgPrice ?? p.buyAvg ?? p.costPrice),
      last:    num(p.last ?? p.ltp ?? p.lastPrice ?? p.closePrice),
      stop:    (p.stop === null || p.stop === undefined || p.stop === "") ? null : num(p.stop),
      booked:  num(p.booked || 0),
      reentry: !!p.reentry
    })).filter(p => p.qty > 0);
  }

  const num = v => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };

  return { getData };
})();

window.Dhan = Dhan;

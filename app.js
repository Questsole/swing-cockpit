/* ============================================================================
   app.js  —  dashboard render, risk ladder, position sizer, pyramid sizer
   ============================================================================ */

/* ---------- helpers ---------- */
const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const inr = n => (n < 0 ? "-₹" : "₹") + Math.abs(Math.round(n)).toLocaleString("en-IN");
const inr2 = n => (n < 0 ? "-₹" : "₹") + Math.abs(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = n => (n >= 0 ? "+" : "") + n.toFixed(2) + "%";
const cls = n => n > 0 ? "pos" : n < 0 ? "neg" : "flat";
let allocChart = null;

/* ---------- risk ladder (Fig 8.3) ---------- */
function computeLadder(closed, L) {
  let risk = L.baseline, ws = 0, ls = 0;
  const hist = [];
  for (const t of closed) {
    if (t.result === "W") {
      ws++; ls = 0;
      if (ws >= L.winsToRaise) { risk = Math.min(risk + L.step, L.cap); ws = 0; }
    } else if (t.result === "L") {
      ls++; ws = 0;
      if (ls >= L.lossesToLower) { risk = Math.max(risk - L.step, L.floor); ls = 0; }
    }
    hist.push({ sym: t.sym, result: t.result, risk });
  }
  return { current: risk, hist };
}

/* ---------- dashboard ---------- */
function renderDashboard(positions, funds, source) {
  const C = CONFIG;
  const deployed   = positions.reduce((s, p) => s + p.qty * p.entry, 0);
  const unrealised = positions.reduce((s, p) => s + p.qty * (p.last - p.entry), 0);
  const bookedSum  = positions.reduce((s, p) => s + (p.booked || 0), 0);
  const realised   = CLOSED_TRADES.reduce((s, t) => s + t.realised, 0) + bookedSum;
  const overall    = realised + unrealised;
  // capital at risk = qty*(entry-stop), floored at 0 (stop above cost = risk-free)
  const openRisk   = positions.reduce((s, p) => s + (p.stop != null ? Math.max(0, p.qty * (p.entry - p.stop)) : 0), 0);
  const heatPct    = C.regime === "Bull" ? C.heatBullPct : C.heatNormalPct;
  const maxBudget  = C.capital * heatPct / 100;
  const headroom   = maxBudget - openRisk;
  const ladder     = computeLadder(CLOSED_TRADES, C.ladder);
  const wins       = CLOSED_TRADES.filter(t => t.result === "W").length;
  const winRate    = CLOSED_TRADES.length ? wins / CLOSED_TRADES.length * 100 : 0;
  const capitalUsed = deployed / C.capital * 100;

  $("#dataSource").textContent = source;
  $("#dataSource").className = "badge " + (source.includes("live") ? "badge-live" : "badge-sample");

  // KPI cards
  const kpis = [
    ["Capital", inr(C.capital), ""],
    ["Deployed (open)", inr(deployed), `${capitalUsed.toFixed(0)}% of capital`],
    ["Unrealised P&L", inr(unrealised), pct(deployed ? unrealised / deployed * 100 : 0), cls(unrealised)],
    ["Realised P&L", inr(realised), `${CLOSED_TRADES.length} closed`, cls(realised)],
    ["Overall P&L", inr(overall), "realised + open", cls(overall)],
    ["Open risk", inr(openRisk), `${(openRisk / C.capital * 100).toFixed(2)}% of capital`, openRisk > maxBudget ? "neg" : ""],
    ["Risk headroom", inr(headroom), `budget ${inr(maxBudget)} @ ${heatPct}%`, headroom < 0 ? "neg" : "pos"],
    ["Ladder risk (next)", ladder.current.toFixed(2) + "%", "auto from streak"],
    ["Win rate", winRate.toFixed(0) + "%", `${wins}/${CLOSED_TRADES.length} closed`]
  ];
  $("#kpis").innerHTML = kpis.map(([label, val, sub, c = ""]) => `
    <div class="kpi">
      <div class="kpi-label">${label}</div>
      <div class="kpi-val ${c}">${val}</div>
      <div class="kpi-sub">${sub}</div>
    </div>`).join("");

  // positions table
  $("#posBody").innerHTML = positions.map(p => {
    const invested = p.qty * p.entry;
    const pnl = p.qty * (p.last - p.entry);
    const pnlPct = (p.last - p.entry) / p.entry * 100;
    const risk = p.stop != null ? Math.max(0, p.qty * (p.entry - p.stop)) : null;
    const locked = p.stop != null && p.stop >= p.entry;
    const belowStop = p.stop != null && p.last < p.stop;
    return `<tr class="${belowStop ? "row-warn" : ""}">
      <td><strong>${p.sym}</strong>${p.reentry ? '<span class="tag">re-entry</span>' : ""}<div class="muted">${p.sector}</div></td>
      <td class="r">${p.qty}</td>
      <td class="r">${inr2(p.entry)}</td>
      <td class="r">${inr2(p.last)}</td>
      <td class="r">${inr(invested)}</td>
      <td class="r ${cls(pnl)}"><strong>${inr(pnl)}</strong></td>
      <td class="r ${cls(pnl)}">${pct(pnlPct)}</td>
      <td class="r">${p.stop != null ? inr2(p.stop) : '<span class="muted">set</span>'}</td>
      <td class="r ${locked ? "pos" : ""}">${risk != null ? (locked ? "locked" : inr(risk)) : "—"}</td>
    </tr>`;
  }).join("");

  // totals row
  $("#posFoot").innerHTML = `<tr>
    <td><strong>TOTAL</strong></td><td class="r">${positions.reduce((s,p)=>s+p.qty,0)}</td>
    <td></td><td></td>
    <td class="r"><strong>${inr(deployed)}</strong></td>
    <td class="r ${cls(unrealised)}"><strong>${inr(unrealised)}</strong></td>
    <td></td><td></td>
    <td class="r ${openRisk<0?"neg":""}"><strong>${inr(openRisk)}</strong></td>
  </tr>`;

  // risk meter
  const usedPct = maxBudget > 0 ? Math.max(0, Math.min(100, openRisk / maxBudget * 100)) : 0;
  $("#riskBar").style.width = usedPct + "%";
  $("#riskBar").className = "meter-fill " + (openRisk > maxBudget ? "neg" : usedPct > 80 ? "warn" : "ok");
  $("#riskMeterLabel").innerHTML =
    `Open risk <strong>${inr(openRisk)}</strong> of <strong>${inr(maxBudget)}</strong> budget · ` +
    (headroom >= 0 ? `<span class="pos">${inr(headroom)} headroom</span>` : `<span class="neg">over by ${inr(-headroom)}</span>`);

  // allocation donut
  drawAllocation(positions);

  // stash for sizers
  window.__ladderRisk = ladder.current;
  $$(".ladder-now").forEach(el => el.textContent = ladder.current.toFixed(2) + "%");
}

function drawAllocation(positions) {
  const ctx = $("#allocChart");
  if (!ctx || typeof Chart === "undefined") return;
  const labels = positions.map(p => p.sym);
  const data = positions.map(p => Math.round(p.qty * p.entry));
  const colors = ["#4f8cff", "#22c55e", "#f59e0b", "#a855f7", "#ef4444", "#14b8a6", "#eab308"];
  if (allocChart) allocChart.destroy();
  allocChart = new Chart(ctx, {
    type: "doughnut",
    data: { labels, datasets: [{ data, backgroundColor: colors, borderColor: "#0e1524", borderWidth: 2 }] },
    options: {
      cutout: "62%",
      plugins: {
        legend: { position: "right", labels: { color: "#9fb0c9", boxWidth: 12, font: { size: 11 } } },
        tooltip: { callbacks: { label: c => `${c.label}: ${inr(c.parsed)} (${(c.parsed / data.reduce((a,b)=>a+b,0) * 100).toFixed(0)}%)` } }
      }
    }
  });
}

/* ---------- Position Sizer ---------- */
function positionSizer() {
  const cap  = parseFloat($("#psCapital").value) || 0;
  const entry = parseFloat($("#psEntry").value) || 0;
  const stop = parseFloat($("#psStop").value) || 0;
  const brk  = parseFloat($("#psBrk").value) / 100 || 0;
  const out  = $("#psOut");
  if (!(entry > 0 && stop > 0 && stop < entry && cap > 0)) {
    out.innerHTML = `<div class="hint">Enter a valid capital, entry and a stop below the entry.</div>`;
    return;
  }
  const roi = 1 - ((stop / (1 + brk)) / (entry * (1 + brk)));   // risk on investment incl. brokerage
  const stopPct = (entry - stop) / entry * 100;
  const ladderNow = window.__ladderRisk || CONFIG.ladder.baseline;
  const levels = [
    { name: "0.5%", r: 0.5 }, { name: "1.0%", r: 1.0 }, { name: "1.5%", r: 1.5 },
    { name: `Ladder ${ladderNow.toFixed(2)}%`, r: ladderNow, hi: true }
  ];
  const rows = levels.map(l => {
    const shares = Math.floor((cap * l.r / 100 / roi) / entry);
    const invested = shares * entry;
    const risk = shares * (entry - stop);
    return `<tr class="${l.hi ? "row-hi" : ""}">
      <td>${l.name}</td>
      <td class="r"><strong>${shares}</strong></td>
      <td class="r">${inr(invested)}</td>
      <td class="r">${inr(risk)}</td>
      <td class="r">${(risk / cap * 100).toFixed(2)}%</td>
    </tr>`;
  }).join("");
  out.innerHTML = `
    <div class="mini-stats">
      <span>Risk / share <strong>${inr2(entry - stop)}</strong></span>
      <span>Stop <strong>${stopPct.toFixed(2)}%</strong></span>
      <span>Risk-on-investment <strong>${(roi * 100).toFixed(2)}%</strong></span>
    </div>
    <table class="tbl">
      <thead><tr><th>Risk of capital</th><th class="r">Shares</th><th class="r">Investment</th><th class="r">Risk ₹</th><th class="r">Risk %</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="hint">"Ladder" sizes at your current win-rate risk (auto from the dashboard). Buy that many shares and put your stop at ₹${stop}.</div>`;
}

/* ---------- Pyramid Sizer ---------- */
function pyramidSizer() {
  const cap = parseFloat($("#pyCapital").value) || CONFIG.capital;
  const cur = parseFloat($("#pyCurrent").value) || 0;
  const rows = $$("#pyRows tr");
  let totQty = 0, totInv = 0, totRisk = 0, stopHitPnl = 0, filled = 0;

  rows.forEach(tr => {
    const q = parseFloat($(".pyQ", tr).value) || 0;
    const e = parseFloat($(".pyE", tr).value) || 0;
    const s = parseFloat($(".pyS", tr).value) || 0;
    const has = q > 0 && e > 0;
    if (has) {
      filled++;
      totQty += q; totInv += q * e;
      if (s > 0) { totRisk += q * (e - s); stopHitPnl += q * (s - e); }
    }
    // per-row computed cells
    $(".pyInv", tr).textContent = has ? inr(q * e) : "—";
    const rk = has && s > 0 ? q * (e - s) : null;
    const rkEl = $(".pyRisk", tr);
    rkEl.textContent = rk != null ? inr(rk) : "—";
    rkEl.className = "pyRisk r " + (rk != null && rk < 0 ? "pos" : "");
  });

  const blended = totQty ? totInv / totQty : 0;
  const openPnl = cur > 0 && totQty ? cur * totQty - totInv : 0;
  const riskFree = filled > 0 && stopHitPnl >= 0;
  const totRiskPct = cap ? totRisk / cap * 100 : 0;

  $("#pySummary").innerHTML = `
    <div class="sum-grid">
      <div><div class="kpi-label">Total qty</div><div class="kpi-val">${totQty}</div></div>
      <div><div class="kpi-label">Blended avg entry</div><div class="kpi-val">${blended?inr2(blended):"—"}</div></div>
      <div><div class="kpi-label">Total invested</div><div class="kpi-val">${inr(totInv)}</div></div>
      <div><div class="kpi-label">Total risk ₹</div><div class="kpi-val ${totRisk<0?'pos':''}">${inr(totRisk)}</div></div>
      <div><div class="kpi-label">Total risk % cap</div><div class="kpi-val ${totRiskPct>(CONFIG.regime==='Bull'?CONFIG.heatBullPct:CONFIG.heatNormalPct)?'neg':''}">${totRiskPct.toFixed(2)}%</div></div>
      <div><div class="kpi-label">Open P&L</div><div class="kpi-val ${cls(openPnl)}">${cur?inr(openPnl):"—"}</div></div>
    </div>
    <div class="riskfree ${filled?(riskFree?"is-free":"not-free"):"none"}">
      ${filled ? (riskFree
        ? `✓ RISK-FREE — if every stop hits you keep ${inr(stopHitPnl)}`
        : `✗ NOT risk-free — ${inr(-stopHitPnl)} still at risk if all stops hit`)
        : "Enter at least one tranche (qty + entry)."}
    </div>`;
}

/* ---------- tabs ---------- */
function initTabs() {
  $$(".tab").forEach(t => t.addEventListener("click", () => {
    $$(".tab").forEach(x => x.classList.remove("active"));
    $$(".panel").forEach(x => x.classList.remove("active"));
    t.classList.add("active");
    $("#" + t.dataset.panel).classList.add("active");
  }));
}

/* ---------- boot ---------- */
async function boot() {
  initTabs();

  // seed sizer inputs from config
  $("#psCapital").value = CONFIG.capital;
  $("#psBrk").value = (CONFIG.brokerage * 100).toFixed(2);
  $("#pyCapital").value = CONFIG.capital;

  // wire calculators (live on input)
  $$("#panel-sizer input").forEach(i => i.addEventListener("input", positionSizer));
  $$("#panel-pyramid input").forEach(i => i.addEventListener("input", pyramidSizer));
  $("#refreshBtn").addEventListener("click", load);

  await load();
  positionSizer();
  pyramidSizer();
}

async function load() {
  const btn = $("#refreshBtn"); if (btn) btn.classList.add("spin");
  const { positions, funds, source } = await Dhan.getData();
  if (funds && funds.availableBalance) { /* could override capital here if desired */ }
  renderDashboard(positions, funds, source);
  positionSizer();
  if (btn) btn.classList.remove("spin");
  $("#updatedAt").textContent = "Updated " + new Date().toLocaleString("en-IN");
}

document.addEventListener("DOMContentLoaded", boot);

/* ============================================================================
   data.js  —  your account config + seed data (fallback when Dhan is not wired)
   Edit the CONFIG and the arrays below. When you connect the Dhan proxy
   (see README), open positions + funds come live and override OPEN_POSITIONS.
   ============================================================================ */

const CONFIG = {
  capital: 150000,          // total trading capital (₹)
  brokerage: 0.0023,        // delivery brokerage fraction (0.23%)
  regime: "Normal",         // "Normal" (2%) or "Bull" (5%) portfolio-heat cap
  heatNormalPct: 2,         // max total open-risk % of capital in a normal market
  heatBullPct: 5,           // ...in a bull market
  ladder: {                 // win-rate risk ladder (Swing Trading Simplified, Fig 8.3)
    baseline: 1.5,          // starting per-trade risk %
    step: 0.25,             // +/- per adjustment
    cap: 2.5,               // max risk %
    floor: 1.0,             // min risk %
    winsToRaise: 2,         // consecutive wins to step up
    lossesToLower: 2        // consecutive losses to step down
  },
  // optional: your serverless proxy that talks to Dhan. Leave "" to use seed data.
  dhanProxyUrl: ""          // e.g. "https://swing-dhan.<you>.workers.dev"
};

/* Open positions — verified from your Dhan P&L (14-Aug-2026).
   stop = your live stop (null = not set yet). booked = profit already realised
   on partial exits of THIS position (kept for the realised total).            */
const OPEN_POSITIONS = [
  { sym:"AEQUS",   name:"Aequs Ltd",              sector:"Aerospace & Defence", qty:205, entry:241.57,  stop:237.38,  last:252.29, booked:0,    reentry:false },
  { sym:"AVALON",  name:"Avalon Technologies",    sector:"Electronic Tech",     qty:22,  entry:1818.01, stop:1785.00, last:1930.40, booked:766,  reentry:true  },
  { sym:"SENORES", name:"Senores Pharmaceuticals",sector:"Pharma",              qty:25,  entry:1349.96, stop:null,    last:1491.40, booked:1573, reentry:false },
  { sym:"SEDEMAC", name:"Sedemac Mechatronics",   sector:"Auto Parts / OEM",    qty:15,  entry:2943.53, stop:2884.66, last:3059.80, booked:0,    reentry:false },
  { sym:"RISHABH", name:"Rishabh Instruments",    sector:"Electronics",         qty:78,  entry:649.86,  stop:642.10,  last:660.60,  booked:0,    reentry:false }
];

/* Closed trades — for realised P&L, win rate and the risk ladder (in date order).
   result: "W" | "L" | "F". realised = net ₹ (after estimated charges).          */
const CLOSED_TRADES = [
  { sym:"AZAD",       result:"L", realised:-834,  date:"2026-07-30" },
  { sym:"ESAF",       result:"L", realised:-668,  date:"2026-08-01" },
  { sym:"LLOYDSENGG", result:"L", realised:-2815, date:"2026-08-06" },
  { sym:"WOCKHARDT",  result:"W", realised: 506,  date:"2026-08-07" },
  { sym:"AVALON",     result:"L", realised:-1738, date:"2026-08-06" },
  { sym:"PARACABLES", result:"L", realised:-648,  date:"2026-08-07" },
  { sym:"APOLLO",     result:"L", realised:-442,  date:"2026-08-07" },
  { sym:"CHOICEIN",   result:"L", realised:-133,  date:"2026-08-06" },
  { sym:"NILKAMAL",   result:"L", realised:-270,  date:"2026-08-11" },
  { sym:"BLUSPRING",  result:"L", realised:-1724, date:"2026-08-13" }
];

// expose globally (no modules, so it works on GitHub Pages with file://-style loads)
window.CONFIG = CONFIG;
window.OPEN_POSITIONS = OPEN_POSITIONS;
window.CLOSED_TRADES = CLOSED_TRADES;

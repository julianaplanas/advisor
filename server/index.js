import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import Database from "better-sqlite3";
import fetch from "node-fetch";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";
import crypto from "crypto";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

// ─── ENV ──────────────────────────────────────────────────────────────────────
const PORT           = process.env.PORT || 3001;
const JWT_SECRET     = process.env.JWT_SECRET;
const APP_USERNAME   = process.env.APP_USERNAME;
const APP_PASSWORD   = process.env.APP_PASSWORD;
const OPENROUTER_KEY = process.env.OPENROUTER_API_KEY;
const AI_MODEL       = process.env.AI_MODEL || "anthropic/claude-sonnet-4-5";

if (!JWT_SECRET || !APP_USERNAME || !APP_PASSWORD || !OPENROUTER_KEY) {
  console.error("ERROR: Missing required env vars: JWT_SECRET, APP_USERNAME, APP_PASSWORD, OPENROUTER_API_KEY");
  process.exit(1);
}

// ─── DATABASE ─────────────────────────────────────────────────────────────────
// On Railway, mount a volume at /data for persistence
const DATA_DIR = process.env.RAILWAY_VOLUME_MOUNT_PATH || path.join(__dirname, "../data");
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new Database(path.join(DATA_DIR, "portfolio.db"));
db.exec(`
  CREATE TABLE IF NOT EXISTS kv (
    key        TEXT PRIMARY KEY,
    value      TEXT NOT NULL,
    updated_at TEXT DEFAULT (datetime('now'))
  )
`);
const stmtGet = db.prepare("SELECT value FROM kv WHERE key = ?");
const stmtSet = db.prepare(`
  INSERT INTO kv(key, value, updated_at) VALUES(?,?,datetime('now'))
  ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=datetime('now')
`);
const stmtDel = db.prepare("DELETE FROM kv WHERE key = ?");

// ─── MIDDLEWARE ───────────────────────────────────────────────────────────────
app.use(express.json({ limit: "4mb" }));
app.use(cookieParser());
app.use(cors({ origin: true, credentials: true }));

// ─── AUTH HELPER ─────────────────────────────────────────────────────────────
function requireAuth(req, res, next) {
  const token = req.cookies?.token || req.headers.authorization?.replace("Bearer ", "");
  if (!token) return res.status(401).json({ error: "Unauthorized" });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
  }
}

// ─── AUTH ROUTES ──────────────────────────────────────────────────────────────
app.post("/api/login", (req, res) => {
  const { username, password } = req.body || {};
  if (username !== APP_USERNAME || password !== APP_PASSWORD) {
    return res.status(401).json({ error: "Invalid credentials" });
  }
  const token = jwt.sign({ username }, JWT_SECRET, { expiresIn: "30d" });
  res.cookie("token", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });
  res.json({ ok: true });
});

app.post("/api/logout", (req, res) => {
  res.clearCookie("token");
  res.json({ ok: true });
});

app.get("/api/me", requireAuth, (req, res) => {
  res.json({ username: req.user.username });
});

// ─── STORAGE ROUTES ───────────────────────────────────────────────────────────
app.get("/api/storage/:key", requireAuth, (req, res) => {
  const row = stmtGet.get(req.params.key);
  if (!row) return res.status(404).json({ error: "Not found" });
  res.json({ value: row.value });
});

app.put("/api/storage/:key", requireAuth, (req, res) => {
  const { value } = req.body;
  if (value === undefined) return res.status(400).json({ error: "Missing value" });
  stmtSet.run(req.params.key, typeof value === "string" ? value : JSON.stringify(value));
  res.json({ ok: true });
});

app.delete("/api/storage/:key", requireAuth, (req, res) => {
  stmtDel.run(req.params.key);
  res.json({ ok: true });
});

// ─── AI PROXY ─────────────────────────────────────────────────────────────────
app.post("/api/ai", requireAuth, async (req, res) => {
  const { messages, system } = req.body;
  if (!messages || !system) return res.status(400).json({ error: "Missing fields" });

  try {
    const resp = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${OPENROUTER_KEY}`,
        "Content-Type": "application/json",
        "HTTP-Referer": process.env.APP_URL || "https://portfolio-advisor.up.railway.app",
        "X-Title": "Portfolio Advisor",
      },
      body: JSON.stringify({
        model: AI_MODEL,
        max_tokens: 1500,
        messages: [{ role: "system", content: system }, ...messages],
      }),
    });

    if (!resp.ok) {
      const txt = await resp.text();
      console.error(`OpenRouter error (${resp.status}):`, txt);
      // Never forward the provider's 401/403 — the browser would read it as "your
      // session expired" and log you out. Report it as a bad gateway instead.
      const hint = resp.status === 401 || resp.status === 403
        ? "OpenRouter rejected the API key. Check OPENROUTER_API_KEY in Railway and redeploy."
        : resp.status === 402
        ? "OpenRouter account is out of credits."
        : "The AI service returned an error.";
      return res.status(502).json({ error: hint, detail: txt });
    }

    const data = await resp.json();
    res.json({ content: data.choices?.[0]?.message?.content || "" });
  } catch (err) {
    console.error("AI proxy error:", err);
    res.status(500).json({ error: "AI request failed" });
  }
});

// ─── PRICE FETCHING ───────────────────────────────────────────────────────────
const CRYPTO_IDS = { BTC:"bitcoin", ETH:"ethereum", SOL:"solana", MATIC:"matic-network", BNB:"binancecoin" };

async function yfFetch(symbol) {
  const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=1d`, {
    headers: { "User-Agent": "Mozilla/5.0", "Accept": "application/json" },
  });
  if (!r.ok) return null;
  const d = await r.json();
  const meta = d?.chart?.result?.[0]?.meta;
  if (!meta?.regularMarketPrice) return null;
  const prev = meta.chartPreviousClose || meta.regularMarketPrice;
  return { price: meta.regularMarketPrice, currency: meta.currency, change24h: ((meta.regularMarketPrice - prev) / prev) * 100 };
}

// stooq suffix → currency
const STOOQ_CURRENCY = { DE: "EUR", F: "EUR", BE: "EUR", V: "EUR", UK: "GBp", US: "USD" };

// Exchange suffix translations to try on stooq when Yahoo fails
const STOOQ_FALLBACKS = { MI: ["DE", "UK"], AS: ["DE", "UK"], L: ["UK"] };

async function stooqFetch(symbol) {
  const [base, exchange] = symbol.split(".");
  const suffixesToTry = exchange ? (STOOQ_FALLBACKS[exchange] || [exchange]) : ["DE", "UK", "US"];
  for (const suffix of suffixesToTry) {
    const stooqSym = `${base}.${suffix}`;
    try {
      const r = await fetch(`https://stooq.com/q/l/?s=${encodeURIComponent(stooqSym)}&f=sd2t2ohlcv&h&e=csv`, {
        headers: { "User-Agent": "Mozilla/5.0" },
      });
      if (!r.ok) continue;
      const text = await r.text();
      const row = text.split("\n")[1]?.split(",");
      if (!row || row[6] === "N/D" || !row[6]) continue;
      const close = parseFloat(row[6]);
      const open = parseFloat(row[3]) || close;
      if (isNaN(close)) continue;
      const currency = STOOQ_CURRENCY[suffix] || "USD";
      const change24h = open ? ((close - open) / open) * 100 : 0;
      return { price: close, currency, change24h };
    } catch { continue; }
  }
  return null;
}

async function fetchPrice(symbol) {
  const yf = await yfFetch(symbol).catch(() => null);
  if (yf) return yf;
  return stooqFetch(symbol).catch(() => null);
}

app.post("/api/prices", requireAuth, async (req, res) => {
  const { tickers } = req.body; // { [posId]: "NVDA" }
  if (!tickers || typeof tickers !== "object") return res.json({ prices: {} });

  const symbolToIds = {};
  Object.entries(tickers).forEach(([id, sym]) => {
    if (!sym) return;
    if (!symbolToIds[sym]) symbolToIds[sym] = [];
    symbolToIds[sym].push(id);
  });

  const symbols = Object.keys(symbolToIds);
  if (!symbols.length) return res.json({ prices: {} });

  // Separate crypto from stock/ETF
  const cryptoSymbols = symbols.filter(s => CRYPTO_IDS[s.replace(/-EUR$/, "")]);
  const stockSymbols  = symbols.filter(s => !cryptoSymbols.includes(s));

  const rawPrices = {}; // symbol → { priceEur, change24h }

  // Crypto via CoinGecko (returns EUR directly)
  if (cryptoSymbols.length) {
    const ids = [...new Set(cryptoSymbols.map(s => CRYPTO_IDS[s.replace(/-EUR$/, "")]).filter(Boolean))];
    try {
      const r = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${ids.join(",")}&vs_currencies=eur&include_24hr_change=true`, { headers: { Accept: "application/json" } });
      const data = await r.json();
      cryptoSymbols.forEach(sym => {
        const base = sym.replace(/-EUR$/, "");
        const cgId = CRYPTO_IDS[base];
        if (data[cgId]) rawPrices[sym] = { priceEur: data[cgId].eur, change24h: data[cgId].eur_24h_change || 0 };
      });
    } catch (e) { console.error("CoinGecko error:", e.message); }
  }

  // EUR/USD for stock conversion
  let eurUsd = 1.1;
  if (stockSymbols.length) {
    try { const fx = await yfFetch("EURUSD=X"); if (fx) eurUsd = fx.price; } catch {}
  }

  // Stocks/ETFs via Yahoo Finance with stooq fallback (parallel)
  await Promise.all(stockSymbols.map(async sym => {
    const q = await fetchPrice(sym);
    if (!q) return;
    const priceEur = q.currency === "EUR" ? q.price
      : q.currency === "USD" ? q.price / eurUsd
      : q.currency === "GBp" ? (q.price / 100) * (1 / eurUsd) * 0.87  // approx GBX → EUR
      : q.price;
    rawPrices[sym] = { priceEur, change24h: q.change24h };
  }));

  // Map back to position IDs
  const prices = {};
  Object.entries(symbolToIds).forEach(([sym, ids]) => {
    if (rawPrices[sym]) ids.forEach(id => { prices[id] = rawPrices[sym]; });
  });

  res.json({ prices });
});

// ─── ETORO SYNC ──────────────────────────────────────────────────────────────
const ETORO_API_KEY  = process.env.ETORO_PUBLIC_KEY;
const ETORO_USER_KEY = process.env.ETORO_API_KEY;

function etoroHeaders() {
  return {
    "x-request-id": crypto.randomUUID(),
    "x-api-key": ETORO_API_KEY,
    "x-user-key": ETORO_USER_KEY,
    "Accept": "application/json",
  };
}

// Ticker extraction from eToro image URIs (e.g. "market-avatars/aapl/35x35.png" → "AAPL")
function extractTicker(inst) {
  const img = inst.images?.find(i => i.uri);
  if (!img) return null;
  const match = img.uri.match(/market-avatars\/([^/]+)\//);
  return match ? match[1].toUpperCase() : null;
}

// Map eToro exchangeID to our region
const EXCHANGE_REGION = { 4:"US", 5:"US", 6:"EU", 7:"EM", 38:"EU" };
// Known ticker overrides (eToro image slugs → Yahoo Finance tickers)
const ETORO_TICKER_MAP = {
  "AAPL":"AAPL", "MSFT":"MSFT", "NVDA":"NVDA", "NET":"NET", "DDOG":"DDOG",
  "VRTX":"VRTX", "ABBV":"ABBV", "MELI":"MELI", "VRNS":"VRNS", "TS":"TS",
  "YPF":"YPF", "BAYN.DE":"BAYN.DE",
  // ETFs (image slug is numeric)
  "3275":"SXR8.DE", "2944":"QDVE.DE", "IDEM":"IDEM.L", "10560":"VGWD.DE",
  // Stocks with numeric image slugs — map by instrumentID
  "5712":"NET", "6414":"DDOG", "8666":"VRNS", "8857":"TS", "9495":"YPF",
};

// eToro accounts are in US dollars. To show everything in euros we convert each
// purchase at the EUR/USD rate of the day it was made, and today's value at
// today's rate. Daily rates come from Yahoo (EURUSD=X = dollars per 1 euro).
async function eurUsdDaily(fromDate) {
  const p1 = Math.floor(Date.parse(fromDate) / 1000) - 10 * 86400;
  const p2 = Math.floor(Date.now() / 1000) + 86400;
  const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/EURUSD=X?interval=1d&period1=${p1}&period2=${p2}`, {
    headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" },
  });
  if (!r.ok) return null;
  const d = await r.json();
  const result = d?.chart?.result?.[0];
  if (!result?.timestamp) return null;
  const closes = result.indicators?.quote?.[0]?.close || [];
  const days = [];
  result.timestamp.forEach((t, i) => { if (closes[i] > 0) days.push([new Date(t * 1000).toISOString().slice(0, 10), closes[i]]); });
  if (!days.length) return null;
  const latest = result.meta?.regularMarketPrice || days[days.length - 1][1];
  // rate on a date = last close on or before it (weekends/holidays use Friday's)
  const at = date => {
    if (!date) return latest;
    let lo = 0, hi = days.length - 1, best = days[0][1];
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (days[mid][0] <= date) { best = days[mid][1]; lo = mid + 1; } else hi = mid - 1; }
    return best;
  };
  return { at, latest };
}

app.post("/api/etoro-sync", requireAuth, async (req, res) => {
  if (!ETORO_API_KEY || !ETORO_USER_KEY) {
    return res.status(400).json({ error: "eToro API keys not configured" });
  }

  try {
    // 1. Fetch portfolio (PnL endpoint has all positions + mirrors)
    const pnlResp = await fetch("https://public-api.etoro.com/api/v1/trading/info/real/pnl", { headers: etoroHeaders() });
    if (!pnlResp.ok) {
      const txt = await pnlResp.text();
      console.error(`eToro error (${pnlResp.status}):`, txt);
      const hint = pnlResp.status === 401 || pnlResp.status === 403
        ? "eToro rejected the API keys. Check ETORO_PUBLIC_KEY / ETORO_API_KEY in Railway."
        : "eToro API error";
      return res.status(502).json({ error: hint, detail: txt });
    }
    const pnlData = await pnlResp.json();
    const rawPositions = pnlData.clientPortfolio?.positions || [];
    const mirrors = pnlData.clientPortfolio?.mirrors || [];

    // 2. Fetch instrument display data for names + tickers
    const instResp = await fetch("https://public-api.etoro.com/api/v1/market-data/instruments", { headers: etoroHeaders() });
    const instData = instResp.ok ? await instResp.json() : {};
    const instList = instData.instrumentDisplayDatas || [];
    const instMap = {};
    instList.forEach(i => { instMap[i.instrumentID] = i; });

    // 3. Exchange rates for every purchase date
    const allOpen = [...rawPositions, ...mirrors.flatMap(m => m.positions || [])];
    const firstDate = allOpen.map(p => p.openDateTime?.slice(0, 10)).filter(Boolean).sort()[0] || new Date().toISOString().slice(0, 10);
    let fx = await eurUsdDaily(firstDate).catch(() => null);
    if (!fx) {
      // fall back to monthly rates, then to a fixed rate, rather than showing dollars as euros
      const monthly = await yfMonthly("EURUSD=X").catch(() => null);
      const keys = monthly ? Object.keys(monthly.points).sort() : [];
      const latest = keys.length ? monthly.points[keys[keys.length - 1]] : 1.1;
      fx = { latest, at: d => (d && monthly ? nearestBefore(monthly.points, d.slice(0, 7)) : null) || latest };
      console.warn("eToro sync: daily EUR/USD unavailable, using", monthly ? "monthly rates" : "1.10");
    }
    const toEur = (usd, date) => (usd || 0) / fx.at(date);
    const r2 = n => Math.round(n * 100) / 100;

    // 4. Group raw positions by instrumentID → aggregate into single positions with lots
    const grouped = {};
    rawPositions.forEach(p => {
      const id = p.instrumentID;
      if (!grouped[id]) grouped[id] = [];
      grouped[id].push(p);
    });

    const positions = Object.entries(grouped).map(([instId, lots]) => {
      const inst = instMap[parseInt(instId)] || {};
      const rawTicker = extractTicker(inst) || instId.toString();
      const ticker = ETORO_TICKER_MAP[rawTicker] || ETORO_TICKER_MAP[instId] || rawTicker;
      const isEtf = inst.instrumentTypeID === 6;
      const type = isEtf ? "etf" : "stock";
      const region = EXCHANGE_REGION[inst.exchangeID] || "US";
      const name = inst.instrumentDisplayName || ticker;

      const mappedLots = lots.map(l => {
        const date = l.openDateTime ? l.openDateTime.split("T")[0] : null;
        return {
          date,
          invested: r2(toEur(l.amount, date)),           // what you paid, in € on that day
          units: l.units || null,
          valueNow: toEur((l.amount || 0) + (l.unrealizedPnL?.pnL || 0), null), // € at today's rate
        };
      });

      const totalUnits = mappedLots.reduce((s, l) => s + (l.units || 0), 0);
      const totalInvested = mappedLots.reduce((s, l) => s + l.invested, 0);
      const totalValue = mappedLots.reduce((s, l) => s + l.valueNow, 0);

      return {
        ticker, name, type, region, units: totalUnits, invested: r2(totalInvested),
        currentValue: r2(totalValue), pnl: r2(totalValue - totalInvested),
        lots: mappedLots.map(l => ({ date: l.date, invested: l.invested, units: l.units })),
      };
    });

    // 5. Mirrors (copy-trading / managed portfolios like Target2033-FT, Core-Moderate).
    // Each becomes one holding whose purchases are the dates the copied trades opened.
    const mirrorPositions = mirrors.map((m, i) => {
      const byDate = {};
      let valueNow = 0;
      (m.positions || []).forEach(p => {
        const date = p.openDateTime ? p.openDateTime.split("T")[0] : null;
        const k = date || "none";
        byDate[k] = (byDate[k] || 0) + toEur(p.amount, date);
        valueNow += toEur((p.amount || 0) + (p.unrealizedPnL?.pnL || 0), null);
      });
      const dates = Object.keys(byDate).filter(d => d !== "none").sort();
      // Cash the copied trader hasn't invested yet still belongs to you
      const idle = Number(m.availableAmount) > 0 ? Number(m.availableAmount) : 0;
      if (idle) {
        const d = dates[0] || "none";
        byDate[d] = (byDate[d] || 0) + toEur(idle, dates[0] || null);
        valueNow += toEur(idle, null);
      }
      const lots = Object.entries(byDate)
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([d, eur]) => ({ date: d === "none" ? null : d, invested: r2(eur), units: null }));
      const invested = lots.reduce((s, l) => s + l.invested, 0);
      return {
        ticker: null,
        name: m.parentUsername ? `Copy: ${m.parentUsername}` : `Managed Portfolio ${i + 1}`,
        type: "fund",
        region: "Global",
        units: null,
        invested: r2(invested),
        currentValue: r2(valueNow),
        pnl: r2(valueNow - invested),
        lots: lots.length ? lots : [{ date: null, invested: 0, units: null }],
      };
    });

    console.log(`eToro sync: ${positions.length} holdings + ${mirrorPositions.length} copy portfolios, EUR/USD now ${fx.latest.toFixed(4)}`);
    res.json({ positions: [...positions, ...mirrorPositions], fxRate: fx.latest });
  } catch (err) {
    console.error("eToro sync error:", err);
    res.status(500).json({ error: "eToro sync failed" });
  }
});

// ─── BINANCE SYNC ────────────────────────────────────────────────────────────
const BINANCE_API_KEY    = process.env.BINANCE_PUBLIC_KEY;
const BINANCE_SECRET_KEY = process.env.BINANCE_API_KEY;

function binanceSign(queryString) {
  return queryString + "&signature=" + crypto.createHmac("sha256", BINANCE_SECRET_KEY).update(queryString).digest("hex");
}

// Coins we care about (skip dust like ETHW, PIXEL, W, etc.)
const BINANCE_RELEVANT = new Set(["BTC","ETH","SOL","BNB","MATIC","ADA","AVAX","LINK","XRP","DOT","USDT","USDC","DAI"]);

app.post("/api/binance-sync", requireAuth, async (req, res) => {
  if (!BINANCE_API_KEY || !BINANCE_SECRET_KEY) {
    return res.status(400).json({ error: "Binance API keys not configured" });
  }

  try {
    const ts = Date.now();
    const headers = { "X-MBX-APIKEY": BINANCE_API_KEY };

    // 1. Spot balances
    const spotResp = await fetch("https://api.binance.com/api/v3/account?" + binanceSign("timestamp=" + ts), { headers });
    if (!spotResp.ok) {
      const txt = await spotResp.text();
      console.error(`Binance error (${spotResp.status}):`, txt);
      return res.status(502).json({ error: "Binance rejected the request. Check BINANCE_PUBLIC_KEY / BINANCE_API_KEY in Railway.", detail: txt });
    }
    const spotData = await spotResp.json();
    const spotBalances = {};
    (spotData.balances || []).forEach(b => {
      const amount = parseFloat(b.free) + parseFloat(b.locked);
      if (amount > 0) spotBalances[b.asset] = (spotBalances[b.asset] || 0) + amount;
    });

    // 2. Simple Earn (staked) balances
    const earnResp = await fetch("https://api.binance.com/sapi/v1/simple-earn/flexible/position?" + binanceSign("timestamp=" + Date.now()), { headers });
    const earnData = earnResp.ok ? await earnResp.json() : {};
    const earnBalances = {};
    (earnData.rows || []).forEach(r => {
      const amount = parseFloat(r.totalAmount) || 0;
      if (amount > 0) earnBalances[r.asset] = (earnBalances[r.asset] || 0) + amount;
    });

    // 3. Merge: LD* tokens in spot are the Earn wrapper, but we already got Earn separately
    // So combine spot (excluding LD*) + earn
    const merged = {};
    Object.entries(spotBalances).forEach(([asset, amount]) => {
      if (asset.startsWith("LD")) return; // skip LD wrappers, we have the real earn amounts
      if (!BINANCE_RELEVANT.has(asset)) return;
      merged[asset] = (merged[asset] || 0) + amount;
    });
    Object.entries(earnBalances).forEach(([asset, amount]) => {
      if (!BINANCE_RELEVANT.has(asset)) return;
      merged[asset] = (merged[asset] || 0) + amount;
    });

    const positions = Object.entries(merged).map(([asset, units]) => {
      const isStable = ["USDT","USDC","DAI"].includes(asset);
      return {
        asset,
        ticker: isStable ? null : asset,
        units: isStable ? null : units,
        amount: units,
      };
    });

    res.json({ positions });
  } catch (err) {
    console.error("Binance sync error:", err);
    res.status(500).json({ error: "Binance sync failed" });
  }
});

// ─── MONTHLY PRICE HISTORY ───────────────────────────────────────────────────
// Used by the Overview to rebuild "what was my portfolio worth each month".
// Returns { series: { [ticker]: { "YYYY-MM": priceEur } } }. Cached 12h in memory.
const HISTORY_TTL = 12 * 60 * 60 * 1000;
const historyCache = new Map();

async function yfMonthly(symbol) {
  const cached = historyCache.get(symbol);
  if (cached && Date.now() - cached.at < HISTORY_TTL) return cached.data;
  const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1mo&range=10y`, {
    headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" },
  });
  if (!r.ok) return null;
  const d = await r.json();
  const result = d?.chart?.result?.[0];
  if (!result?.timestamp) return null;
  const closes = result.indicators?.quote?.[0]?.close || [];
  const points = {};
  result.timestamp.forEach((t, i) => {
    const c = closes[i];
    if (c == null) return;
    points[new Date(t * 1000).toISOString().slice(0, 7)] = c;
  });
  if (!Object.keys(points).length) return null;
  const data = { currency: result.meta?.currency, points };
  historyCache.set(symbol, { at: Date.now(), data });
  return data;
}

function nearestBefore(points, month) {
  if (points[month] != null) return points[month];
  const keys = Object.keys(points).filter(k => k <= month).sort();
  return keys.length ? points[keys[keys.length - 1]] : null;
}

app.post("/api/history", requireAuth, async (req, res) => {
  const tickers = [...new Set((req.body?.tickers || []).filter(t => typeof t === "string" && t))].slice(0, 60);
  if (!tickers.length) return res.json({ series: {} });

  const [eurUsd, gbpEur] = await Promise.all([
    yfMonthly("EURUSD=X").catch(() => null),
    yfMonthly("GBPEUR=X").catch(() => null),
  ]);

  const series = {};
  await Promise.all(tickers.map(async ticker => {
    try {
      const base = ticker.replace(/-EUR$/, "");
      let data = null;
      if (CRYPTO_IDS[base] || ["ADA","AVAX","LINK","XRP","DOT"].includes(base)) {
        data = await yfMonthly(`${base}-EUR`);
      } else {
        data = await yfMonthly(ticker);
        if (!data) {
          const [sym, exchange] = ticker.split(".");
          for (const alt of (STOOQ_FALLBACKS[exchange] || [])) {
            data = await yfMonthly(`${sym}.${alt === "UK" ? "L" : alt}`).catch(() => null);
            if (data) break;
          }
        }
      }
      if (!data) return;
      const out = {};
      for (const [month, price] of Object.entries(data.points)) {
        const cur = data.currency;
        let eur = price;
        if (cur === "USD") {
          const fx = eurUsd ? nearestBefore(eurUsd.points, month) : null;
          eur = price / (fx || 1.1);
        } else if (cur === "GBp" || cur === "GBP") {
          const fx = gbpEur ? nearestBefore(gbpEur.points, month) : null;
          eur = (cur === "GBp" ? price / 100 : price) * (fx || 1.17);
        }
        out[month] = eur;
      }
      series[ticker] = out;
    } catch (e) { console.error("history error", ticker, e.message); }
  }));

  res.json({ series });
});

// ─── HISTORICAL PRICE ─────────────────────────────────────────────────────────
app.post("/api/price-at-date", requireAuth, async (req, res) => {
  const { ticker, date } = req.body; // date: "YYYY-MM-DD"
  if (!ticker || !date) return res.status(400).json({ error: "Missing ticker or date" });

  const dateObj = new Date(date + "T12:00:00Z");
  const period1 = Math.floor(dateObj.getTime() / 1000);
  const period2 = period1 + 7 * 86400; // +7 days to handle weekends/holidays

  const cryptoId = CRYPTO_IDS[ticker.replace(/-EUR$/, "")];

  try {
    if (cryptoId) {
      // CoinGecko historical — crypto trades every day
      const d = dateObj.getUTCDate(), m = dateObj.getUTCMonth() + 1, y = dateObj.getUTCFullYear();
      const cgDate = `${String(d).padStart(2,"0")}-${String(m).padStart(2,"0")}-${y}`;
      const r = await fetch(`https://api.coingecko.com/api/v3/coins/${cryptoId}/history?date=${cgDate}&localization=false`, {
        headers: { Accept: "application/json" },
      });
      const data = await r.json();
      const priceEur = data?.market_data?.current_price?.eur;
      if (!priceEur) return res.status(404).json({ error: "No price found for that date" });
      return res.json({ priceEur });
    }

    // Yahoo Finance historical chart (no stooq fallback for historical — stooq historical is unreliable)
    let eurUsd = 1.1;
    try { const fx = await yfFetch("EURUSD=X"); if (fx) eurUsd = fx.price; } catch {}

    // Try the given ticker first, then stooq exchange variants
    let price = null, currency = null;

    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&period1=${period1}&period2=${period2}`;
    const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" } });
    if (r.ok) {
      const d = await r.json();
      const result = d?.chart?.result?.[0];
      price = result?.indicators?.quote?.[0]?.close?.find(c => c != null) ?? null;
      currency = result?.meta?.currency ?? null;
    }

    // Fallback: try alternative exchange suffixes on Yahoo
    if (!price) {
      const [base, exchange] = ticker.split(".");
      const alts = STOOQ_FALLBACKS[exchange] || [];
      for (const alt of alts) {
        const altTicker = `${base}.${alt === "UK" ? "L" : alt}`; // stooq .UK = Yahoo .L
        const altUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(altTicker)}?interval=1d&period1=${period1}&period2=${period2}`;
        try {
          const ar = await fetch(altUrl, { headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" } });
          if (!ar.ok) continue;
          const ad = await ar.json();
          const aresult = ad?.chart?.result?.[0];
          const ap = aresult?.indicators?.quote?.[0]?.close?.find(c => c != null);
          if (ap) { price = ap; currency = aresult?.meta?.currency; break; }
        } catch { continue; }
      }
    }

    if (!price) return res.status(404).json({ error: "No price data for that date" });

    const gbpEur = 1 / eurUsd * 0.87;
    const priceEur = currency === "EUR" ? price
      : currency === "USD" ? price / eurUsd
      : currency === "GBp" ? (price / 100) * gbpEur
      : currency === "GBP" ? price * gbpEur
      : price / eurUsd; // assume USD as last resort

    res.json({ priceEur });
  } catch (e) {
    console.error("price-at-date error:", e);
    res.status(500).json({ error: "Price lookup failed" });
  }
});

// ─── STATIC CLIENT ────────────────────────────────────────────────────────────
const clientDist = path.join(__dirname, "../client/dist");
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get("*", (_req, res) => res.sendFile(path.join(clientDist, "index.html")));
} else {
  app.get("/", (_req, res) => res.send("Run: npm run build"));
}

app.listen(PORT, () =>
  console.log(`Portfolio Advisor · port ${PORT} · model: ${AI_MODEL}`)
);

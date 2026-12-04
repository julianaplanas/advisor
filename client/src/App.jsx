import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "./api.js";
import "./styles.css";
import { DEFAULT_PORTFOLIO, ASSET_LOOKUP } from "./lib/constants.js";
import {
  totals as calcTotals, allPurchases, valueSeries, yearlyResults, annualizedReturn,
  insights as calcInsights, currentValue, tickerOf, todayISO,
} from "./lib/finance.js";
import { buildContext, SYSTEM_PROMPT } from "./lib/advisor.js";
import { eur } from "./lib/format.js";
import { Icon, Toasts } from "./components/ui.jsx";
import ChatSidebar from "./components/ChatSidebar.jsx";
import { PositionModal, AddPurchaseModal, ApplyModal } from "./components/Modals.jsx";
import Overview from "./pages/Overview.jsx";
import Holdings from "./pages/Holdings.jsx";
import Activity from "./pages/Activity.jsx";
import Plan from "./pages/Plan.jsx";
import Research from "./pages/Research.jsx";

const PAGES = [
  ["overview", "Overview", "home"],
  ["holdings", "Holdings", "list"],
  ["activity", "Activity", "clock"],
  ["plan", "Plan", "target"],
  ["research", "Research", "book"],
];

const SUGGESTIONS = {
  overview: [
    "How much did I actually make this year, and how does it compare to last year?",
    "Explain my annualized return like I'm not a finance person.",
    "What's the single biggest risk in my portfolio right now?",
  ],
  holdings: [
    "Which holding has done best relative to what I paid, and which worst?",
    "Am I paying too much in fees anywhere?",
    "Is anything here redundant with something else I own?",
  ],
  activity: [
    "Summarise what I bought this year and how it's doing.",
    "Do I buy regularly or in bursts? Would a monthly plan suit me better?",
    "Which purchase timing was my best and my worst?",
  ],
  plan: [
    "Help me define a long-term strategy, one question at a time.",
    "How should I split my next €500?",
    "Am I drifting from my strategy?",
  ],
  research: [
    "What tax should I expect if I sell some of my winners this year in Spain?",
    "Explain the difference between my ETFs and my BBVA funds.",
  ],
};

const DEFAULT_PROFILE = { residence: "Spain", taxCountry: "Spain", employment: "Autónoma in Spain", extra: "", strategy: "" };

function useMedia(q) {
  const [m, setM] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const h = () => setM(mq.matches);
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, [q]);
  return m;
}
const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } };

// ─── Login ────────────────────────────────────────────────────────────────────
function Login({ onLogin }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  async function submit(e) {
    e.preventDefault(); setLoading(true); setError("");
    try { await api.login(username, password); onLogin(); }
    catch { setError("That username and password don't match."); }
    setLoading(false);
  }
  return (
    <div className="login">
      <form className="card login-card" onSubmit={submit}>
        <div className="brand" style={{ padding: "0 0 14px" }}><span className="brand-mark">◆</span> Portfolio Advisor</div>
        <div className="muted" style={{ marginBottom: 18 }}>Sign in to see your money.</div>
        <div className="field-label">Username</div>
        <input className="input" value={username} onChange={e => setUsername(e.target.value)} autoFocus autoComplete="username" />
        <div className="field-label" style={{ marginTop: 12 }}>Password</div>
        <input className="input" type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" />
        {error && <div className="note warn" style={{ marginTop: 12 }}>{error}</div>}
        <button className="btn primary" style={{ width: "100%", marginTop: 16, padding: 11 }} disabled={loading}>{loading ? "Signing in…" : "Sign in"}</button>
      </form>
    </div>
  );
}

// ─── App ──────────────────────────────────────────────────────────────────────
export default function App() {
  const [authed, setAuthed] = useState(null);
  const [positions, setPositions] = useState(DEFAULT_PORTFOLIO);
  const [profile, setProfile] = useState(DEFAULT_PROFILE);
  const [chat, setChat] = useState([]);
  const [priceData, setPriceData] = useState({});
  const [history, setHistory] = useState({});
  const [historyLoading, setHistoryLoading] = useState(false);
  const [page, setPage] = useState(() => lsGet("advisor.page", "overview"));
  const [viewDetail, setViewDetail] = useState("");
  // Docked by default on big screens; on phones/tablets it opens on demand.
  const [chatOpen, setChatOpen] = useState(() => window.matchMedia("(min-width: 1200px)").matches && lsGet("advisor.chatOpen", true));
  const [chatLoading, setChatLoading] = useState(false);
  const [openPosId, setOpenPosId] = useState(null);
  const [adding, setAdding] = useState(null); // null | {initial}
  const [applyChanges, setApplyChanges] = useState(null);
  const [busy, setBusy] = useState({});
  const [toasts, setToasts] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const saved = useRef({});
  const wide = useMedia("(min-width: 1200px)");

  const toast = useCallback((text, kind) => {
    const id = Math.random();
    setToasts(t => [...t, { id, text, kind }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), kind === "error" ? 6000 : 2600);
  }, []);
  const setBusyKey = (k, v) => setBusy(b => ({ ...b, [k]: v }));

  useEffect(() => { lsSet("advisor.page", page); setViewDetail(""); }, [page]);
  useEffect(() => { if (window.matchMedia("(min-width: 1200px)").matches) lsSet("advisor.chatOpen", chatOpen); }, [chatOpen]);

  // ── Auth + load ────────────────────────────────────────────────────────────
  useEffect(() => {
    api.me().then(() => setAuthed(true)).catch(() => setAuthed(false));
    const out = () => { setAuthed(false); setLoaded(false); };
    window.addEventListener("auth:logout", out);
    return () => window.removeEventListener("auth:logout", out);
  }, []);

  useEffect(() => {
    if (!authed) return;
    const get = k => api.storageGet(k).then(r => { saved.current[k] = r.value; return JSON.parse(r.value); });
    Promise.allSettled([get("portfolio-positions"), get("chat-history"), get("user-profile")]).then(([p, c, pr]) => {
      if (p.status === "fulfilled" && Array.isArray(p.value) && p.value.length) {
        setPositions(p.value.map(x => {
          if (x.ticker) return x;
          const m = ASSET_LOOKUP[x.name?.trim().toUpperCase().split(" ")[0]] || ASSET_LOOKUP[x.name?.trim().toUpperCase()];
          return m ? { ...x, ticker: m.ticker } : x;
        }));
      }
      if (c.status === "fulfilled" && Array.isArray(c.value)) setChat(c.value);
      if (pr.status === "fulfilled" && pr.value && typeof pr.value === "object") setProfile({ ...DEFAULT_PROFILE, ...pr.value });
      setLoaded(true);
    });
  }, [authed]);

  // Save only after the first load finished, and only when something changed —
  // so a slow load can never overwrite your data with the defaults.
  function usePersist(key, value) {
    useEffect(() => {
      if (!authed || !loaded) return;
      const s = JSON.stringify(value);
      if (saved.current[key] === s) return;
      saved.current[key] = s;
      api.storageSet(key, s).catch(e => toast(`Couldn't save: ${e.message}`, "error"));
    }, [value, authed, loaded]); // eslint-disable-line
  }
  usePersist("portfolio-positions", positions);
  usePersist("chat-history", chat);
  usePersist("user-profile", profile);

  // ── Prices ─────────────────────────────────────────────────────────────────
  const refreshPrices = useCallback(async (quiet) => {
    setBusyKey("prices", true);
    try {
      const tickers = {};
      positions.forEach(p => { const t = tickerOf(p); if (t) tickers[p.id] = t; });
      const { prices = {} } = await api.prices(tickers);
      setPriceData(prices);
      setPositions(ps => ps.map(p => (prices[p.id] && p.units > 0 ? { ...p, value: Math.round(currentValue(p, prices) * 100) / 100 } : p)));
      if (!quiet) toast(`Prices updated for ${Object.keys(prices).length} holdings`);
    } catch (e) { toast(`Couldn't update prices: ${e.message}`, "error"); }
    setBusyKey("prices", false);
  }, [positions, toast]);

  const didInitialRefresh = useRef(false);
  useEffect(() => {
    if (loaded && !didInitialRefresh.current) { didInitialRefresh.current = true; refreshPrices(true); }
  }, [loaded, refreshPrices]);

  // Monthly price history for the "worth over time" chart
  const historyKey = useMemo(() => [...new Set(positions
    .filter(p => p.units > 0 && tickerOf(p) && (p.lots || []).some(l => l.date))
    .map(p => tickerOf(p)))].sort().join(","), [positions]);
  useEffect(() => {
    if (!loaded || !historyKey) return;
    const missing = historyKey.split(",").filter(t => !history[t]);
    if (!missing.length) return;
    setHistoryLoading(true);
    api.history(missing)
      .then(({ series = {} }) => setHistory(h => ({ ...h, ...series })))
      .catch(() => {})
      .finally(() => setHistoryLoading(false));
  }, [loaded, historyKey]); // eslint-disable-line

  // ── Derived numbers ────────────────────────────────────────────────────────
  const today = todayISO();
  const totals = useMemo(() => calcTotals(positions, priceData), [positions, priceData]);
  const purchases = useMemo(() => allPurchases(positions, priceData), [positions, priceData]);
  const series = useMemo(() => valueSeries(positions, priceData, history, today), [positions, priceData, history, today]);
  const yearly = useMemo(() => yearlyResults(series.points, today), [series, today]);
  const annualized = useMemo(() => annualizedReturn(positions, priceData, today), [positions, priceData, today]);
  const insightList = useMemo(() => calcInsights(positions, priceData, { yearly, undatedCount: series.undatedCount }), [positions, priceData, yearly, series.undatedCount]);

  const openPos = openPosId ? positions.find(p => p.id === openPosId) : null;
  const pageLabel = PAGES.find(p => p[0] === page)?.[1];
  const viewText = openPos
    ? `The ${openPos.name} (${openPos.platform}) detail panel: worth €${Math.round(currentValue(openPos, priceData))}, paid €${Math.round(openPos.invested ?? openPos.value)}.`
    : viewDetail || `${pageLabel} page.`;

  // ── Advisor chat ───────────────────────────────────────────────────────────
  async function sendChat(text) {
    let history = chat.filter(m => !m.error);
    if (text == null) { // retry: resend the last user message
      const lastUser = [...history].reverse().find(m => m.role === "user");
      if (!lastUser) return;
      history = history.slice(0, history.lastIndexOf(lastUser));
      text = lastUser.content;
    }
    const msgs = [...history, { role: "user", content: text }];
    setChat(msgs);
    setChatLoading(true);
    try {
      const ctx = buildContext({ positions, priceData, profile, yearly, annualized });
      const { content } = await api.ai(SYSTEM_PROMPT(ctx, profile.strategy, viewText), msgs);
      setChat([...msgs, { role: "assistant", content }]);
    } catch (e) {
      setChat([...msgs, { role: "assistant", content: e.message || "Something went wrong.", error: true }]);
    }
    setChatLoading(false);
  }
  function ask(prompt) {
    setChatOpen(true);
    if (!chatLoading) sendChat(prompt);
  }
  function clearChat() {
    if (window.confirm("Clear the whole conversation? The advisor will forget it. This can't be undone.")) setChat([]);
  }

  async function extractChanges() {
    const last = [...chat].reverse().find(m => m.role === "assistant" && !m.error);
    if (!last) return;
    setBusyKey("extract", true);
    const list = positions.map(p => `id:${p.id} name:"${p.name}" platform:"${p.platform}" type:${p.type} region:${p.region}`).join("\n");
    const prompt = `Based on this advisor message, extract all specific investment actions recommended (amounts to invest in specific assets).

ADVISOR MESSAGE:
${last.content}

CURRENT PORTFOLIO POSITIONS:
${list}

Return ONLY a JSON array. No explanation, no markdown, no code fences. Each item:
{"mode":"update"|"add","positionId":"<existing id or null>","name":"<asset>","platform":"<platform>","type":"stock"|"etf"|"crypto"|"fund"|"cash","region":"US"|"EU"|"EM"|"Crypto"|"Global","addAmount":<EUR number>}

Rules: only items with a specific euro amount; match existing positions by name and set positionId; if none, return [].`;
    try {
      const { content } = await api.ai("You are a data extractor. Return only valid JSON arrays. No explanation.", [{ role: "user", content: prompt }]);
      const parsed = JSON.parse(content.replace(/```json|```/g, "").trim());
      if (Array.isArray(parsed) && parsed.length) setApplyChanges(parsed);
      else toast("No specific amounts in that answer. Ask the advisor for a concrete split first.");
    } catch (e) { toast(e.message?.includes("JSON") ? "Couldn't read amounts from that answer." : e.message, "error"); }
    setBusyKey("extract", false);
  }

  async function extractStrategy() {
    setBusyKey("strategy", true);
    const conversation = chat.filter(m => !m.error).map(m => `${m.role === "user" ? "User" : "Advisor"}: ${m.content}`).join("\n\n");
    try {
      const { content } = await api.ai(
        "You are a strategy distiller. Extract the agreed investment strategy from this conversation into a concise, actionable plan. Format: target allocation % by category, time horizon, DCA plan, rebalancing rules, risk tolerance. Plain text, no markdown. Under 200 words. Only include what was actually agreed.",
        [{ role: "user", content: `Extract the strategy from this conversation:\n\n${conversation}` }]
      );
      if (content?.trim()) { setProfile(p => ({ ...p, strategy: content.trim() })); toast("Strategy saved — see it in Plan. The advisor follows it from now on."); }
    } catch (e) { toast(e.message, "error"); }
    setBusyKey("strategy", false);
  }

  // ── Portfolio changes ──────────────────────────────────────────────────────
  function recordPurchase({ name, platform, type, region, ticker, annualFee, invested, units, date }, intoId) {
    const lot = { date: date || null, invested, units: units || null };
    setPositions(ps => {
      const ex = intoId ? ps.find(p => p.id === intoId) : ps.find(p =>
        (ticker && p.ticker && p.ticker.toUpperCase() === ticker.toUpperCase()) || p.name.toLowerCase() === name.toLowerCase());
      if (ex) {
        return ps.map(p => {
          if (p.id !== ex.id) return p;
          const lots = [...(p.lots?.length ? p.lots : [{ date: null, invested: p.invested ?? p.value, units: p.units ?? null }]), lot];
          const inv = lots.reduce((s, l) => s + (l.invested || 0), 0);
          const known = lots.filter(l => l.units > 0);
          const u = known.length ? known.reduce((s, l) => s + l.units, 0) : null;
          const next = { ...p, lots, invested: inv, units: u };
          next.value = priceData[p.id] && u ? currentValue(next, priceData) : (p.value ?? 0) + invested;
          return next;
        });
      }
      return [...ps, {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        name, platform, type, region, ticker: ticker || null, annualFee: annualFee || 0,
        value: invested, invested, units: units || null, lots: [lot],
      }];
    });
  }

  function onAddPurchase(data) {
    recordPurchase(data);
    setAdding(null);
    toast(`Saved: ${eur(data.invested)} of ${data.name}`);
    if (data.units && data.ticker) setTimeout(() => refreshPrices(true), 50);
  }

  function savePosition(next) {
    if (priceData[next.id] && next.units > 0) next = { ...next, value: Math.round(currentValue(next, priceData) * 100) / 100 };
    setPositions(ps => ps.map(p => (p.id === next.id ? next : p)));
    toast("Saved");
    if (next.ticker && next.units > 0 && !priceData[next.id]) setTimeout(() => refreshPrices(true), 50);
  }

  function deletePosition(id) {
    const p = positions.find(x => x.id === id);
    setPositions(ps => ps.filter(x => x.id !== id));
    setOpenPosId(null);
    toast(`Deleted ${p?.name || "holding"}`);
  }

  function applyToPortfolio(rows) {
    rows.forEach(r => {
      const amount = parseFloat(r.addAmount) || 0;
      if (amount <= 0) return;
      const ex = positions.find(p => p.id === r.positionId);
      recordPurchase({
        name: ex?.name || r.name, platform: ex?.platform || r.platform, type: ex?.type || r.type, region: ex?.region || r.region,
        ticker: ex?.ticker || null, annualFee: ex?.annualFee || 0, invested: amount, units: null, date: today,
      }, ex?.id);
    });
    setApplyChanges(null);
    toast(`Recorded ${rows.length} purchase${rows.length > 1 ? "s" : ""} dated today`);
  }

  async function syncEtoro() {
    setBusyKey("etoro", true);
    try {
      const { positions: list, fxRate } = await api.etoroSync();
      if (!list?.length) { toast("eToro returned no positions."); return; }
      setPositions(cur => {
        const rest = cur.filter(p => p.platform !== "eToro");
        const next = list.map(ep => {
          const ex = cur.find(p => p.platform === "eToro" && ((p.ticker && ep.ticker && p.ticker.toUpperCase() === ep.ticker.toUpperCase()) || p.name.toLowerCase() === ep.name.toLowerCase()));
          const look = ASSET_LOOKUP[ep.ticker?.split(".")[0]?.toUpperCase()];
          return {
            id: ex?.id || ep.ticker?.toLowerCase().replace(/\./g, "_") || Date.now().toString(36) + Math.random().toString(36).slice(2),
            platform: "eToro", name: look?.name || ep.name, ticker: ep.ticker || null, type: ep.type,
            region: ep.region || look?.region || "US", annualFee: look?.annualFee || ex?.annualFee || 0,
            units: ep.units || null, invested: ep.invested, value: ep.currentValue ?? ep.invested,
            lots: ep.lots || [{ date: null, invested: ep.invested, units: ep.units }],
          };
        });
        return [...rest, ...next];
      });
      toast(`Synced ${list.length} eToro holdings · converted from USD at each purchase date's rate${fxRate ? ` (today $${fxRate.toFixed(3)} per €)` : ""}`);
      setTimeout(() => refreshPrices(true), 50);
    } catch (e) { toast(`eToro sync failed: ${e.message}`, "error"); }
    finally { setBusyKey("etoro", false); }
  }

  async function syncBinance() {
    setBusyKey("binance", true);
    try {
      const { positions: list } = await api.binanceSync();
      if (!list?.length) { toast("Binance returned no balances."); return; }
      setPositions(cur => {
        const rest = cur.filter(p => p.platform !== "Binance");
        const next = list.map(bp => {
          const ex = cur.find(p => p.platform === "Binance" && p.name?.toUpperCase() === bp.asset);
          // Binance doesn't report what you paid, so keep your purchase history and only update the coin count.
          const lots = ex?.lots?.length ? ex.lots : [{ date: null, invested: ex?.invested || 0, units: bp.units }];
          return {
            id: ex?.id || bp.asset.toLowerCase(), platform: "Binance", name: bp.asset, ticker: bp.ticker,
            type: "crypto", region: "Crypto", annualFee: 0, units: bp.units,
            invested: ex?.invested || 0, value: bp.ticker ? (ex?.value || 0) : bp.amount, lots,
          };
        });
        return [...rest, ...next];
      });
      toast(`Synced ${list.length} Binance balances`);
      setTimeout(() => refreshPrices(true), 50);
    } catch (e) { toast(`Binance sync failed: ${e.message}`, "error"); }
    finally { setBusyKey("binance", false); }
  }

  // ── Render ─────────────────────────────────────────────────────────────────
  if (authed === null) return <div className="login muted">Loading…</div>;
  if (!authed) return <Login onLogin={() => setAuthed(true)} />;

  const docked = chatOpen && wide;
  const go = p => { setOpenPosId(null); setPage(p); };
  const common = { positions, priceData, totals, ask, go, openPosition: setOpenPosId };

  return (
    <div className={`shell${docked ? " chat-docked" : ""}`}>
      <nav className="nav">
        <div className="brand"><span className="brand-mark">◆</span> Advisor</div>
        {PAGES.map(([k, label, icon]) => (
          <button key={k} className={`nav-item${page === k ? " active" : ""}`} onClick={() => go(k)}>
            <Icon name={icon} />{label}
          </button>
        ))}
        <div className="nav-spacer" />
        <button className="nav-item nav-extra" onClick={() => setChatOpen(o => !o)}><Icon name="panel" />{chatOpen ? "Hide advisor" : "Show advisor"}</button>
        <button className="nav-item nav-extra" onClick={() => api.logout().finally(() => setAuthed(false))}><Icon name="logout" />Sign out</button>
        <div className="nav-total">
          <div className="muted" style={{ fontSize: 12 }}>Total</div>
          <div className="big num">{eur(totals.value)}</div>
          <div className={`num ${totals.gain >= 0 ? "up" : "down"}`} style={{ fontSize: 12.5 }}>{eur(totals.gain, { sign: true })} all time</div>
        </div>
      </nav>

      <main className="main">
        {page === "overview" && <Overview {...common} series={series} yearly={yearly} annualized={annualized} insights={insightList} historyLoading={historyLoading} />}
        {page === "holdings" && <Holdings {...common} busy={busy} onAdd={() => setAdding({})} onRefresh={() => refreshPrices(false)} onSyncEtoro={syncEtoro} onSyncBinance={syncBinance} />}
        {page === "activity" && <Activity purchases={purchases} ask={ask} openPosition={setOpenPosId} onAdd={() => setAdding({})} setView={setViewDetail} />}
        {page === "plan" && <Plan {...common} profile={profile} setProfile={setProfile} />}
        {page === "research" && <Research ask={ask} />}
      </main>

      {chatOpen && (
        <ChatSidebar
          floating={!wide}
          messages={chat}
          loading={chatLoading}
          onSend={sendChat}
          onClear={clearChat}
          onClose={() => setChatOpen(false)}
          viewLabel={openPos ? openPos.name : pageLabel}
          suggestions={openPos ? [`Should I add more ${openPos.name}, hold, or trim?`, `How has ${openPos.name} done since I first bought it?`] : SUGGESTIONS[page]}
          hasStrategy={!!profile.strategy}
          onApply={extractChanges}
          onSaveStrategy={extractStrategy}
          extracting={busy.extract}
          extractingStrategy={busy.strategy}
        />
      )}
      {!chatOpen && (
        <button className="fab" onClick={() => setChatOpen(true)}><Icon name="chat" size={19} /><span className="lbl">Ask the advisor</span></button>
      )}

      {openPos && (
        <PositionModal key={openPos.id + JSON.stringify(openPos.lots || []).length} pos={openPos} priceData={priceData}
          onClose={() => setOpenPosId(null)} onSave={savePosition} onDelete={deletePosition} ask={ask}
          onAddPurchase={p => { setOpenPosId(null); setAdding({ initial: p }); }} />
      )}
      {adding && <AddPurchaseModal positions={positions} initial={adding.initial} onAdd={onAddPurchase} onClose={() => setAdding(null)} />}
      {applyChanges && <ApplyModal changes={applyChanges} positions={positions} priceData={priceData} onApply={applyToPortfolio} onClose={() => setApplyChanges(null)} />}
      <Toasts items={toasts} />
    </div>
  );
}

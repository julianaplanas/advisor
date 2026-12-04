import { useState } from "react";
import { Modal, Icon, Info } from "./ui.jsx";
import { eur, pct, price, fmtDate, units as fmtUnits } from "../lib/format.js";
import { currentValue, investedOf, isLive, lotsOf, tickerOf } from "../lib/finance.js";
import { ASSET_LOOKUP, PLATFORM_COLORS, REGIONS, REGION_LABELS, TYPES, TYPE_LABELS } from "../lib/constants.js";
import { api } from "../api.js";

const PLATFORMS = [...Object.keys(PLATFORM_COLORS)];
const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };

// ─── One holding: details + every purchase, editable ─────────────────────────
export function PositionModal({ pos, priceData, onSave, onDelete, onClose, ask, onAddPurchase }) {
  const live = isLive(pos, priceData);
  const lp = priceData[pos.id];
  const value = currentValue(pos, priceData);
  const invested = investedOf(pos);
  const gain = value - invested;
  const noTicker = !tickerOf(pos);

  const [edit, setEdit] = useState(false);
  const [f, setF] = useState(() => ({
    name: pos.name, platform: pos.platform, type: pos.type, region: pos.region,
    ticker: pos.ticker || "", annualFee: String(pos.annualFee ?? 0), value: String(Math.round((pos.value ?? 0) * 100) / 100),
  }));
  const [lots, setLots] = useState(() => lotsOf(pos).map(l => ({ date: l.date || "", invested: l.invested != null ? String(l.invested) : "", units: l.units > 0 ? String(l.units) : "" })));
  const [confirmDel, setConfirmDel] = useState(false);

  const setLot = (i, k, v) => setLots(ls => ls.map((l, j) => (j === i ? { ...l, [k]: v } : l)));

  function save() {
    const clean = lots
      .map(l => ({ date: l.date || null, invested: num(l.invested) || 0, units: num(l.units) > 0 ? num(l.units) : null }))
      .filter(l => l.invested > 0 || l.units);
    const totalInvested = clean.reduce((s, l) => s + l.invested, 0);
    const known = clean.filter(l => l.units);
    const totalUnits = known.length ? known.reduce((s, l) => s + l.units, 0) : null;
    const manual = num(f.value);
    const ticker = f.ticker.trim() || null;
    const next = {
      ...pos,
      name: f.name.trim() || pos.name, platform: f.platform, type: f.type, region: f.region,
      ticker, annualFee: num(f.annualFee) || 0,
      lots: clean, invested: totalInvested, units: totalUnits,
    };
    // If it can't be priced live, the value is whatever you typed (or what you paid).
    next.value = (!ticker || !totalUnits) && manual != null && manual >= 0 ? manual : (pos.value ?? totalInvested);
    onSave(next);
    setEdit(false);
  }

  const sortedLots = lotsOf(pos).map((l, i) => ({ ...l, i })).sort((a, b) => (a.date || "0") < (b.date || "0") ? 1 : -1);

  return (
    <Modal wide title={pos.name} subtitle={<span className="row"><span className="dot" style={{ background: PLATFORM_COLORS[pos.platform] || "#64748b" }} />{pos.platform} · {TYPE_LABELS[pos.type] || pos.type} · {REGION_LABELS[pos.region] || pos.region}{pos.ticker ? ` · ${pos.ticker}` : ""}</span>} onClose={onClose}
      footer={edit ? (
        <>
          <button className="btn danger" onClick={() => (confirmDel ? onDelete(pos.id) : setConfirmDel(true))}><Icon name="trash" size={15} />{confirmDel ? "Click again to delete" : "Delete holding"}</button>
          <div className="row"><button className="btn" onClick={() => setEdit(false)}>Cancel</button><button className="btn primary" onClick={save}>Save changes</button></div>
        </>
      ) : (
        <>
          <button className="btn ask" onClick={() => { onClose(); ask(`Tell me about my ${pos.name} position: how it's done since I bought it, whether my purchase timing was good, and whether I should hold, add or trim given my strategy.`); }}><Icon name="spark" size={15} />Ask about {pos.name}</button>
          <div className="row">
            <button className="btn" onClick={() => onAddPurchase(pos)}><Icon name="plus" size={15} />Add purchase</button>
            <button className="btn primary" onClick={() => setEdit(true)}>Edit</button>
          </div>
        </>
      )}>

      {!edit && (
        <>
          <div className="grid grid-3" style={{ marginBottom: 16 }}>
            <div><div className="stat-label">Worth today</div><div className="stat-value" style={{ fontSize: 22 }}>{eur(value)}</div>
              <div className="stat-sub">{live ? <>live · {price(lp.priceEur)} each</> : noTicker ? "value you entered" : "not tracked live"}</div></div>
            <div><div className="stat-label">You paid</div><div className="stat-value" style={{ fontSize: 22 }}>{eur(invested)}</div>
              <div className="stat-sub">{fmtUnits(pos.units) ? `${fmtUnits(pos.units)} ${pos.type === "crypto" ? "coins" : "shares"}${pos.units > 0 && invested ? ` · avg ${price(invested / pos.units)}` : ""}` : `${lotsOf(pos).length} purchase${lotsOf(pos).length > 1 ? "s" : ""}`}</div></div>
            <div><div className="stat-label">Gain</div><div className={`stat-value ${gain >= 0 ? "up" : "down"}`} style={{ fontSize: 22 }}>{eur(gain, { sign: true })}</div>
              <div className={`stat-sub ${gain >= 0 ? "up" : "down"}`}>{pct(invested > 0 ? gain / invested : null, { sign: true })}{pos.annualFee > 0 ? <span className="muted"> · fee {pos.annualFee}%/yr ≈ {eur(value * pos.annualFee / 100)}</span> : null}</div></div>
          </div>

          {!live && !noTicker && pos.type !== "cash" && (
            <div className="note" style={{ marginBottom: 14 }}>Tip: add how many {pos.type === "crypto" ? "coins" : "shares"} each purchase bought (Edit) and the value will follow the market automatically.</div>
          )}

          <div className="card-title" style={{ marginBottom: 6 }}>Purchases</div>
          <div className="table-wrap" style={{ margin: "0 -22px" }}>
            <table className="t">
              <thead><tr><th>Date</th><th className="r">Paid</th><th className="r hide-sm">{pos.type === "crypto" ? "Coins" : "Shares"}</th><th className="r hide-sm">Price each</th><th className="r">Worth now</th></tr></thead>
              <tbody>
                {sortedLots.map(l => {
                  const u = l.units > 0 ? l.units : null;
                  const now = live && u ? u * lp.priceEur : live ? l.invested : invested > 0 ? value * (l.invested / invested) : 0;
                  const g = now - (l.invested || 0);
                  return (
                    <tr key={l.i}>
                      <td>{l.date ? fmtDate(l.date) : <span className="chip warn">no date</span>}</td>
                      <td className="r">{eur(l.invested)}</td>
                      <td className="r hide-sm muted">{u ? fmtUnits(u) : "—"}</td>
                      <td className="r hide-sm muted">{u ? price(l.invested / u) : "—"}</td>
                      <td className="r">{eur(now)}{Math.abs(g) >= 1 && <div className={g >= 0 ? "up" : "down"} style={{ fontSize: 12 }}>{eur(g, { sign: true })}</div>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {edit && (
        <>
          <div className="form-grid">
            <div><div className="field-label">Name</div><input className="input" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></div>
            <div><div className="field-label">Platform</div>
              <select className="select" value={f.platform} onChange={e => setF({ ...f, platform: e.target.value })}>{[...new Set([...PLATFORMS, f.platform])].map(p => <option key={p}>{p}</option>)}</select></div>
            <div><div className="field-label">Type</div>
              <select className="select" value={f.type} onChange={e => setF({ ...f, type: e.target.value })}>{TYPES.map(t => <option key={t} value={t}>{TYPE_LABELS[t]}</option>)}</select></div>
            <div><div className="field-label">Region</div>
              <select className="select" value={f.region} onChange={e => setF({ ...f, region: e.target.value })}>{REGIONS.map(r => <option key={r} value={r}>{REGION_LABELS[r]}</option>)}</select></div>
            <div><div className="field-label">Ticker <Info>The market symbol used to fetch prices, e.g. NVDA, SXR8.DE, BTC. Leave empty for funds and cash.</Info></div>
              <input className="input" value={f.ticker} onChange={e => setF({ ...f, ticker: e.target.value })} placeholder="e.g. SXR8.DE" /></div>
            <div><div className="field-label">Yearly fee (TER %)</div><input className="input" type="number" step="0.01" value={f.annualFee} onChange={e => setF({ ...f, annualFee: e.target.value })} /></div>
            {(!f.ticker.trim() || !lots.some(l => num(l.units) > 0)) && (
              <div className="span-2"><div className="field-label">Current value (€) <Info>Can't be fetched automatically without a ticker and share count — copy it from your bank/broker (BBVA: “Valor total”).</Info></div>
                <input className="input" type="number" value={f.value} onChange={e => setF({ ...f, value: e.target.value })} /></div>
            )}
          </div>

          <div className="divider" />
          <div className="spread" style={{ marginBottom: 4 }}>
            <div className="card-title">Purchases</div>
            {lots.length > 1 && <button className="btn ghost small" onClick={() => {
              const inv = lots.reduce((s, l) => s + (num(l.invested) || 0), 0);
              const u = lots.reduce((s, l) => s + (num(l.units) || 0), 0);
              const d = lots.map(l => l.date).filter(Boolean).sort()[0] || "";
              setLots([{ date: d, invested: String(inv), units: u ? String(u) : "" }]);
            }}>Merge into one</button>}
          </div>
          <div className="field-help" style={{ marginBottom: 6 }}>One line per time you bought. Dates power the timeline and yearly results.</div>
          {lots.map((l, i) => (
            <div className="lot" key={i}>
              <div><div className="field-label">Date</div><input className="input" type="date" value={l.date} onChange={e => setLot(i, "date", e.target.value)} /></div>
              <div><div className="field-label">Paid (€)</div><input className="input" type="number" step="any" value={l.invested} onChange={e => setLot(i, "invested", e.target.value)} /></div>
              <div><div className="field-label">{pos.type === "crypto" ? "Coins" : "Shares"}</div><input className="input" type="number" step="any" value={l.units} onChange={e => setLot(i, "units", e.target.value)} placeholder="optional" /></div>
              <button className="x" onClick={() => setLots(ls => ls.filter((_, j) => j !== i))} aria-label="Remove purchase" style={{ marginBottom: 6 }}>×</button>
            </div>
          ))}
          <button className="btn small" style={{ marginTop: 8 }} onClick={() => setLots(ls => [...ls, { date: "", invested: "", units: "" }])}><Icon name="plus" size={14} />Add a line</button>
        </>
      )}
    </Modal>
  );
}

// ─── Record a purchase (new holding or top-up) ───────────────────────────────
export function AddPurchaseModal({ positions, initial, onAdd, onClose }) {
  const [f, setF] = useState(() => initial
    ? { name: initial.name, platform: initial.platform, type: initial.type, region: initial.region, ticker: initial.ticker || "", annualFee: String(initial.annualFee || 0), invested: "", units: "", date: new Date().toISOString().slice(0, 10) }
    : { name: "", platform: "eToro", type: "stock", region: "US", ticker: "", annualFee: "0", invested: "", units: "", date: new Date().toISOString().slice(0, 10) });
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const match = ASSET_LOOKUP[f.name.trim().toUpperCase()];
  const existing = f.name.trim() ? positions.find(p =>
    (f.ticker && p.ticker && p.ticker.toUpperCase() === f.ticker.toUpperCase()) || p.name.toLowerCase() === f.name.trim().toLowerCase()) : null;

  function onName(v) {
    const m = ASSET_LOOKUP[v.trim().toUpperCase()];
    const ex = positions.find(p => p.name.toLowerCase() === v.trim().toLowerCase());
    if (ex) setF(s => ({ ...s, name: ex.name, platform: ex.platform, type: ex.type, region: ex.region, ticker: ex.ticker || "", annualFee: String(ex.annualFee || 0) }));
    else if (m) setF(s => ({ ...s, name: m.name, ticker: m.ticker || "", type: m.type, region: m.region, platform: m.platform, annualFee: String(m.annualFee) }));
    else setF(s => ({ ...s, name: v }));
  }

  async function submit(e) {
    e.preventDefault();
    const amount = num(f.invested);
    if (!f.name.trim() || !amount) { setErr("Add a name and how much you paid."); return; }
    setErr("");
    let u = num(f.units) > 0 ? num(f.units) : null;
    const ticker = f.ticker.trim() || null;
    if (!u && ticker && f.date) {
      setBusy(true);
      try { const { priceEur } = await api.priceAtDate(ticker, f.date); u = amount / priceEur; }
      catch { setBusy(false); setErr(`Couldn't find the ${ticker} price on ${fmtDate(f.date)}. Enter the number of ${f.type === "crypto" ? "coins" : "shares"} yourself, or leave the date empty.`); return; }
      setBusy(false);
    }
    onAdd({ ...f, name: f.name.trim(), ticker, annualFee: num(f.annualFee) || 0, invested: amount, units: u, date: f.date || null });
  }

  return (
    <Modal title={existing ? `Add a purchase of ${existing.name}` : "Add a purchase"} subtitle={existing ? `Adds to your existing ${existing.name} holding (${lotsOf(existing).length} purchase${lotsOf(existing).length > 1 ? "s" : ""} so far).` : "Type a ticker like NVDA, SXR8 or BTC and the details fill in."} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="form-grid">
          <div className="span-2">
            <div className="field-label">What did you buy?</div>
            <input className="input" autoFocus list="asset-list" value={f.name} onChange={e => onName(e.target.value)} placeholder="NVDA, BTC, SXR8, Amundi World…" />
            <datalist id="asset-list">
              {positions.map(p => <option key={p.id} value={p.name} />)}
              {Object.keys(ASSET_LOOKUP).filter(k => !positions.some(p => p.name.toUpperCase() === k)).map(k => <option key={k} value={k} />)}
            </datalist>
            {!existing && match && <div className="field-help up">✓ Recognised: {TYPE_LABELS[match.type]} · {REGION_LABELS[match.region]}</div>}
          </div>
          <div><div className="field-label">How much you paid (€)</div><input className="input" type="number" step="any" value={f.invested} onChange={e => setF({ ...f, invested: e.target.value })} placeholder="500" /></div>
          <div><div className="field-label">When</div><input className="input" type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></div>
          <div className="span-2"><div className="field-label">{f.type === "crypto" ? "Coins" : "Shares"} you got <span className="faint">(optional)</span></div>
            <input className="input" type="number" step="any" value={f.units} onChange={e => setF({ ...f, units: e.target.value })} placeholder={f.ticker ? "Leave empty and we'll work it out from the price on that date" : "e.g. 3.2"} />
          </div>
          {!existing && (
            <div><div className="field-label">Platform</div>
              <select className="select" value={f.platform} onChange={e => setF({ ...f, platform: e.target.value })}>{PLATFORMS.map(p => <option key={p}>{p}</option>)}</select></div>
          )}
        </div>
        {!existing && (
          <button type="button" className="btn ghost small" style={{ padding: "10px 0" }} onClick={() => setMore(v => !v)}>{more ? "▾ Fewer details" : "▸ Type, region, ticker, fee"}</button>
        )}
        {!existing && more && (
          <div className="form-grid">
            <div><div className="field-label">Type</div><select className="select" value={f.type} onChange={e => setF({ ...f, type: e.target.value })}>{TYPES.map(t => <option key={t} value={t}>{TYPE_LABELS[t]}</option>)}</select></div>
            <div><div className="field-label">Region</div><select className="select" value={f.region} onChange={e => setF({ ...f, region: e.target.value })}>{REGIONS.map(r => <option key={r} value={r}>{REGION_LABELS[r]}</option>)}</select></div>
            <div><div className="field-label">Ticker</div><input className="input" value={f.ticker} onChange={e => setF({ ...f, ticker: e.target.value })} placeholder="e.g. AAPL, SXR8.DE" /></div>
            <div><div className="field-label">Yearly fee (TER %)</div><input className="input" type="number" step="0.01" value={f.annualFee} onChange={e => setF({ ...f, annualFee: e.target.value })} /></div>
          </div>
        )}
        {err && <div className="note warn" style={{ marginTop: 12 }}>{err}</div>}
        <div className="row" style={{ justifyContent: "flex-end", marginTop: 16 }}>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{busy ? "Looking up the price…" : "Save purchase"}</button>
        </div>
      </form>
    </Modal>
  );
}

// ─── Review changes the advisor suggested ────────────────────────────────────
export function ApplyModal({ changes, positions, priceData, onApply, onClose }) {
  const [rows, setRows] = useState(changes.map(c => ({ ...c, on: true })));
  const upd = (i, k, v) => setRows(rs => rs.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const n = rows.filter(r => r.on).length;
  return (
    <Modal title="Apply the advisor's suggestion" subtitle="Check what to record. Each one is added as a purchase dated today." onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!n} onClick={() => onApply(rows.filter(r => r.on))}>Record {n} purchase{n !== 1 ? "s" : ""}</button></>}>
      {rows.map((r, i) => {
        const ex = positions.find(p => p.id === r.positionId);
        const cur = ex ? currentValue(ex, priceData) : 0;
        return (
          <div key={i} className="card" style={{ padding: 14, marginBottom: 10, opacity: r.on ? 1 : 0.5 }}>
            <div className="row" style={{ alignItems: "flex-start", gap: 12 }}>
              <input type="checkbox" checked={r.on} onChange={e => upd(i, "on", e.target.checked)} style={{ marginTop: 4, width: 16, height: 16, accentColor: "var(--accent)" }} />
              <div style={{ flex: 1 }}>
                <div className="spread"><b>{r.name}</b><span className={`chip ${ex ? "accent" : "warn"}`}>{ex ? "top up" : "new holding"}</span></div>
                <div className="row" style={{ marginTop: 8, flexWrap: "wrap" }}>
                  <span className="muted">€</span>
                  <input className="input" type="number" style={{ width: 110 }} value={r.addAmount} onChange={e => upd(i, "addAmount", e.target.value)} />
                  {ex && <span className="muted" style={{ fontSize: 13 }}>{eur(cur)} → <b className="up">{eur(cur + (num(r.addAmount) || 0))}</b></span>}
                  {!ex && <span className="muted" style={{ fontSize: 13 }}>{r.platform} · {TYPE_LABELS[r.type] || r.type}</span>}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </Modal>
  );
}

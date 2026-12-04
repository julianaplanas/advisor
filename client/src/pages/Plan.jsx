import { useState } from "react";
import { AllocationBars, Icon, Info } from "../components/ui.jsx";
import { eur, pct } from "../lib/format.js";
import { currentValue, groupValue } from "../lib/finance.js";
import { PLATFORM_COLORS, PLATFORM_FEE_INFO, TYPE_COLORS, TYPE_LABELS, TYPES } from "../lib/constants.js";

export default function Plan({ positions, priceData, totals, profile, setProfile, ask }) {
  const [amount, setAmount] = useState(500);
  const [rows, setRows] = useState([]); // { id, posId|null, name, type, value }
  const [pick, setPick] = useState("");
  const [editing, setEditing] = useState(!profile.strategy);

  const allocated = rows.reduce((s, r) => s + r.value, 0);
  const left = amount - allocated;

  const options = [...positions].sort((a, b) => currentValue(b, priceData) - currentValue(a, priceData));

  function addRow(id) {
    if (!id) return;
    if (id === "__new") {
      setRows(rs => [...rs, { id: Date.now(), posId: null, name: "Something new", type: "etf", value: 0 }]);
    } else {
      const p = positions.find(x => x.id === id);
      if (!p || rows.some(r => r.posId === id)) return;
      setRows(rs => [...rs, { id: Date.now(), posId: id, name: p.name, type: p.type, value: 0 }]);
    }
    setPick("");
  }
  const upd = (id, f) => setRows(rs => rs.map(r => (r.id === id ? { ...r, ...f } : r)));

  const now = groupValue(positions, priceData, "type");
  const after = { ...now };
  rows.forEach(r => { after[r.type] = (after[r.type] || 0) + r.value; });

  function askPlan() {
    const list = rows.filter(r => r.value > 0).map(r => `${r.name}${r.posId ? "" : ` (new, ${r.type})`}: €${r.value}`).join(", ") || "nothing allocated yet";
    ask(`I have €${amount} of new money to invest. My draft split: ${list}${left > 0 ? `, €${left} unallocated` : ""}.\n\nGive me:\n1. A clear verdict — good use of the money given my strategy?\n2. Reasoning based on my actual holdings\n3. Your concrete alternative split if different`);
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">Plan</div>
          <div className="page-sub">Decide where new money goes, see how it shifts your mix, and keep the strategy the advisor follows.</div>
        </div>
      </div>

      <div className="grid grid-2" style={{ alignItems: "start" }}>
        <div className="stack">
          <div className="card">
            <div className="card-head">
              <div className="card-title">New money to invest</div>
              <div className="row">
                <span className="muted">€</span>
                <input className="input num" type="number" min="0" step="50" style={{ width: 110 }} value={amount} onChange={e => setAmount(Math.max(0, +e.target.value || 0))} />
              </div>
            </div>
            <input className="range" type="range" min={50} max={10000} step={50} value={Math.min(amount, 10000)} onChange={e => setAmount(+e.target.value)} />

            <div className="divider" />
            <div className="card-title" style={{ marginBottom: 10 }}>Where should it go?</div>
            {rows.length === 0 && <div className="muted" style={{ fontSize: 13, marginBottom: 10 }}>Pick holdings to top up, or add something new. Or skip this and just ask the advisor.</div>}
            {rows.map(r => (
              <div key={r.id} style={{ marginBottom: 14 }}>
                <div className="spread" style={{ marginBottom: 4 }}>
                  {r.posId ? <b>{r.name}</b> : (
                    <div className="row">
                      <input className="input" style={{ width: 150, padding: "5px 8px" }} value={r.name} onChange={e => upd(r.id, { name: e.target.value })} />
                      <select className="select" style={{ width: "auto", padding: "5px 8px" }} value={r.type} onChange={e => upd(r.id, { type: e.target.value })}>
                        {TYPES.map(t => <option key={t} value={t}>{TYPE_LABELS[t]}</option>)}
                      </select>
                    </div>
                  )}
                  <div className="row">
                    <b className="num">{eur(r.value)}</b>
                    <button className="x" style={{ fontSize: 18 }} onClick={() => setRows(rs => rs.filter(x => x.id !== r.id))} aria-label="Remove">×</button>
                  </div>
                </div>
                <input className="range" type="range" min={0} max={amount} step={25} value={r.value} onChange={e => upd(r.id, { value: +e.target.value })} />
              </div>
            ))}
            <select className="select" value={pick} onChange={e => addRow(e.target.value)}>
              <option value="">+ Add a holding to top up…</option>
              {options.map(p => <option key={p.id} value={p.id} disabled={rows.some(r => r.posId === p.id)}>{p.name} · {p.platform}</option>)}
              <option value="__new">Something new…</option>
            </select>

            <div className={`note ${left < 0 ? "warn" : ""}`} style={{ marginTop: 14, display: "flex", justifyContent: "space-between" }}>
              <span>{left < 0 ? "Over by" : left === 0 ? "Fully allocated" : "Not allocated yet"}</span>
              <b className="num">{left === 0 ? "✓" : eur(Math.abs(left))}</b>
            </div>
            <button className="btn primary" style={{ width: "100%", marginTop: 12 }} onClick={askPlan}><Icon name="spark" size={15} />Ask the advisor about this plan</button>
          </div>

          <div className="card">
            <div className="card-head">
              <div className="card-title">Your mix, before → after
                <Info>Bars show your portfolio split by type after this money goes in. ▲/▼ show how many percentage points each part moves.</Info>
              </div>
              <span className="muted num">{eur(totals.value)} → {eur(totals.value + Math.max(0, allocated))}</span>
            </div>
            <AllocationBars data={after} compare={now} colors={TYPE_COLORS} labels={TYPE_LABELS} />
          </div>
        </div>

        <div className="stack">
          <div className="card">
            <div className="card-head">
              <div>
                <div className="card-title">Long-term strategy</div>
                <div className="card-sub">The advisor follows this in every answer. You can also build it together in the chat, then tap “Save as strategy”.</div>
              </div>
              <button className="btn small" onClick={() => setEditing(v => !v)}>{editing ? "Done" : "Edit"}</button>
            </div>
            {editing ? (
              <textarea className="textarea" style={{ minHeight: 160 }} value={profile.strategy || ""} onChange={e => setProfile(p => ({ ...p, strategy: e.target.value }))}
                placeholder="e.g. 60% ETFs (S&P 500 + World), 20% individual stocks, 15% crypto (BTC/ETH), 5% cash. Invest €500/month into ETFs. Rebalance once a year. 10+ year horizon." />
            ) : profile.strategy ? (
              <div style={{ whiteSpace: "pre-wrap", fontSize: 13.5 }}>{profile.strategy}</div>
            ) : null}
            {!profile.strategy && (
              <button className="btn ask" style={{ marginTop: 10 }} onClick={() => ask("Help me define a long-term investment strategy. Look at my current portfolio, then ask me about my risk tolerance, time horizon, how much I can invest monthly, and my goals — one question at a time. Then propose a specific plan with target allocation percentages.")}>
                <Icon name="spark" size={15} />Build it with the advisor
              </button>
            )}
            {profile.strategy && !editing && (
              <button className="btn ask small" style={{ marginTop: 10 }} onClick={() => ask("Compare my current portfolio against my saved strategy. Where have I drifted, and what should my next purchases be to get back on track?")}>Am I following it?</button>
            )}
          </div>

          <div className="card">
            <div className="card-head"><div className="card-title">About you</div></div>
            <div className="form-grid">
              {[["residence", "Where you live"], ["taxCountry", "Where you pay tax"], ["employment", "Work situation"]].map(([k, l]) => (
                <div key={k}><div className="field-label">{l}</div><input className="input" value={profile[k] || ""} onChange={e => setProfile(p => ({ ...p, [k]: e.target.value }))} /></div>
              ))}
              <div className="span-2"><div className="field-label">Anything else the advisor should know</div>
                <input className="input" value={profile.extra || ""} onChange={e => setProfile(p => ({ ...p, extra: e.target.value }))} placeholder="e.g. planning to buy a flat in 3 years" />
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-head"><div className="card-title">What each platform charges</div></div>
            {Object.entries(PLATFORM_FEE_INFO).map(([plat, info]) => (
              <div key={plat} style={{ padding: "8px 0", borderTop: "1px solid var(--border)" }}>
                <div className="spread"><span className="row"><span className="dot" style={{ background: PLATFORM_COLORS[plat] }} /><b>{plat}</b></span><span className="chip accent">{info.rate}</span></div>
                <div className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>{info.note}</div>
              </div>
            ))}
            <div className="faint" style={{ fontSize: 12, marginTop: 6 }}>ETF/fund yearly fees (TER) are shown on each holding.</div>
          </div>
        </div>
      </div>
    </div>
  );
}

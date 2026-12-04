import { useMemo, useState } from "react";
import { Icon, Info } from "../components/ui.jsx";
import { eur, pct, price, units as fmtUnits } from "../lib/format.js";
import { currentValue, investedOf, isLive, lotsOf, tickerOf } from "../lib/finance.js";
import { PLATFORM_COLORS, TYPE_COLORS, TYPE_LABELS } from "../lib/constants.js";


export default function Holdings({ positions, priceData, totals, ask, openPosition, onAdd, onRefresh, onSyncEtoro, onSyncBinance, busy }) {
  const [sort, setSort] = useState(["value", -1]);
  const [platform, setPlatform] = useState("all");
  const [type, setType] = useState("all");
  const [q, setQ] = useState("");

  const platforms = [...new Set(positions.map(p => p.platform))];
  const types = [...new Set(positions.map(p => p.type))];

  const rows = useMemo(() => {
    const list = positions
      .filter(p => platform === "all" || p.platform === platform)
      .filter(p => type === "all" || p.type === type)
      .filter(p => !q || p.name.toLowerCase().includes(q.toLowerCase()) || (p.ticker || "").toLowerCase().includes(q.toLowerCase()))
      .map(p => {
        const value = currentValue(p, priceData), invested = investedOf(p);
        return { p, value, invested, gain: value - invested, gainPct: invested > 0 ? (value - invested) / invested : null, weight: totals.value > 0 ? value / totals.value : 0, name: p.name.toLowerCase() };
      });
    const [k, dir] = sort;
    list.sort((a, b) => (a[k] > b[k] ? 1 : a[k] < b[k] ? -1 : 0) * dir);
    return list;
  }, [positions, priceData, platform, type, q, sort, totals.value]);

  const sum = rows.reduce((a, r) => ({ value: a.value + r.value, invested: a.invested + r.invested }), { value: 0, invested: 0 });
  const filtered = platform !== "all" || type !== "all" || q;

  function th(k, label, cls = "") {
    const on = sort[0] === k;
    return (
      <th className={`sortable ${cls}`} onClick={() => setSort(on ? [k, -sort[1]] : [k, k === "name" ? 1 : -1])}>
        {label}{on ? (sort[1] > 0 ? " ↑" : " ↓") : ""}
      </th>
    );
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">Holdings</div>
          <div className="page-sub">Everything you own right now. Click any row to see every purchase, fix numbers, or ask about it.</div>
        </div>
        <div className="actions">
          <button className="btn" onClick={onRefresh} disabled={busy.prices}><Icon name="refresh" size={15} />{busy.prices ? "Updating…" : "Update prices"}</button>
          <button className="btn" onClick={onSyncEtoro} disabled={busy.etoro} title="Replace your eToro holdings with what eToro reports">
            <span className="dot" style={{ background: PLATFORM_COLORS.eToro }} />{busy.etoro ? "Syncing…" : "Sync eToro"}
          </button>
          <button className="btn" onClick={onSyncBinance} disabled={busy.binance} title="Replace your Binance holdings with what Binance reports">
            <span className="dot" style={{ background: PLATFORM_COLORS.Binance }} />{busy.binance ? "Syncing…" : "Sync Binance"}
          </button>
          <button className="btn primary" onClick={() => onAdd()}><Icon name="plus" size={15} />Add purchase</button>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
            <input className="input" style={{ width: 180 }} placeholder="Search…" value={q} onChange={e => setQ(e.target.value)} />
            <select className="select" style={{ width: "auto" }} value={platform} onChange={e => setPlatform(e.target.value)}>
              <option value="all">All platforms</option>
              {platforms.map(p => <option key={p}>{p}</option>)}
            </select>
            <select className="select" style={{ width: "auto" }} value={type} onChange={e => setType(e.target.value)}>
              <option value="all">All types</option>
              {types.map(t => <option key={t} value={t}>{TYPE_LABELS[t] || t}</option>)}
            </select>
          </div>
          <div className="muted" style={{ fontSize: 13 }}>{rows.length} of {positions.length}</div>
        </div>

        <div className="table-wrap">
          <table className="t">
            <thead>
              <tr>
                {th("name", "Holding")}
                {th("value", "Worth", "r")}
                {th("invested", "Paid", "r hide-sm")}
                {th("gain", "Gain", "r")}
                <th className="sortable r hide-sm" onClick={() => setSort(sort[0] === "weight" ? ["weight", -sort[1]] : ["weight", -1])}>
                  <span className="row" style={{ justifyContent: "flex-end", gap: 4 }}>Share<Info>How much of your whole portfolio this holding is.</Info>{sort[0] === "weight" ? (sort[1] > 0 ? " ↑" : " ↓") : ""}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ p, value, invested, gain, gainPct, weight }) => {
                const lp = priceData[p.id];
                const live = isLive(p, priceData);
                const n = lotsOf(p).length;
                const u = fmtUnits(p.units);
                return (
                  <tr key={p.id} className="click" onClick={() => openPosition(p.id)}>
                    <td>
                      <div className="asset-name">{p.name}</div>
                      <div className="asset-meta">
                        <span className="dot" style={{ background: PLATFORM_COLORS[p.platform] || "#64748b" }} />{p.platform}
                        <span style={{ color: TYPE_COLORS[p.type] }}>· {TYPE_LABELS[p.type] || p.type}</span>
                        {u && <span>· {u} {p.type === "crypto" ? "coins" : "shares"}</span>}
                        {n > 1 && <span>· {n} purchases</span>}
                        {p.annualFee > 0 && <span className="chip warn" title="Annual fund fee (TER)">{p.annualFee}%/yr fee</span>}
                        {live && lp && <span className={`chip ${lp.change24h >= 0 ? "up" : "down"}`} title="Live price · change today">{price(lp.priceEur)} {lp.change24h >= 0 ? "+" : ""}{lp.change24h.toFixed(1)}%</span>}
                        {!live && tickerOf(p) && !(p.units > 0) && p.type !== "cash" && <span className="chip" title="Add the number of shares/coins to track this live">not live</span>}
                      </div>
                    </td>
                    <td className="r"><b>{eur(value)}</b></td>
                    <td className="r muted hide-sm">{eur(invested)}</td>
                    <td className={`r ${gain >= 0 ? "up" : "down"}`}>
                      {Math.abs(gain) >= 1 ? <>{eur(gain, { sign: true })}<div style={{ fontSize: 12 }}>{pct(gainPct, { sign: true })}</div></> : <span className="faint">—</span>}
                    </td>
                    <td className="r hide-sm">
                      {pct(weight, { digits: weight < 0.1 ? 1 : 0 })}
                      <div className="weight-bar"><div style={{ width: `${Math.min(100, weight * 100 * 2.5)}%` }} /></div>
                    </td>
                  </tr>
                );
              })}
              {!rows.length && <tr><td colSpan={5}><div className="empty">Nothing matches.</div></td></tr>}
            </tbody>
            <tfoot>
              <tr>
                <td>{filtered ? "Filtered total" : "Total"}</td>
                <td className="r">{eur(sum.value)}</td>
                <td className="r hide-sm">{eur(sum.invested)}</td>
                <td className={`r ${sum.value - sum.invested >= 0 ? "up" : "down"}`}>{eur(sum.value - sum.invested, { sign: true })}<div style={{ fontSize: 12 }}>{pct(sum.invested > 0 ? (sum.value - sum.invested) / sum.invested : null, { sign: true })}</div></td>
                <td className="r hide-sm">{pct(totals.value > 0 ? sum.value / totals.value : 0, { digits: 0 })}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      <div className="row" style={{ marginTop: 12, flexWrap: "wrap" }}>
        <button className="btn ask small" onClick={() => ask("Rank my holdings: which ones are pulling their weight, which ones would you reconsider, and why?")}>Which holdings are pulling their weight?</button>
        <button className="btn ask small" onClick={() => ask("Which of my holdings overlap with each other (e.g. ETFs that already contain my single stocks)?")}>Do any of these overlap?</button>
      </div>
    </div>
  );
}

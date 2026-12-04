import { useEffect, useMemo, useState } from "react";
import { Stat, Icon, Info } from "../components/ui.jsx";
import { MonthBars } from "../components/Charts.jsx";
import { eur, pct, price, fmtMonth, units as fmtUnits } from "../lib/format.js";
import { monthOf, monthlyContributions } from "../lib/finance.js";
import { PLATFORM_COLORS } from "../lib/constants.js";

const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

export default function Activity({ purchases, ask, openPosition, onAdd, setView }) {
  const [year, setYear] = useState("all");
  const [month, setMonth] = useState(null);
  const [platform, setPlatform] = useState("all");
  const [q, setQ] = useState("");

  const dated = purchases.filter(p => p.date);
  const undated = purchases.filter(p => !p.date);
  const years = [...new Set(dated.map(p => p.date.slice(0, 4)))].sort().reverse();
  const platforms = [...new Set(purchases.map(p => p.platform))];

  const filtered = useMemo(() => dated
    .filter(p => year === "all" || p.date.startsWith(year))
    .filter(p => !month || monthOf(p.date) === month)
    .filter(p => platform === "all" || p.platform === platform)
    .filter(p => !q || p.name.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)),
  [dated, year, month, platform, q]);

  const chartSource = dated.filter(p => (year === "all" || p.date.startsWith(year)) && (platform === "all" || p.platform === platform));
  const contrib = monthlyContributions(chartSource);

  const groups = [];
  filtered.forEach(p => {
    const m = monthOf(p.date);
    if (!groups.length || groups[groups.length - 1].month !== m) groups.push({ month: m, items: [] });
    groups[groups.length - 1].items.push(p);
  });

  const total = filtered.reduce((s, p) => s + p.invested, 0);
  const nowTotal = filtered.reduce((s, p) => s + p.nowValue, 0);
  const activeMonths = Object.keys(monthlyContributions(filtered)).length;
  const biggest = filtered.reduce((b, p) => (!b || p.invested > b.invested ? p : b), null);
  const scope = month ? fmtMonth(month, true) : year === "all" ? "all time" : year;

  // tell the advisor what's on screen
  const viewText = `Activity page, showing ${filtered.length} purchases for ${scope}${platform !== "all" ? ` on ${platform}` : ""}: €${Math.round(total)} put in, worth €${Math.round(nowTotal)} now.`;
  useEffect(() => { setView?.(viewText); }, [viewText]); // eslint-disable-line

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">Activity</div>
          <div className="page-sub">Every purchase you've made: what, when, at what price — and what each one is worth today.</div>
        </div>
        <div className="actions">
          <button className="btn ask" onClick={() => ask(`Look at my purchases for ${scope}. Was my timing good? What patterns do you see in what and when I buy?`)}><Icon name="spark" size={15} /> Review my buying</button>
          <button className="btn primary" onClick={() => onAdd()}><Icon name="plus" size={15} />Add purchase</button>
        </div>
      </div>

      <div className="grid grid-4">
        <Stat label={`Put in · ${scope}`} value={eur(total)} sub={`${filtered.length} purchases`} />
        <Stat label="Those are worth now" value={eur(nowTotal)}
          sub={<span className={nowTotal - total >= 0 ? "up" : "down"}>{eur(nowTotal - total, { sign: true })} · {pct(total > 0 ? (nowTotal - total) / total : null, { sign: true })}</span>}
          info="What the purchases in this view would be worth if you sold them today." />
        <Stat label="Average per active month" value={eur(activeMonths ? total / activeMonths : 0)} sub={`${activeMonths} month${activeMonths === 1 ? "" : "s"} with buys`}
          info="Total put in divided by the number of months in which you bought something." />
        <Stat label="Biggest purchase" value={biggest ? eur(biggest.invested) : "—"} sub={biggest ? `${biggest.name} · ${MON[Number(biggest.date.slice(5, 7)) - 1]} ${biggest.date.slice(0, 4)}` : ""} />
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-head">
          <div>
            <div className="card-title">Money put in per month<Info>Each bar is how much you invested that month. Click a bar to see just those purchases.</Info></div>
            {month && <div className="card-sub">Showing {fmtMonth(month, true)} · <button className="btn ghost small" style={{ padding: 0, color: "var(--accent)" }} onClick={() => setMonth(null)}>show all</button></div>}
          </div>
          <div className="year-chip-row">
            <button className={`btn small ${year === "all" ? "primary" : ""}`} onClick={() => { setYear("all"); setMonth(null); }}>All</button>
            {years.map(y => <button key={y} className={`btn small ${year === y ? "primary" : ""}`} onClick={() => { setYear(y); setMonth(null); }}>{y}</button>)}
          </div>
        </div>
        {Object.keys(contrib).length ? <MonthBars data={contrib} selected={month} onSelect={setMonth} /> : <div className="empty">No dated purchases yet.</div>}
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-head">
          <div className="card-title">Purchases</div>
          <div className="row" style={{ flexWrap: "wrap" }}>
            <input className="input" style={{ width: 160 }} placeholder="Search…" value={q} onChange={e => setQ(e.target.value)} />
            <select className="select" style={{ width: "auto" }} value={platform} onChange={e => setPlatform(e.target.value)}>
              <option value="all">All platforms</option>
              {platforms.map(p => <option key={p}>{p}</option>)}
            </select>
          </div>
        </div>

        {!groups.length && <div className="empty"><div className="big">No purchases here</div>Try another year or platform.</div>}

        {groups.map(g => {
          const sub = g.items.reduce((s, p) => s + p.invested, 0);
          return (
            <div className="month-group" key={g.month}>
              <div className="month-head"><span className="m">{fmtMonth(g.month, true)}</span><span className="muted num">{eur(sub)} put in</span></div>
              {g.items.map(p => <BuyRow key={p.key} p={p} onClick={() => openPosition(p.posId)} />)}
            </div>
          );
        })}
      </div>

      {undated.length > 0 && (
        <div className="card" style={{ marginTop: 16 }}>
          <div className="card-head">
            <div>
              <div className="card-title">Purchases without a date</div>
              <div className="card-sub">These count in your totals but can't appear in the timeline or yearly results. Click one to add its date.</div>
            </div>
            <span className="chip warn">{undated.length} · {eur(undated.reduce((s, p) => s + p.invested, 0))}</span>
          </div>
          {undated.map(p => <BuyRow key={p.key} p={p} onClick={() => openPosition(p.posId)} />)}
        </div>
      )}
    </div>
  );
}

function BuyRow({ p, onClick }) {
  const u = fmtUnits(p.units);
  return (
    <div className="buy" style={{ cursor: "pointer" }} onClick={onClick}>
      <div className="buy-date">
        {p.date ? <><b>{Number(p.date.slice(8, 10))}</b>{MON[Number(p.date.slice(5, 7)) - 1]}</> : <span className="chip warn">add date</span>}
      </div>
      <div style={{ minWidth: 0 }}>
        <div className="asset-name">{p.type === "cash" ? "Added to" : "Bought"} {p.name}</div>
        <div className="asset-meta">
          <span className="dot" style={{ background: PLATFORM_COLORS[p.platform] || "#64748b" }} />{p.platform}
          {u && <span>· {u} {p.type === "crypto" ? "coins" : "shares"} at {price(p.pricePaid)} each</span>}
        </div>
      </div>
      <div className="buy-amt">
        <div><b>{eur(p.invested)}</b></div>
        <div className="s">paid</div>
      </div>
      <div className="buy-amt hide-sm" style={{ minWidth: 100 }}>
        <div>{eur(p.nowValue)}</div>
        <div className={`s ${p.gain >= 0 ? "up" : "down"}`}>{Math.abs(p.gain) >= 1 ? `${eur(p.gain, { sign: true })} · ${pct(p.invested > 0 ? p.gain / p.invested : null, { sign: true })}` : "now"}</div>
      </div>
    </div>
  );
}

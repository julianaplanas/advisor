import { useState } from "react";
import { Stat, Info, Icon, AllocationBars } from "../components/ui.jsx";
import { ValueChart, YearBars } from "../components/Charts.jsx";
import { eur, pct } from "../lib/format.js";
import { currentValue, investedOf, groupValue } from "../lib/finance.js";
import { TYPE_COLORS, REGION_COLORS, PLATFORM_COLORS, TYPE_LABELS, REGION_LABELS } from "../lib/constants.js";

const RANGES = [["1y", "1Y", 12], ["3y", "3Y", 36], ["all", "All", Infinity]];

export default function Overview({ positions, priceData, totals, series, yearly, annualized, insights, historyLoading, ask, go, openPosition }) {
  const [range, setRange] = useState("all");
  const [groupBy, setGroupBy] = useState("type");

  const months = RANGES.find(r => r[0] === range)[2];
  const pts = series.points.slice(-Math.min(series.points.length, months + 1));

  const dayChange = positions.reduce((s, p) => {
    const lp = priceData[p.id];
    if (!lp || !(p.units > 0)) return s;
    const v = currentValue(p, priceData);
    return s + v - v / (1 + lp.change24h / 100);
  }, 0);
  const anyLive = positions.some(p => priceData[p.id] && p.units > 0);
  const thisYear = yearly.find(y => y.partial);

  const perf = positions
    .map(p => { const inv = investedOf(p); const v = currentValue(p, priceData); return { p, v, g: v - inv, r: inv > 0 ? (v - inv) / inv : 0 }; })
    .filter(x => x.p.type !== "cash" && Math.abs(x.g) >= 1)
    .sort((a, b) => b.g - a.g);
  const best = perf.slice(0, 3);
  const worst = perf.slice(-3).reverse().filter(x => x.g < 0);

  const groupData = groupValue(positions, priceData, groupBy);
  const groupColors = { type: TYPE_COLORS, region: REGION_COLORS, platform: PLATFORM_COLORS }[groupBy];
  const groupLabels = { type: TYPE_LABELS, region: REGION_LABELS, platform: {} }[groupBy];

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">Overview</div>
          <div className="page-sub">Everything you own, how much of it is your own money, and how much the market added.</div>
        </div>
        <div className="actions">
          <button className="btn ask" onClick={() => ask("Give me a plain-language health check of my finances: what's going well, what worries you, and the one thing I should do next.")}>
            <Icon name="spark" size={15} /> Health check
          </button>
        </div>
      </div>

      <div className="grid grid-4">
        <Stat hero label="Worth today" value={eur(totals.value)}
          sub={anyLive ? <span className={dayChange >= 0 ? "up" : "down"}>{eur(dayChange, { sign: true })} today</span> : "Live prices not loaded"}
          info="The current market value of everything you hold. Stocks, ETFs and crypto with a share count update with live prices; funds and cash use the last value you entered." />
        <Stat label="Money you put in" value={eur(totals.invested)}
          sub={`${positions.length} holdings`}
          info="The sum of every purchase — what came out of your pocket. Withdrawals and sales aren't tracked." />
        <Stat label="Total gain" value={<span className={totals.gain >= 0 ? "up" : "down"}>{eur(totals.gain, { sign: true })}</span>}
          sub={<span className={totals.gain >= 0 ? "up" : "down"}>{pct(totals.gainPct, { sign: true })} on what you put in</span>}
          info="Worth today minus money put in. Before tax. This is what you'd 'make' if you sold everything today." />
        <Stat label="Average per year" value={annualized == null ? "—" : <span className={annualized >= 0 ? "up" : "down"}>{pct(annualized, { sign: true })}</span>}
          sub={thisYear ? <>This year: <span className={thisYear.gain >= 0 ? "up" : "down"}>{eur(thisYear.gain, { sign: true })}</span></> : "Needs purchase dates"}
          info="Your annualized return (XIRR): the yearly interest rate that would turn your purchases — at the dates you made them — into what they're worth today. Fair even when you invested at different times. Only counts purchases with a date." />
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-head">
          <div>
            <div className="card-title">What it was worth over time
              <Info>The blue line is what your holdings were worth at the end of each month. The dashed line is how much of your own money you'd put in by then. The gap between them is your gain.</Info>
            </div>
            <div className="legend" style={{ marginTop: 6 }}>
              <span><i style={{ background: "var(--accent)" }} /> Worth</span>
              <span><i style={{ background: "var(--invested)" }} /> Money put in</span>
            </div>
          </div>
          <div className="actions">
            <div className="seg">{RANGES.map(([k, l]) => <button key={k} className={range === k ? "on" : ""} onClick={() => setRange(k)}>{l}</button>)}</div>
            <button className="btn ask small" onClick={() => ask("Walk me through the 'worth over time' chart: when did I gain or lose the most, and why?")}>Explain</button>
          </div>
        </div>
        {pts.length > 1 ? <ValueChart points={pts} /> : (
          <div className="empty">
            <div className="big">No history yet</div>
            Add dates to your purchases and this chart rebuilds month by month.
            <div style={{ marginTop: 12 }}><button className="btn" onClick={() => go("activity")}>Go to Activity</button></div>
          </div>
        )}
        {(series.undatedCount > 0 || series.estimatedShare > 0.05 || historyLoading) && (
          <div className="note" style={{ marginTop: 12 }}>
            {historyLoading && "Loading past prices… "}
            {series.undatedCount > 0 && <>{series.undatedCount} purchase{series.undatedCount > 1 ? "s" : ""} ({eur(series.undatedInvested)}) {series.undatedCount > 1 ? "have no date, so they aren't" : "has no date, so it isn't"} in this chart or the yearly results. <button className="btn ghost small" style={{ padding: 0, color: "var(--accent)" }} onClick={() => go("activity")}>Add dates →</button> </>}
            {series.estimatedShare > 0.05 && <>About {Math.round(series.estimatedShare * 100)}% of the history is estimated (funds, cash, or holdings without a share count are drawn as a straight line from cost to today's value).</>}
          </div>
        )}
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-head">
          <div>
            <div className="card-title">How much you made each year
              <Info>Grey: money you added that year. Green/red: what the market added or took on top — that's your real result for the year. Return % compares the market's result with what you had invested during the year.</Info>
            </div>
            <div className="legend" style={{ marginTop: 6 }}>
              <span><i className="box" style={{ background: "var(--invested)" }} /> You added</span>
              <span><i className="box" style={{ background: "var(--up)" }} /> Market gain</span>
              <span><i className="box" style={{ background: "var(--down)" }} /> Market loss</span>
            </div>
          </div>
          <button className="btn ask small" onClick={() => ask("Compare my results year by year. Which was my best and worst year, what drove it, and am I on track?")}>Explain</button>
        </div>
        {yearly.length ? (
          <>
            <YearBars rows={yearly} />
            <div className="table-wrap" style={{ marginTop: 8 }}>
              <table className="t">
                <thead><tr><th>Year</th><th className="r">You added</th><th className="r">Market gain</th><th className="r">Return</th><th className="r hide-sm">Worth at year end</th></tr></thead>
                <tbody>
                  {[...yearly].reverse().map(y => (
                    <tr key={y.year}>
                      <td><b>{y.year}</b>{y.partial && <span className="faint"> so far</span>}</td>
                      <td className="r">{eur(y.added)}</td>
                      <td className={`r ${y.gain >= 0 ? "up" : "down"}`}>{eur(y.gain, { sign: true })}</td>
                      <td className={`r ${(y.returnPct ?? 0) >= 0 ? "up" : "down"}`}>{pct(y.returnPct, { sign: true })}</td>
                      <td className="r hide-sm">{eur(y.endValue)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td>All years</td>
                    <td className="r">{eur(yearly.reduce((s, y) => s + y.added, 0))}</td>
                    <td className={`r ${yearly.reduce((s, y) => s + y.gain, 0) >= 0 ? "up" : "down"}`}>{eur(yearly.reduce((s, y) => s + y.gain, 0), { sign: true })}</td>
                    <td className="r">{annualized != null ? `${pct(annualized, { sign: true })}/yr` : ""}</td>
                    <td className="r hide-sm">{eur(yearly[yearly.length - 1].endValue)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </>
        ) : <div className="empty">Results per year appear once your purchases have dates.</div>}
      </div>

      <div className="grid grid-2" style={{ marginTop: 16 }}>
        <div className="card">
          <div className="card-head"><div className="card-title">Worth your attention</div></div>
          {insights.length === 0 && <div className="muted">Nothing stands out right now.</div>}
          {insights.map((ins, i) => (
            <div className="insight" key={i}>
              <div className={`insight-icon ${ins.tone}`}>
                <Icon name={ins.tone === "warn" ? "alert" : ins.tone === "good" ? "trend" : ins.tone === "todo" ? "check" : "spark"} size={15} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="insight-title">{ins.title}</div>
                <div className="insight-text">{ins.text}</div>
                <div style={{ marginTop: 6 }}>
                  {ins.ask && <button className="btn ask small" onClick={() => ask(ins.ask)}>Ask the advisor</button>}
                  {ins.action && <button className="btn small" onClick={() => go(ins.action)}>Fix it</button>}
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="stack">
          <div className="card">
            <div className="card-head">
              <div className="card-title">Where your money is</div>
              <div className="seg">
                {[["type", "Type"], ["region", "Region"], ["platform", "Platform"]].map(([k, l]) => <button key={k} className={groupBy === k ? "on" : ""} onClick={() => setGroupBy(k)}>{l}</button>)}
              </div>
            </div>
            <AllocationBars data={groupData} colors={groupColors} labels={groupLabels} />
            <button className="btn ask small" style={{ marginTop: 10 }} onClick={() => ask(`Look at my split by ${groupBy}. Is it balanced for my strategy? What would you change?`)}>Is this balanced?</button>
          </div>

          <div className="card">
            <div className="card-head"><div className="card-title">Best and worst so far</div></div>
            {[...best, ...worst].map(({ p, v, g, r }) => (
              <div key={p.id} className="spread" style={{ padding: "7px 0", cursor: "pointer" }} onClick={() => openPosition(p.id)}>
                <div>
                  <div className="asset-name">{p.name}</div>
                  <div className="asset-meta">{p.platform} · worth {eur(v)}</div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div className={g >= 0 ? "up" : "down"} style={{ fontWeight: 650 }}>{eur(g, { sign: true })}</div>
                  <div className={`${g >= 0 ? "up" : "down"}`} style={{ fontSize: 12 }}>{pct(r, { sign: true })}</div>
                </div>
              </div>
            ))}
            {!best.length && <div className="muted">Gains show up once prices load.</div>}
          </div>
        </div>
      </div>
    </div>
  );
}

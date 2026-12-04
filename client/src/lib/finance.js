// All the money maths in one place, so every screen and the advisor agree.
//
// Data model (unchanged from the original app, stored in SQLite as JSON):
//   position = { id, name, platform, type, region, ticker, annualFee,
//                value, invested, units, lots: [{ date, invested, units }] }
//   A "lot" is one purchase. Older positions may have no lots; we treat the
//   whole position as one undated purchase in that case.

import { ASSET_LOOKUP } from "./constants.js";

export const todayISO = () => new Date().toISOString().slice(0, 10);
export const monthOf = d => d.slice(0, 7);

export function investedOf(pos) {
  return pos.invested ?? pos.value ?? 0;
}

export function lotsOf(pos) {
  if (pos.lots && pos.lots.length) return pos.lots;
  return [{ date: null, invested: investedOf(pos), units: pos.units ?? null }];
}

export function tickerOf(pos) {
  return pos.ticker || ASSET_LOOKUP[pos.name?.trim().toUpperCase().split(" ")[0]]?.ticker || null;
}

// What a position is worth today. With a live price we value every purchase
// that has a unit count at market, and keep purchases without units at cost.
export function currentValue(pos, priceData) {
  const lp = priceData?.[pos.id];
  if (lp && pos.units > 0) {
    const unitless = lotsOf(pos).filter(l => !(l.units > 0)).reduce((s, l) => s + (l.invested || 0), 0);
    return pos.units * lp.priceEur + (pos.lots?.length ? unitless : 0);
  }
  return pos.value ?? 0;
}

export function isLive(pos, priceData) {
  return !!(priceData?.[pos.id] && pos.units > 0);
}

// Every individual purchase across the portfolio, with what it's worth now.
export function allPurchases(positions, priceData) {
  return positions.flatMap(pos => {
    const lp = priceData?.[pos.id];
    const live = isLive(pos, priceData);
    const posValue = currentValue(pos, priceData);
    const posInvested = investedOf(pos);
    return lotsOf(pos).map((lot, i) => {
      const invested = Number(lot.invested) || 0;
      const u = lot.units > 0 ? Number(lot.units) : null;
      let nowValue;
      if (live && u) nowValue = u * lp.priceEur;
      else if (live) nowValue = invested;
      else nowValue = posInvested > 0 ? posValue * (invested / posInvested) : 0;
      return {
        key: `${pos.id}#${i}`,
        posId: pos.id, lotIndex: i,
        name: pos.name, platform: pos.platform, type: pos.type, region: pos.region,
        ticker: tickerOf(pos),
        date: lot.date || null,
        invested, units: u,
        pricePaid: u ? invested / u : null,
        nowValue, gain: nowValue - invested,
      };
    });
  });
}

export function totals(positions, priceData) {
  const value = positions.reduce((s, p) => s + currentValue(p, priceData), 0);
  const invested = positions.reduce((s, p) => s + investedOf(p), 0);
  const gain = value - invested;
  return { value, invested, gain, gainPct: invested > 0 ? gain / invested : null };
}

export function groupValue(positions, priceData, key) {
  const g = {};
  positions.forEach(p => {
    const k = p[key] || "Other";
    g[k] = (g[k] || 0) + currentValue(p, priceData);
  });
  return g;
}

// ─── Value over time ─────────────────────────────────────────────────────────

function monthsBetween(startMonth, endMonth) {
  const out = [];
  let [y, m] = startMonth.split("-").map(Number);
  const [ey, em] = endMonth.split("-").map(Number);
  while (y < ey || (y === ey && m <= em)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m++; if (m > 12) { m = 1; y++; }
  }
  return out;
}

function lastDayOf(month) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

function priceAt(series, month) {
  if (!series) return null;
  if (series[month] != null) return series[month];
  let best = null;
  for (const k of Object.keys(series)) if (k <= month && (best === null || k > best)) best = k;
  return best ? series[best] : null;
}

// Rebuilds month-by-month "what was it worth" and "how much had I put in".
// Uses real monthly prices where we have units + price history; otherwise
// draws a straight line from what you paid to what it's worth today (marked
// as estimated). Undated purchases can't be placed, so they're left out and
// reported separately.
export function valueSeries(positions, priceData, history, today = todayISO()) {
  const purchases = allPurchases(positions, priceData);
  const dated = purchases.filter(p => p.date && p.date <= today);
  const undated = purchases.filter(p => !p.date);
  const undatedInvested = undated.reduce((s, p) => s + p.invested, 0);
  const undatedValue = undated.reduce((s, p) => s + p.nowValue, 0);
  if (!dated.length) return { points: [], undatedInvested, undatedValue, undatedCount: undated.length, estimatedShare: 0 };

  const first = dated.reduce((a, p) => (p.date < a ? p.date : a), dated[0].date);
  const nowMonth = monthOf(today);
  const tNow = Date.parse(today);
  let estimatedWeight = 0, totalWeight = 0;

  const points = monthsBetween(monthOf(first), nowMonth).map(month => {
    const isNow = month === nowMonth;
    const end = isNow ? today : lastDayOf(month);
    const tEnd = Date.parse(end);
    let value = 0, invested = 0, estimated = false;
    for (const p of dated) {
      if (p.date > end) continue;
      invested += p.invested;
      if (isNow) { value += p.nowValue; continue; }
      const px = p.units && p.ticker ? priceAt(history?.[p.ticker], month) : null;
      if (px != null) { value += p.units * px; totalWeight += p.invested; continue; }
      const t0 = Date.parse(p.date);
      const f = tNow > t0 ? Math.min(1, Math.max(0, (tEnd - t0) / (tNow - t0))) : 1;
      value += p.invested + (p.nowValue - p.invested) * f;
      estimated = true;
      estimatedWeight += p.invested; totalWeight += p.invested;
    }
    return { month, date: end, value, invested, gain: value - invested, estimated };
  });

  return {
    points,
    undatedInvested, undatedValue, undatedCount: undated.length,
    estimatedShare: totalWeight > 0 ? estimatedWeight / totalWeight : 0,
  };
}

// Per calendar year: how much you added, and how much the market added.
//   gain = value at year end − value at start of year − money added that year
//   return % uses the "Modified Dietz" shortcut: gain / (start + half of what you added)
export function yearlyResults(points, today = todayISO()) {
  if (!points.length) return [];
  const byYear = {};
  points.forEach(p => { byYear[p.month.slice(0, 4)] = p; });
  const years = Object.keys(byYear).sort();
  let prevValue = 0, prevInvested = 0;
  return years.map(y => {
    const end = byYear[y];
    const added = end.invested - prevInvested;
    const gain = end.value - prevValue - added;
    const base = prevValue + added / 2;
    const row = {
      year: y, startValue: prevValue, endValue: end.value, added, gain,
      returnPct: base > 0 ? gain / base : null,
      partial: y === today.slice(0, 4),
    };
    prevValue = end.value; prevInvested = end.invested;
    return row;
  });
}

// Annualized return that accounts for *when* each euro went in (XIRR).
export function xirr(flows) {
  if (flows.length < 2) return null;
  const t0 = Math.min(...flows.map(f => f.t));
  const yrs = flows.map(f => (f.t - t0) / (365.25 * 864e5));
  if (Math.max(...yrs) < 0.08) return null; // under ~1 month: not meaningful
  const npv = r => flows.reduce((s, f, i) => s + f.amount / Math.pow(1 + r, yrs[i]), 0);
  let lo = -0.99, hi = 10;
  let flo = npv(lo), fhi = npv(hi);
  if (flo * fhi > 0) return null;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2, fm = npv(mid);
    if (Math.abs(fm) < 1e-6) return mid;
    if (flo * fm < 0) { hi = mid; fhi = fm; } else { lo = mid; flo = fm; }
  }
  return (lo + hi) / 2;
}

export function annualizedReturn(positions, priceData, today = todayISO()) {
  const dated = allPurchases(positions, priceData).filter(p => p.date && p.invested > 0 && p.date <= today);
  if (!dated.length) return null;
  const flows = dated.map(p => ({ t: Date.parse(p.date), amount: -p.invested }));
  flows.push({ t: Date.parse(today), amount: dated.reduce((s, p) => s + p.nowValue, 0) });
  return xirr(flows);
}

// Money added per month (for the activity chart)
export function monthlyContributions(purchases) {
  const m = {};
  purchases.filter(p => p.date).forEach(p => { const k = monthOf(p.date); m[k] = (m[k] || 0) + p.invested; });
  return m;
}

// ─── Plain-language observations ─────────────────────────────────────────────
// Each insight carries a question for the advisor, so you can dig in from the card.

export function insights(positions, priceData, { yearly = [], undatedCount = 0 } = {}) {
  const out = [];
  const { value } = totals(positions, priceData);
  if (value <= 0) return out;

  // Funds/ETFs are already diversified inside, so only single stocks and coins count here
  const ranked = positions
    .filter(p => p.type === "stock" || p.type === "crypto")
    .map(p => ({ p, v: currentValue(p, priceData) }))
    .filter(x => x.v > 0)
    .sort((a, b) => b.v - a.v);

  const top = ranked[0];
  if (top && top.v / value >= 0.12) {
    out.push({
      tone: top.v / value >= 0.2 ? "warn" : "info",
      title: `${top.p.name} is ${Math.round((top.v / value) * 100)}% of everything`,
      text: "Your single biggest holding. If it drops 30%, your whole portfolio drops about " + Math.round((top.v / value) * 30) + "%.",
      ask: `${top.p.name} is ${Math.round((top.v / value) * 100)}% of my portfolio. Is that too concentrated given my strategy? What would you do?`,
    });
  }

  const byRegion = groupValue(positions, priceData, "region");
  const us = (byRegion.US || 0) / value;
  if (us >= 0.5) {
    out.push({
      tone: us >= 0.65 ? "warn" : "info",
      title: `${Math.round(us * 100)}% of your money depends on the US`,
      text: "Plus part of “Global” funds is US too. Fine if intentional, but it's one economy and one currency (USD).",
      ask: `About ${Math.round(us * 100)}% of my portfolio is US. How exposed am I to the dollar and US market, and should I diversify?`,
    });
  }

  const byType = groupValue(positions, priceData, "type");
  const crypto = (byType.crypto || 0) / value;
  if (crypto >= 0.1) {
    out.push({
      tone: crypto >= 0.25 ? "warn" : "info",
      title: `Crypto is ${Math.round(crypto * 100)}% of your portfolio`,
      text: "Crypto can fall 50–70% in a bad year. Check this matches how much swing you can stomach.",
      ask: `Crypto is ${Math.round(crypto * 100)}% of my portfolio. Is that a sensible size for me? Walk me through the downside.`,
    });
  }

  const cash = (byType.cash || 0) / value;
  if (cash > 0) {
    out.push({
      tone: "info",
      title: `${eurInline(byType.cash)} in cash (${Math.round(cash * 100)}%)`,
      text: cash > 0.2 ? "That's a lot sitting still — inflation eats it slowly." : "A safety cushion. Make sure it covers 3–6 months of expenses.",
      ask: `I have ${eurInline(byType.cash)} in cash. Is that the right size of emergency fund for me, and is it earning anything?`,
    });
  }

  const feeCost = positions.reduce((s, p) => s + currentValue(p, priceData) * (Number(p.annualFee) || 0) / 100, 0);
  if (feeCost >= 1) {
    out.push({
      tone: "info",
      title: `Fund fees cost you about ${eurInline(feeCost)} a year`,
      text: "Taken quietly from your ETFs and funds (their TER). Doesn't include trading spreads.",
      ask: `My ETF/fund fees cost about ${eurInline(feeCost)} a year. Which ones are the most expensive and are there cheaper equivalents?`,
    });
  }

  const thisYear = yearly.find(y => y.partial);
  if (thisYear && Math.abs(thisYear.gain) >= 1) {
    out.push({
      tone: thisYear.gain >= 0 ? "good" : "warn",
      title: thisYear.gain >= 0
        ? `The market added ${eurInline(thisYear.gain)} for you this year`
        : `The market took ${eurInline(-thisYear.gain)} this year`,
      text: `On top of the ${eurInline(thisYear.added)} you put in yourself during ${thisYear.year}.`,
      ask: `Explain my ${thisYear.year} so far: I added ${eurInline(thisYear.added)} and the market ${thisYear.gain >= 0 ? "added" : "took"} ${eurInline(Math.abs(thisYear.gain))}. What drove it?`,
    });
  }

  if (undatedCount > 0) {
    out.push({
      tone: "todo",
      title: `${undatedCount} purchase${undatedCount > 1 ? "s have" : " has"} no date`,
      text: "Add dates in Activity so the history chart and yearly results include them.",
      action: "activity",
    });
  }

  const noUnits = positions.filter(p => tickerOf(p) && !(p.units > 0) && p.type !== "cash");
  if (noUnits.length) {
    out.push({
      tone: "todo",
      title: `${noUnits.length} holding${noUnits.length > 1 ? "s aren't" : " isn't"} tracked live`,
      text: `${noUnits.slice(0, 3).map(p => p.name).join(", ")}${noUnits.length > 3 ? "…" : ""} — add how many shares/coins you own and the value updates by itself.`,
      action: "holdings",
    });
  }

  return out;
}

function eurInline(n) {
  return "€" + Math.round(n).toLocaleString("en-IE");
}

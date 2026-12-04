// What the AI advisor gets told about you on every message.
import { currentValue, investedOf, lotsOf, allPurchases, totals } from "./finance.js";

const r = n => Math.round(n).toLocaleString("en-IE");
const sgn = n => (n >= 0 ? "+" : "−") + "€" + r(Math.abs(n));
const pc = n => (n == null ? "n/a" : (n >= 0 ? "+" : "−") + (Math.abs(n) * 100).toFixed(1) + "%");

export function buildContext({ positions, priceData, profile = {}, yearly = [], annualized = null }) {
  const t = totals(positions, priceData);

  const byPlat = {};
  positions.forEach(p => { (byPlat[p.platform] ||= []).push(p); });
  const holdings = Object.entries(byPlat).map(([plat, pos]) => {
    const sub = pos.reduce((s, p) => s + currentValue(p, priceData), 0);
    const lines = pos.map(p => {
      const v = currentValue(p, priceData), inv = investedOf(p), g = v - inv;
      const fee = p.annualFee > 0 ? ` TER ${p.annualFee}%` : "";
      const n = lotsOf(p).length;
      return `  • ${p.name} [${p.type}/${p.region}]: €${r(v)} (paid €${r(inv)}, ${sgn(g)}, ${pc(inv > 0 ? g / inv : null)})${fee}${n > 1 ? `, ${n} purchases` : ""}`;
    });
    return `${plat} (€${r(sub)}):\n${lines.join("\n")}`;
  }).join("\n\n");

  const purchases = allPurchases(positions, priceData)
    .filter(p => p.date)
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  const purchaseLines = purchases.slice(0, 80).map(p =>
    `  ${p.date} ${p.name} (${p.platform}) €${r(p.invested)}${p.units ? ` for ${+p.units.toFixed(6)} units @ €${p.pricePaid.toFixed(2)}` : ""} → now €${r(p.nowValue)} (${sgn(p.gain)})`
  ).join("\n");
  const undated = allPurchases(positions, priceData).filter(p => !p.date);

  const yearLines = yearly.map(y =>
    `  ${y.year}${y.partial ? " (so far)" : ""}: added €${r(y.added)}, market ${sgn(y.gain)} (${pc(y.returnPct)}), value at end €${r(y.endValue)}`
  ).join("\n");

  return `TOTAL VALUE: €${r(t.value)} | Money put in: €${r(t.invested)} | Gain: ${sgn(t.gain)} (${pc(t.gainPct)})${annualized != null ? ` | Annualized return (XIRR, dated purchases): ${pc(annualized)}/yr` : ""}

## HOLDINGS
${holdings}

## RESULTS BY YEAR (reconstructed from purchase dates + monthly prices; some values estimated)
${yearLines || "  (no dated purchases yet)"}

## PURCHASE HISTORY (newest first${purchases.length > 80 ? `, last 80 of ${purchases.length}` : ""})
${purchaseLines || "  (none with dates)"}${undated.length ? `\n  + ${undated.length} purchases without a date, €${r(undated.reduce((s, p) => s + p.invested, 0))} total` : ""}

## INCOME & CURRENCY CONTEXT
- Income in TWO currencies: Argentine Pesos (ARS) and Euros (EUR). Strategy differs per currency.
- ARS: capital controls + inflation → exit pesos fast. Method: Binance P2P (buy BTC/ETH/USDT). Alternatives: MEP dollar, CCL, Cedears.
- EUR: standard long-term investing → ETFs (eToro/BBVA), funds, direct positions.
- Factor in which currency new money is coming from when advising.
- Tax exposure in Spain and Argentina. Comfortable locking money long-term. Wants bold but not reckless growth.

## USER PROFILE
- Residence: ${profile.residence || "Spain"}
- Taxes paid in: ${profile.taxCountry || "Spain"}
- Employment: ${profile.employment || "Autónoma in Spain"}${profile.extra ? `\n- ${profile.extra}` : ""}`;
}

export const SYSTEM_PROMPT = (ctx, strategy, view) =>
  `You are a frank, knowledgeable personal investment advisor. You give consistent, long-term advice — not random ideas that change every conversation. You also explain things in plain language: the user wants to *understand* their money, so define jargon briefly the first time you use it.

${strategy ? `## AGREED LONG-TERM STRATEGY
${strategy}

This is the strategy the user has committed to. ALL advice must be consistent with this plan. Do not suggest changes to the strategy unless the user explicitly asks to revisit it. When allocating new money, follow this strategy. When evaluating positions, judge them against this strategy.` : `## NO STRATEGY SET YET
The user hasn't set a long-term strategy. If they ask for advice, first help them define one: target allocation by type (stocks/ETFs/crypto/cash), risk level, time horizon, and rebalancing rules. Once agreed, tell them to tap "Save as strategy".`}

## CURRENT PORTFOLIO
${ctx}
${view ? `\n## WHAT THE USER IS LOOKING AT RIGHT NOW\n${view}\nIf their question is vague ("this", "here"), assume it's about this.\n` : ""}
## RULES
- Be specific, direct, and actionable. Use the user's actual asset names, dates and numbers.
- When given new money to allocate, show exactly where it should go based on the strategy — which positions to top up and by how much.
- When evaluating the portfolio, compare current allocation vs strategy targets and flag drift.
- Amounts are in EUR. Gains are before tax.
- Use markdown: ## sections, **bold**, - bullets, tables when comparing.
- Keep it concise. No fluff. No generic disclaimers beyond a one-line caveat.
- Never repeat the full portfolio back unless asked.
- Add a brief caveat that you're not a licensed financial advisor.`;

// Number and date formatting used everywhere in the UI.

const eur0 = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const eur2 = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function eur(n, { sign = false, cents = false } = {}) {
  if (n == null || Number.isNaN(n)) return "—";
  const v = cents ? eur2.format(Math.abs(n)) : eur0.format(Math.round(Math.abs(n)));
  if (n < 0 && Math.round(Math.abs(n) * (cents ? 100 : 1)) !== 0) return `−${v}`;
  return sign && Math.round(n * (cents ? 100 : 1)) !== 0 ? `+${v}` : v;
}

// Compact form for chart axes: €1.2k, €15k
export function eurShort(n) {
  const a = Math.abs(n);
  const s = n < 0 ? "−" : "";
  if (a >= 1e6) return `${s}€${(a / 1e6).toFixed(1)}M`;
  if (a >= 1e4) return `${s}€${Math.round(a / 1e3)}k`;
  if (a >= 1e3) return `${s}€${(a / 1e3).toFixed(1)}k`;
  return `${s}€${Math.round(a)}`;
}

export function pct(n, { sign = false, digits = 1 } = {}) {
  if (n == null || Number.isNaN(n) || !Number.isFinite(n)) return "—";
  const v = (Math.abs(n) * 100).toFixed(digits);
  if (n < 0 && Number(v) !== 0) return `−${v}%`;
  return sign && Number(v) !== 0 ? `+${v}%` : `${v}%`;
}

export function price(n) {
  if (n == null) return "—";
  if (n < 1) return `€${n.toFixed(4)}`;
  if (n < 100) return `€${n.toFixed(2)}`;
  return eur(n);
}

export function units(n) {
  if (n == null || !(n > 0)) return null;
  if (n < 0.01) return n.toFixed(6);
  if (n < 1) return n.toFixed(4);
  if (n < 100) return String(parseFloat(n.toFixed(4)));
  return String(Math.round(n));
}

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const MONTHS_LONG = ["January","February","March","April","May","June","July","August","September","October","November","December"];

export function fmtDate(d) {
  if (!d) return "No date";
  const [y, m, day] = d.split("-");
  return `${Number(day)} ${MONTHS[Number(m) - 1]} ${y}`;
}
export function fmtMonth(m, long = false) {
  const [y, mm] = m.split("-");
  return `${(long ? MONTHS_LONG : MONTHS)[Number(mm) - 1]} ${y}`;
}
export function fmtMonthShort(m) {
  const [y, mm] = m.split("-");
  return `${MONTHS[Number(mm) - 1]} ’${y.slice(2)}`;
}

export function toneOf(n) {
  if (n == null || Math.abs(n) < 0.5) return "neutral";
  return n > 0 ? "up" : "down";
}

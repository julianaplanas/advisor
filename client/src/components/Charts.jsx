import { useEffect, useRef, useState } from "react";
import { eur, eurShort, fmtMonth, fmtMonthShort, pct } from "../lib/format.js";

function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function niceTicks(min, max, count = 4) {
  if (max === min) max = min + 1;
  const span = max - min;
  const step0 = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const step = [1, 2, 2.5, 5, 10].map(s => s * mag).find(s => span / s <= count) || 10 * mag;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 100) / 100);
  return ticks;
}

// ─── Value vs money put in ───────────────────────────────────────────────────
export function ValueChart({ points, height = 260 }) {
  const [ref, W] = useWidth();
  const [hover, setHover] = useState(null);
  if (!points.length) return null;

  const padL = 52, padR = 12, padT = 12, padB = 26;
  const iw = W - padL - padR, ih = height - padT - padB;
  const maxV = Math.max(...points.map(p => Math.max(p.value, p.invested)));
  const ticks = niceTicks(0, maxV);
  const top = ticks[ticks.length - 1];
  const x = i => padL + (points.length === 1 ? iw / 2 : (i / (points.length - 1)) * iw);
  const y = v => padT + ih - (v / top) * ih;

  const line = key => points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[key]).toFixed(1)}`).join("");
  const area = `${line("value")}L${x(points.length - 1)},${y(0)}L${x(0)},${y(0)}Z`;

  const every = Math.max(1, Math.ceil(points.length / Math.max(2, Math.floor(iw / 70))));
  const hp = hover != null ? points[hover] : null;

  function onMove(e) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const i = Math.round(((px - padL) / iw) * (points.length - 1));
    setHover(Math.max(0, Math.min(points.length - 1, i)));
  }

  return (
    <div className="chart" ref={ref}>
      <svg width={W} height={height} onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        <defs>
          <linearGradient id="vgrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.28" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map(t => (
          <g key={t}>
            <line className="grid-line" x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} />
            <text x={padL - 8} y={y(t) + 4} textAnchor="end">{eurShort(t)}</text>
          </g>
        ))}
        {points.map((p, i) => ((i % every === 0 && points.length - 1 - i >= every * 0.75) || i === points.length - 1) && (
          <text key={p.month} x={x(i)} y={height - 6} textAnchor={i === 0 ? "start" : i === points.length - 1 ? "end" : "middle"}>
            {i === points.length - 1 ? "Now" : fmtMonthShort(p.month)}
          </text>
        ))}
        <path d={area} fill="url(#vgrad)" />
        <path d={line("invested")} fill="none" stroke="var(--invested)" strokeWidth="1.8" strokeDasharray="5 4" />
        <path d={line("value")} fill="none" stroke="var(--accent)" strokeWidth="2.4" strokeLinejoin="round" />
        {hp && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={padT} y2={padT + ih} stroke="var(--faint)" strokeDasharray="3 3" />
            <circle cx={x(hover)} cy={y(hp.invested)} r="4" fill="var(--surface)" stroke="var(--invested)" strokeWidth="2" />
            <circle cx={x(hover)} cy={y(hp.value)} r="4.5" fill="var(--accent)" stroke="var(--surface)" strokeWidth="2" />
          </g>
        )}
      </svg>
      {hp && (
        <div className="chart-tip" style={{ left: Math.min(x(hover) + 12, W - 190), top: 8 }}>
          <div className="tt">{hover === points.length - 1 ? "Today" : `End of ${fmtMonth(hp.month, true)}`}</div>
          <div className="tr"><span className="muted">Worth</span><b>{eur(hp.value)}</b></div>
          <div className="tr"><span className="muted">Put in</span><span>{eur(hp.invested)}</span></div>
          <div className="tr"><span className="muted">Gain</span><span className={hp.gain >= 0 ? "up" : "down"}>{eur(hp.gain, { sign: true })}</span></div>
          {hp.estimated && <div className="faint" style={{ fontSize: 11, marginTop: 4 }}>Partly estimated</div>}
        </div>
      )}
    </div>
  );
}

// ─── Per-year: what you added vs what the market did ─────────────────────────
export function YearBars({ rows, height = 230 }) {
  const [ref, W] = useWidth();
  const [hover, setHover] = useState(null);
  if (!rows.length) return null;

  const padL = 52, padR = 8, padT = 10, padB = 26;
  const iw = W - padL - padR, ih = height - padT - padB;
  const vals = rows.flatMap(r => [r.added, r.gain]);
  const ticks = niceTicks(Math.min(0, ...vals), Math.max(0, ...vals));
  const lo = ticks[0], hi = ticks[ticks.length - 1];
  const y = v => padT + ih - ((v - lo) / (hi - lo)) * ih;
  const slot = iw / rows.length;
  const bw = Math.min(34, slot * 0.32);

  const hr = hover != null ? rows[hover] : null;
  return (
    <div className="chart" ref={ref}>
      <svg width={W} height={height} onMouseLeave={() => setHover(null)}>
        {ticks.map(t => (
          <g key={t}>
            <line className="grid-line" x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} style={t === 0 ? { stroke: "var(--faint)" } : undefined} />
            <text x={padL - 8} y={y(t) + 4} textAnchor="end">{eurShort(t)}</text>
          </g>
        ))}
        {rows.map((r, i) => {
          const cx = padL + slot * i + slot / 2;
          const bar = (v, dx, fill) => (
            <rect x={cx + dx} y={Math.min(y(v), y(0))} width={bw} height={Math.max(1, Math.abs(y(v) - y(0)))} rx="4" fill={fill} />
          );
          return (
            <g key={r.year} onMouseEnter={() => setHover(i)} style={{ cursor: "default" }}>
              <rect x={padL + slot * i} y={padT} width={slot} height={ih} fill={hover === i ? "var(--hover)" : "transparent"} />
              {bar(r.added, -bw - 2, "var(--invested)")}
              {bar(r.gain, 2, r.gain >= 0 ? "var(--up)" : "var(--down)")}
              <text x={cx} y={height - 6} textAnchor="middle">{r.year}{r.partial ? "*" : ""}</text>
            </g>
          );
        })}
      </svg>
      {hr && (
        <div className="chart-tip" style={{ left: Math.min(padL + slot * hover + slot / 2 + 10, W - 190), top: 6 }}>
          <div className="tt">{hr.year}{hr.partial ? " (so far)" : ""}</div>
          <div className="tr"><span className="muted">You added</span><span>{eur(hr.added)}</span></div>
          <div className="tr"><span className="muted">Market</span><span className={hr.gain >= 0 ? "up" : "down"}>{eur(hr.gain, { sign: true })}</span></div>
          <div className="tr"><span className="muted">Return</span><span>{pct(hr.returnPct, { sign: true })}</span></div>
          <div className="tr"><span className="muted">Worth at end</span><b>{eur(hr.endValue)}</b></div>
        </div>
      )}
    </div>
  );
}

// ─── Money added per month ───────────────────────────────────────────────────
export function MonthBars({ data, height = 150, selected, onSelect }) {
  const [ref, W] = useWidth();
  const [hover, setHover] = useState(null);
  const months = Object.keys(data).sort();
  if (!months.length) return null;
  // fill gaps so empty months show as empty
  const all = [];
  let [yy, mm] = months[0].split("-").map(Number);
  const [ey, em] = months[months.length - 1].split("-").map(Number);
  while (yy < ey || (yy === ey && mm <= em)) { all.push(`${yy}-${String(mm).padStart(2, "0")}`); mm++; if (mm > 12) { mm = 1; yy++; } }

  const padL = 48, padR = 6, padT = 8, padB = 22;
  const iw = W - padL - padR, ih = height - padT - padB;
  const ticks = niceTicks(0, Math.max(...Object.values(data)), 3);
  const top = ticks[ticks.length - 1];
  const slot = iw / all.length;
  const bw = Math.max(2, Math.min(22, slot * 0.7));
  const y = v => padT + ih - (v / top) * ih;
  const every = Math.max(1, Math.ceil(all.length / Math.max(2, Math.floor(iw / 60))));

  return (
    <div className="chart" ref={ref}>
      <svg width={W} height={height} onMouseLeave={() => setHover(null)}>
        {ticks.map(t => (
          <g key={t}>
            <line className="grid-line" x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} />
            <text x={padL - 8} y={y(t) + 4} textAnchor="end">{eurShort(t)}</text>
          </g>
        ))}
        {all.map((m, i) => {
          const v = data[m] || 0;
          const cx = padL + slot * i + slot / 2;
          const active = selected ? selected === m : true;
          return (
            <g key={m} onMouseEnter={() => setHover(i)} onClick={() => v && onSelect?.(selected === m ? null : m)} style={{ cursor: v && onSelect ? "pointer" : "default" }}>
              <rect x={padL + slot * i} y={padT} width={slot} height={ih} fill="transparent" />
              {v > 0 && <rect x={cx - bw / 2} y={y(v)} width={bw} height={Math.max(1, y(0) - y(v))} rx="3" fill="var(--accent)" opacity={active ? (hover === i ? 1 : 0.85) : 0.25} />}
              {(i % every === 0) && <text x={cx} y={height - 5} textAnchor="middle">{fmtMonthShort(m)}</text>}
            </g>
          );
        })}
      </svg>
      {hover != null && (
        <div className="chart-tip" style={{ left: Math.min(padL + slot * hover + slot / 2 + 8, W - 180), top: 4, minWidth: 150 }}>
          <div className="tt">{fmtMonth(all[hover], true)}</div>
          <div className="tr"><span className="muted">Put in</span><b>{eur(data[all[hover]] || 0)}</b></div>
        </div>
      )}
    </div>
  );
}

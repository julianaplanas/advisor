import { useEffect } from "react";

// ─── Icons (inline so there are no extra dependencies) ───────────────────────
const PATHS = {
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z",
  list: "M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01",
  clock: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
  target: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01",
  book: "M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5v14zM20 17v4H6.5",
  chat: "M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12z",
  plus: "M12 5v14M5 12h14",
  refresh: "M20 11a8 8 0 0 0-14.3-4.9L4 8M4 4v4h4M4 13a8 8 0 0 0 14.3 4.9L20 16M20 20v-4h-4",
  send: "M5 12h14M13 6l6 6-6 6",
  close: "M6 6l12 12M18 6 6 18",
  panel: "M4 4h16v16H4zM15 4v16",
  logout: "M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l5-5-5-5M15 12H4",
  spark: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z",
  trash: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  alert: "M12 9v4M12 17h.01M10.3 4.2 2.5 18a2 2 0 0 0 1.7 3h15.6a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0z",
  check: "M5 12l5 5L20 7",
  calendar: "M4 6h16v15H4zM4 10h16M8 3v4M16 3v4",
  trend: "M3 17l6-6 4 4 8-8M15 7h6v6",
};
export function Icon({ name, size = 18, stroke = 1.8 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

// ─── "?" explanation bubble ───────────────────────────────────────────────────
export function Info({ children }) {
  return (
    <span className="info">
      <button type="button" className="info-btn" aria-label="What does this mean?">?</button>
      <span className="info-pop" role="tooltip">{children}</span>
    </span>
  );
}

export function Stat({ label, value, sub, subTone, info, hero, onClick }) {
  return (
    <div className={`card stat${hero ? " hero" : ""}`} onClick={onClick} style={onClick ? { cursor: "pointer" } : undefined}>
      <div className="stat-label">{label}{info && <Info>{info}</Info>}</div>
      <div className="stat-value">{value}</div>
      {sub != null && <div className={`stat-sub ${subTone || ""}`}>{sub}</div>}
    </div>
  );
}

// ─── Horizontal allocation: one stacked bar + a readable list ────────────────
export function AllocationBars({ data, colors, labels = {}, compare, onAsk }) {
  const total = Object.values(data).reduce((s, v) => s + v, 0) || 1;
  const ctotal = compare ? Object.values(compare).reduce((s, v) => s + v, 0) || 1 : 0;
  const rows = Object.entries(data).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  return (
    <div>
      <div className="stackbar">
        {rows.map(([k, v]) => <div key={k} title={`${labels[k] || k}: ${Math.round((v / total) * 100)}%`} style={{ width: `${(v / total) * 100}%`, background: colors[k] || "#64748b" }} />)}
      </div>
      {rows.map(([k, v]) => {
        const p = v / total;
        const delta = compare ? p - (compare[k] || 0) / ctotal : null;
        return (
          <div className="alloc-row" key={k}>
            <span className="dot" style={{ background: colors[k] || "#64748b" }} />
            <span>{labels[k] || k}</span>
            <span className="v">€{Math.round(v).toLocaleString("en-IE")}</span>
            <span className="p">
              {Math.round(p * 100)}%
              {delta != null && Math.abs(delta) >= 0.005 && (
                <span className={`alloc-delta ${delta > 0 ? "up" : "down"}`}> {delta > 0 ? "▲" : "▼"}{Math.abs(Math.round(delta * 100))}</span>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// ─── Modal ────────────────────────────────────────────────────────────────────
export function Modal({ title, subtitle, onClose, children, footer, wide }) {
  useEffect(() => {
    const h = e => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  return (
    <div className="overlay" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={wide ? { maxWidth: 760 } : undefined} role="dialog" aria-modal="true">
        <div className="modal-head">
          <div>
            <div className="page-title" style={{ fontSize: 19 }}>{title}</div>
            {subtitle && <div className="page-sub" style={{ marginTop: 2 }}>{subtitle}</div>}
          </div>
          <button className="x" onClick={onClose} aria-label="Close">×</button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Toasts({ items }) {
  return (
    <div className="toasts" aria-live="polite">
      {items.map(t => <div key={t.id} className={`toast ${t.kind || ""}`}>{t.text}</div>)}
    </div>
  );
}

// ─── Small markdown renderer for advisor answers ─────────────────────────────
function Inline({ text }) {
  const parts = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|(?<![\w*])[_*][^_*\n]+[_*](?![\w*]))/g;
  let last = 0, m, k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const t = m[0];
    parts.push(t.startsWith("**") ? <strong key={k++}>{t.slice(2, -2)}</strong> : t.startsWith("`") ? <code key={k++}>{t.slice(1, -1)}</code> : <em key={k++}>{t.slice(1, -1)}</em>);
    last = m.index + t.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

export function Markdown({ text }) {
  const lines = (text || "").split("\n");
  const out = [];
  let i = 0, key = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.includes("|") && i + 1 < lines.length && /^\s*\|?[\s\-|:]+\|/.test(lines[i + 1])) {
      const tl = [];
      while (i < lines.length && lines[i].includes("|")) tl.push(lines[i++]);
      const cells = r => r.trim().replace(/^\||\|$/g, "").split("|").map(c => c.trim());
      const head = cells(tl[0]);
      const rows = tl.slice(2).map(cells);
      out.push(
        <div className="tbl" key={key++}><table>
          <thead><tr>{head.map((h, j) => <th key={j}><Inline text={h} /></th>)}</tr></thead>
          <tbody>{rows.map((r, ri) => <tr key={ri}>{r.map((c, ci) => <td key={ci}><Inline text={c} /></td>)}</tr>)}</tbody>
        </table></div>
      );
      continue;
    }
    if (/^\s*[-*] /.test(line) || /^\s*\d+\.\s/.test(line)) {
      const ordered = /^\s*\d+\.\s/.test(line);
      const items = [];
      while (i < lines.length && (ordered ? /^\s*\d+\.\s/.test(lines[i]) : /^\s*[-*] /.test(lines[i]))) {
        items.push(lines[i].replace(ordered ? /^\s*\d+\.\s/ : /^\s*[-*] /, ""));
        i++;
      }
      const L = ordered ? "ol" : "ul";
      out.push(<L key={key++}>{items.map((t, j) => <li key={j}><Inline text={t} /></li>)}</L>);
      continue;
    }
    if (!line.trim()) { i++; continue; }
    if (line.startsWith("### ")) out.push(<h3 key={key++}><Inline text={line.slice(4)} /></h3>);
    else if (line.startsWith("## ")) out.push(<h2 key={key++}><Inline text={line.slice(3)} /></h2>);
    else if (line.startsWith("# ")) out.push(<h1 key={key++}><Inline text={line.slice(2)} /></h1>);
    else if (/^-{3,}\s*$/.test(line)) out.push(<hr key={key++} />);
    else out.push(<p key={key++}><Inline text={line} /></p>);
    i++;
  }
  return <div className="md">{out}</div>;
}

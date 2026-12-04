import { useState } from "react";
import { Markdown, Icon } from "../components/ui.jsx";
import { RESEARCH_PRESETS } from "../lib/constants.js";
import { api } from "../api.js";

const SYSTEM = "Sharp financial research assistant. The user lives in Spain, has a portfolio across BBVA, eToro, Revolut and Binance, and income in ARS and EUR. Wants bold long-term growth. Explain jargon in plain words. Use markdown: ## sections, **bold**, - bullets. Specific numbers, actionable. Under 450 words.";

export default function Research({ ask }) {
  const [active, setActive] = useState(null);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [custom, setCustom] = useState("");

  async function run(topic) {
    setActive(topic); setText(""); setError(""); setLoading(true);
    try {
      const { content } = await api.ai(SYSTEM, [{ role: "user", content: topic.query }]);
      setText(content);
    } catch (e) { setError(e.message || "Research failed. Try again."); }
    setLoading(false);
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">Research</div>
          <div className="page-sub">Background reading on a topic, separate from your advisor conversation. Takes about 10 seconds.</div>
        </div>
      </div>
      <div className="grid research-grid">
        <div className="card">
          <div className="card-title" style={{ marginBottom: 10 }}>Topics</div>
          <div className="stack" style={{ gap: 6 }}>
            {RESEARCH_PRESETS.map(p => (
              <button key={p.id} className={`btn ${active?.id === p.id ? "ask" : ""}`} style={{ justifyContent: "flex-start", whiteSpace: "normal", textAlign: "left" }} disabled={loading} onClick={() => run(p)}>{p.label}</button>
            ))}
          </div>
          <div className="divider" />
          <div className="field-label">Or your own question</div>
          <form onSubmit={e => { e.preventDefault(); if (custom.trim()) run({ id: "custom", label: custom, query: custom }); }}>
            <textarea className="textarea" style={{ minHeight: 70 }} value={custom} onChange={e => setCustom(e.target.value)} placeholder="e.g. How are Spanish index funds taxed when I switch between them (traspaso)?" />
            <button className="btn primary" style={{ width: "100%", marginTop: 8 }} disabled={loading || !custom.trim()}>Research it</button>
          </form>
        </div>
        <div className="card" style={{ minHeight: 260 }}>
          {!active && <div className="empty"><div className="big">Pick a topic</div>The answer shows up here.</div>}
          {loading && <div className="muted">Researching “{active.label}”…</div>}
          {error && <div className="note warn">{error}</div>}
          {!loading && text && (
            <>
              <Markdown text={text} />
              <div className="divider" />
              <button className="btn ask" onClick={() => ask(`I just read this research on “${active.label}”:\n\n${text}\n\nWhat does it mean for my portfolio specifically? Anything I should do?`)}>
                <Icon name="chat" size={15} />What does this mean for me?
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import { Icon, Markdown } from "./ui.jsx";

export default function ChatSidebar({
  messages, loading, onSend, onClear, onClose, floating,
  viewLabel, suggestions, hasStrategy,
  onApply, onSaveStrategy, extracting, extractingStrategy,
}) {
  const [input, setInput] = useState("");
  const endRef = useRef(null);
  const taRef = useRef(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages.length, loading]);
  useEffect(() => {
    const ta = taRef.current; if (!ta) return;
    ta.style.height = "auto"; ta.style.height = Math.min(160, ta.scrollHeight) + "px";
  }, [input]);

  function send(text = input) {
    const t = text.trim();
    if (!t || loading) return;
    setInput("");
    onSend(t);
  }

  const lastIdx = messages.length - 1;
  return (
    <aside className={`chat${floating ? " floating" : ""}`} aria-label="Advisor chat">
      <div className="chat-head">
        <div className="chat-title"><Icon name="chat" /> Advisor</div>
        <div className="row">
          {messages.length > 0 && <button className="btn ghost small" onClick={onClear} title="Clear the whole conversation">Clear</button>}
          <button className="x" onClick={onClose} aria-label="Hide chat" title="Hide chat">×</button>
        </div>
      </div>
      {viewLabel && (
        <div className="chat-context"><Icon name="spark" size={13} /> Sees your whole portfolio · you're on <b style={{ color: "var(--text)" }}>{viewLabel}</b></div>
      )}

      <div className="chat-scroll">
        {messages.length === 0 && !loading && (
          <div>
            <div style={{ fontWeight: 650, marginBottom: 4 }}>Ask anything about your money</div>
            <div className="muted" style={{ fontSize: 13 }}>
              The advisor sees your holdings, every purchase with its date, and your results per year. It remembers this conversation between visits.
            </div>
            {!hasStrategy && (
              <div className="note warn" style={{ marginTop: 12 }}>
                You haven't set a long-term strategy yet, so advice may vary. Start with the first suggestion below.
              </div>
            )}
          </div>
        )}

        {messages.map((m, i) => (
          <div key={i} className={`msg ${m.role}${m.error ? " error" : ""}`}>
            <div className="bubble">{m.role === "user" ? m.content : <Markdown text={m.content} />}</div>
            {m.role === "assistant" && !m.error && i === lastIdx && !loading && (
              <div className="msg-actions">
                <button className="btn small" onClick={onApply} disabled={extracting} title="Turn the amounts in this answer into portfolio changes you can review">
                  {extracting ? "Reading…" : "Apply to portfolio"}
                </button>
                <button className="btn small" onClick={onSaveStrategy} disabled={extractingStrategy} title="Summarise what we agreed into your long-term strategy">
                  {extractingStrategy ? "Saving…" : "Save as strategy"}
                </button>
              </div>
            )}
            {m.error && i === lastIdx && !loading && (
              <div className="msg-actions">
                <button className="btn small" onClick={() => onSend(null)}>Try again</button>
              </div>
            )}
          </div>
        ))}

        {loading && <div className="msg assistant"><div className="bubble typing"><span /><span /><span /></div></div>}

        {!loading && suggestions?.length > 0 && (messages.length === 0 || messages[lastIdx]?.role === "assistant") && (
          <div className="suggest">
            {messages.length > 0 && <div className="faint" style={{ fontSize: 12 }}>Ideas for this page</div>}
            {suggestions.map(s => <button key={s} onClick={() => send(s)}>{s}</button>)}
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="chat-input">
        <textarea
          ref={taRef}
          rows={1}
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
          placeholder="Ask about your portfolio…"
          disabled={loading}
        />
        <button className="btn primary" onClick={() => send()} disabled={loading || !input.trim()} aria-label="Send"><Icon name="send" size={16} /></button>
      </div>
    </aside>
  );
}

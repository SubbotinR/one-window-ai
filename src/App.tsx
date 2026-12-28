import { useCallback, useEffect, useRef, useState } from 'react';
import type { ConnectionState } from '@tensorpass/aiconnect';
import ReactMarkdown from 'react-markdown';
import { ConnectButton, useAiChat, useAiConnect } from '@tensorpass/aiconnect-react';

type Src = 'wallet' | 'web';
// Refusal codes (from the SDK's WALLET_FAILURE_CODES) that mean "this source is out of allowance".
const LIMITS: Record<string, string> = {
  account_limit: 'hit its limit', account_no_credit: 'ran out of credit', plan_budget_spent: 'spent its plan budget',
  plan_inactive: 'has no active plan', site_daily_limit: 'reached the daily limit for this site',
};
const SUGGESTIONS = ['Explain vector databases in plain words', 'Draft a polite follow-up email', 'Compare REST and GraphQL in a table'];
const SYSTEM = 'You are a concise, helpful assistant. Answer in Markdown.';
const KEY = 'oneWindow:preferred';

const srcOf = (s: ConnectionState): Src | null => (s.status === 'connected' ? (s.account ? 'web' : 'wallet') : null);
const otherOf = (s: ConnectionState): Src | null =>
  s.status === 'connected' && s.otherSource ? (s.otherSource === 'wallet' ? 'wallet' : 'web') : null;
const nameOf = (s: ConnectionState) => (s.status === 'connected' ? [s.providerName, s.model].filter(Boolean).join(' · ') : 'TensorPass free answers');

export function App() {
  const { client, state } = useAiConnect();
  const chat = useAiChat({ system: SYSTEM });
  const { turns, send, stop, busy, error, refusal, answering, free, dropFailedTurn, linkAllowed, reset } = chat;
  const [text, setText] = useState('');
  const [spent, setSpent] = useState<Partial<Record<Src, string>>>({});
  const [notices, setNotices] = useState<{ at: number; text: string }[]>([]);
  const [allSpent, setAllSpent] = useState(false);
  const [sim, setSim] = useState(false);
  const [demoHint, setDemoHint] = useState('');
  const [waiting, setWaiting] = useState<{ q: string; at: number; from: string } | null>(null);
  const asked = useRef<{ q: string; at: number; tried: Set<Src> } | null>(null);
  const labels = useRef<Record<number, string>>({});
  const turnCount = useRef(0);
  turnCount.current = turns.length;

  // Switch to the other source, remember why, and tell the user in plain words.
  const handoff = useCallback(async (from: Src, why: string, at: number) => {
    const before = nameOf(client.state);
    setSpent((p) => ({ ...p, [from]: why }));
    const next = otherOf(client.state);
    if (!next) return false;
    client.answerWith(next);
    const now = await client.settledState();
    if (now.status !== 'connected') return false;
    setNotices((n) => [...n, { at, text: `${before.split(' · ')[0]} ${why}. Continued with ${now.providerName}.` }]);
    return true;
  }, [client]);

  // Send on whichever source is active now, and record who answered.
  const go = async (question: string, at: number) => {
    const by = nameOf(client.state);
    labels.current[at] = by;
    await send(question);
  };

  const ask = async (q: string) => {
    const question = q.trim();
    if (!question || busy) return;
    setText(''); setAllSpent(false); setWaiting(null);
    const at = turnCount.current;
    const tried = new Set<Src>();
    asked.current = { q: question, at, tried };
    const from = srcOf(client.state);
    if (sim) {
      if (!from) return;
      // No backup source, but the wallet may hold another AI: the page can't pick it, so the visitor does.
      if (from === 'wallet' && !otherOf(client.state) && client.state.status === 'connected') {
        setSim(false);
        setWaiting({ q: question, at, from: client.state.providerName });
        return;
      }
      if (!otherOf(client.state)) {
        setText(question);
        setDemoHint('Add AI Wallet as a backup in the sidebar, then send again.');
        return;
      }
      setDemoHint('');
      tried.add(from);
      setSim(false);
      if (!(await handoff(from, 'hit its limit (simulated)', at))) {
        setText(question);
        setDemoHint('Could not switch to the backup source. Reconnect it and try again.');
        return;
      }
    }
    await go(question, at);
  };

  // Re-ask as soon as the wallet reports a different AI.
  useEffect(() => {
    if (!waiting || busy || state.status !== 'connected' || state.account || state.providerName === waiting.from) return;
    setWaiting(null);
    setNotices((n) => [...n, { at: waiting.at, text: `${waiting.from} hit its limit (simulated). Continued with ${state.providerName}.` }]);
    void go(waiting.q, waiting.at);
  }, [state, waiting, busy]); // eslint-disable-line react-hooks/exhaustive-deps

  // On a limit refusal: drop the failed turn, move to the other source, ask the same question once.
  useEffect(() => {
    const a = asked.current;
    if (!refusal || busy || !a || !(refusal in LIMITS)) return;
    const from = srcOf(client.state);
    if (!from || a.tried.has(from)) { setSpent((p) => (from ? { ...p, [from]: LIMITS[refusal] } : p)); setAllSpent(true); return; }
    a.tried.add(from);
    const next = otherOf(client.state);
    if (next && a.tried.has(next)) { setSpent((p) => ({ ...p, [from]: LIMITS[refusal] })); setAllSpent(true); return; }
    void (async () => {
      if (await handoff(from, LIMITS[refusal], a.at)) { dropFailedTurn(); await go(a.q, a.at); } else setAllSpent(true);
    })();
  }, [refusal, busy]); // eslint-disable-line react-hooks/exhaustive-deps

  // Apply the remembered preferred source once, when both are available.
  const applied = useRef(false);
  useEffect(() => {
    const pref = localStorage.getItem(KEY) as Src | null;
    if (!applied.current && pref && otherOf(state) && srcOf(state) !== pref) client.answerWith(pref);
    if (srcOf(state) && otherOf(state)) applied.current = true;
  }, [state, client]);

  const prefer = (s: Src) => { localStorage.setItem(KEY, s); client.answerWith(s); };
  const cur = srcOf(state), other = otherOf(state);
  const rows: { id: Src; label: string }[] = [
    { id: 'wallet', label: 'AI Wallet' },
    { id: 'web', label: state.status === 'connected' && state.account === 'tensorpass' ? 'TensorPass plan' : 'Web account' },
  ];
  const rowState = (id: Src) => (spent[id] ? 'spent' : cur === id ? 'active' : other === id ? 'ready' : 'off');
  const rowText = { spent: 'Limit reached', active: 'Answering', ready: 'Ready', off: 'Not connected' };

  return (
    <div className="shell">
      <aside className="rail">
        <h1>One window</h1>
        <p className="sub">Every AI you pay for, answering in turn.</p>
        <ol className="chain">
          {rows.map((r) => (
            <li key={r.id} className={`src ${rowState(r.id)}`}>
              <button disabled={rowState(r.id) !== 'ready'} onClick={() => prefer(r.id)}>
                <span className="dot" /> <b>{r.label}</b> <span className="st">{rowText[rowState(r.id)]}</span>
              </button>
              {rowState(r.id) === 'active' && state.status === 'connected' && <small>{nameOf(state)}</small>}
              {spent[r.id] && <small>{spent[r.id]}</small>}
            </li>
          ))}
        </ol>
        {!cur && <div className="connect"><ConnectButton />{free?.left != null && <small>{free.left} free answers left on this site</small>}</div>}
        {cur && !other && (
          <div className="connect">
            {cur === 'wallet'
              ? <button onClick={() => void client.signIn('openrouter')}>Add OpenRouter as backup</button>
              : <button onClick={() => void client.connect()}>Add AI Wallet as backup</button>}
          </div>
        )}
        <details className="dev"><summary>Demo controls</summary>
          <label><input type="checkbox" checked={sim} onChange={(e) => setSim(e.target.checked)} /> Simulate a limit on the next question</label>
          <button onClick={() => { setSpent({}); setAllSpent(false); }}>Clear limit marks</button>
          <button onClick={() => { reset(); setNotices([]); setWaiting(null); labels.current = {}; }}>New chat</button>
        </details>
      </aside>

      <main className="chat">
        <div className="log" aria-live="polite">
          {turns.length === 0 && (
            <div className="empty"><h2>Ask once. Whichever AI has room answers.</h2>
              <div className="chips">{SUGGESTIONS.map((s) => <button key={s} onClick={() => void ask(s)} disabled={!answering}>{s}</button>)}</div></div>
          )}
          {turns.map((t, i) => (
            <section key={i}>
              {notices.filter((n) => n.at === i).map((n, k) => <p key={k} className="notice">{n.text}</p>)}
              <p className="q">{t.question}</p>
              <div className="a"><ReactMarkdown components={{ a: ({ href, children }) => (href && linkAllowed(href) ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a> : <span>{children}</span>) }}>{t.answer}</ReactMarkdown></div>
              {labels.current[i] && t.answer && <small className="by">Answered by {labels.current[i]}</small>}
            </section>
          ))}
          {waiting && <p className="notice" role="status">{waiting.from} hit its limit (simulated). Open AI Wallet and switch this site to another AI. Your question “{waiting.q}” will be sent automatically.</p>}
          {demoHint && !other && <p className="notice" role="status">{demoHint}</p>}
          {error && !allSpent && <p className="err" role="alert">{error}</p>}
          {allSpent && <p className="err" role="alert">Every connected source is out of allowance. Connect another account or <button onClick={() => { setSpent({}); setAllSpent(false); }}>try again</button>.</p>}
        </div>
        {answering || busy ? (
          <form className="composer" onSubmit={(e) => { e.preventDefault(); void ask(text); }}>
            <textarea rows={2} value={text} placeholder="Ask anything" aria-label="Your question" disabled={busy}
              onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void ask(text); } }} />
            {busy ? <button type="button" onClick={stop}>Stop</button> : <button type="submit" disabled={!text.trim()}>Send</button>}
          </form>
        ) : <div className="composer"><ConnectButton /></div>}
      </main>
    </div>
  );
}

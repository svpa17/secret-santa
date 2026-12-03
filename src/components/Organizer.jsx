import { useLayoutEffect, useRef, useState } from "react";
import { buildLink, cleanName, derange, validateNames } from "../lib/santa.js";

/* global __LAN_URLS__ */
const LAN_URLS = typeof __LAN_URLS__ !== "undefined" ? __LAN_URLS__ : [];
const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]", "::1"];

let nextId = 1;
const newPlayer = (name = "") => ({ id: nextId++, name });

async function copyText(text) {
  // navigator.clipboard only works on https or localhost; fall back for plain-http LAN addresses.
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      /* fall through */
    }
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  document.execCommand("copy");
  ta.remove();
}

// The page's own address without the hash or a trailing "index.html",
// e.g. "https://name.github.io/secret-santa/" or "http://192.168.1.20:5173/".
function pageBase() {
  return window.location.origin + window.location.pathname.replace(/index\.html$/, "");
}

const isPrivateIp = (host) =>
  /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host);

function NetworkBanner({ isLocal, base, setBase }) {
  if (!isLocal) {
    // Hosted online (e.g. GitHub Pages): links work anywhere, nothing to explain.
    if (!isPrivateIp(window.location.hostname)) return null;
    return (
      <p className="network">📶 Others on this network open the site at <strong>{base}</strong></p>
    );
  }
  if (!LAN_URLS.length) {
    return (
      <p className="network warn">
        ⚠️ No network connection found. Links will only work on this PC.
      </p>
    );
  }
  return (
    <div className="network">
      <span>📶 Friends on the same Wi‑Fi can open the site at</span>
      {LAN_URLS.length > 1 ? (
        <select value={base} onChange={(e) => setBase(e.target.value)} aria-label="Network address">
          {LAN_URLS.map((u) => (
            <option key={u} value={u}>{u}</option>
          ))}
        </select>
      ) : (
        <strong>{base}</strong>
      )}
    </div>
  );
}

export default function Organizer() {
  const isLocal = LOCAL_HOSTS.includes(window.location.hostname);
  const [base, setBase] = useState(() =>
    isLocal && LAN_URLS.length ? LAN_URLS[0] : pageBase()
  );
  const [event, setEvent] = useState("");
  const [players, setPlayers] = useState(() => [newPlayer(), newPlayer(), newPlayer()]);
  const [error, setError] = useState("");
  const [links, setLinks] = useState(null); // [{ giver, url }]
  const [sent, setSent] = useState(() => new Set());
  const [copied, setCopied] = useState(null);
  const inputs = useRef(new Map());
  const resultsRef = useRef(null);

  const canShare = typeof navigator.share === "function";

  function invalidate() {
    setError("");
    setLinks(null);
    setSent(new Set());
  }

  function updatePlayer(id, name) {
    setPlayers((ps) => ps.map((p) => (p.id === id ? { ...p, name } : p)));
    invalidate();
  }

  // Focus a newly added row right after React renders it (before the next keystroke).
  const focusId = useRef(null);
  useLayoutEffect(() => {
    if (focusId.current != null) {
      inputs.current.get(focusId.current)?.focus();
      focusId.current = null;
    }
  }, [players]);

  function addPlayer() {
    const p = newPlayer();
    focusId.current = p.id;
    setPlayers((ps) => [...ps, p]);
    invalidate();
  }

  function removePlayer(id) {
    setPlayers((ps) => {
      const rest = ps.filter((p) => p.id !== id);
      return rest.length ? rest : [newPlayer()];
    });
    invalidate();
  }

  function onKeyDown(e, index) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const next = players[index + 1];
    if (next) inputs.current.get(next.id)?.focus();
    else addPlayer();
  }

  function draw() {
    const names = players.map((p) => cleanName(p.name));
    const err = validateNames(names);
    if (err) {
      setError(err);
      setLinks(null);
      return;
    }
    const ev = event.trim();
    setError("");
    setSent(new Set());
    setLinks(derange(names).map(({ giver, receiver }) => ({
      giver,
      url: buildLink(base, { event: ev, giver, receiver }),
    })));
    setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  }

  function redraw() {
    if (window.confirm("Redraw? Links you already sent will no longer match. Everyone will need their new link.")) {
      draw();
    }
  }

  const markSent = (giver) => setSent((s) => new Set(s).add(giver));

  async function onCopy(link) {
    await copyText(link.url);
    markSent(link.giver);
    setCopied(link.giver);
    setTimeout(() => setCopied((c) => (c === link.giver ? null : c)), 1500);
  }

  async function onShare(link) {
    try {
      await navigator.share({
        title: event.trim() ? `${event.trim()} — Secret Santa` : "Secret Santa",
        text: `Hi ${link.giver}! Here's your Secret Santa link 🎁 (it's just for you):`,
        url: link.url,
      });
      markSent(link.giver);
    } catch {
      /* cancelled */
    }
  }

  return (
    <>
      <header className="hero">
        <div className="hero-icon" aria-hidden="true">🎅</div>
        <h1>Secret Santa</h1>
        <p className="subtitle">Add everyone's name, make the draw, and send each person their own secret link.</p>
      </header>

      <NetworkBanner isLocal={isLocal} base={base} setBase={(b) => { setBase(b); invalidate(); }} />

      <section className="card">
        <label className="field-label" htmlFor="event-name">
          Event name <span className="muted">(optional)</span>
        </label>
        <input
          id="event-name"
          type="text"
          placeholder="e.g. Office Party 2026"
          maxLength={80}
          autoComplete="off"
          value={event}
          onChange={(e) => { setEvent(e.target.value); invalidate(); }}
        />

        <h2 className="field-label">Players</h2>
        <ol className="players">
          {players.map((p, i) => (
            <li className="player-row" key={p.id}>
              <input
                type="text"
                className="player-name"
                placeholder="Player name"
                aria-label={`Player ${i + 1} name`}
                maxLength={60}
                autoComplete="off"
                value={p.name}
                ref={(el) => (el ? inputs.current.set(p.id, el) : inputs.current.delete(p.id))}
                onChange={(e) => updatePlayer(p.id, e.target.value)}
                onKeyDown={(e) => onKeyDown(e, i)}
              />
              <button type="button" className="icon-btn" aria-label="Remove player" title="Remove" onClick={() => removePlayer(p.id)}>
                ✕
              </button>
            </li>
          ))}
        </ol>
        <button type="button" className="btn ghost" onClick={() => addPlayer()}>+ Add player</button>

        <p className="error" role="alert" aria-live="polite">{error}</p>
        <button type="button" className="btn primary big" onClick={draw}>🎲 Draw names</button>
      </section>

      {links && (
        <section className="card" ref={resultsRef}>
          <h2>Your links are ready</h2>
          <p className="warning">
            ⚠️ Send each link <strong>only to that person</strong>. Opening someone else's link reveals their match.
          </p>
          <ul className="links">
            {links.map((link) => (
              <li className={`link-row${sent.has(link.giver) ? " sent" : ""}`} key={link.giver}>
                <span className="link-name">{link.giver}</span>
                <input type="text" className="link-url" readOnly value={link.url} onFocus={(e) => e.target.select()} aria-label={`Link for ${link.giver}`} />
                <div className="link-actions">
                  <button type="button" className="btn small" onClick={() => onCopy(link)}>
                    {copied === link.giver ? "Copied!" : "Copy"}
                  </button>
                  {canShare && (
                    <button type="button" className="btn small" onClick={() => onShare(link)}>Share</button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <p className="muted small">
            Links aren't saved anywhere. If you reload this page, you'll need to draw again and send new links.
            Keep this PC on and the server running until everyone has opened their link.
          </p>
          <button type="button" className="btn ghost" onClick={redraw}>↻ Redraw</button>
        </section>
      )}
    </>
  );
}

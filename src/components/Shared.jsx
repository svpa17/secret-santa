import { useState } from "react";

export function Hero({ icon = "🎅", title = "Secret Santa", subtitle }) {
  return (
    <header className="hero">
      <div className="hero-icon" aria-hidden="true">{icon}</div>
      <h1>{title}</h1>
      {subtitle && <p className="subtitle">{subtitle}</p>}
    </header>
  );
}

/** "Tap to reveal" card showing who `name` is gifting to. */
export function RevealCard({ name, receiver }) {
  const [revealed, setRevealed] = useState(false);
  return (
    <section className="card center">
      <div className="hero-icon" aria-hidden="true">🎁</div>
      <p className="event">The names are drawn!</p>
      <h1>Hi {name}!</h1>
      {!revealed ? (
        <button type="button" className="btn primary big" onClick={() => setRevealed(true)}>
          Tap to reveal who you're gifting to
        </button>
      ) : (
        <div className="reveal-result pop">
          <p className="muted">You're the Secret Santa for</p>
          <p className="receiver">{receiver}</p>
          <p className="muted small">🤫 Keep it secret!</p>
        </div>
      )}
    </section>
  );
}

/** Live list of joined players. `onRemove` adds a ✕ button per player (owner only). */
export function PlayerChips({ players, meUid, onRemove }) {
  if (!players.length) return <p className="muted center">No one has joined yet.</p>;
  return (
    <ul className="chips">
      {players.map((p) => (
        <li key={p.uid} className={`chip pop${p.uid === meUid ? " me" : ""}`}>
          <span>{p.name}{p.uid === meUid ? " (you)" : ""}</span>
          {onRemove && (
            <button type="button" className="chip-x" aria-label={`Remove ${p.name}`} title="Remove" onClick={() => onRemove(p)}>
              ✕
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

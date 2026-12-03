import { useEffect, useMemo, useRef, useState } from "react";
import { diceFaces, randomInt } from "../lib/santa.js";

export function Hero({ icon = "🎅", title = "Secret Santa", subtitle }) {
  return (
    <header className="hero">
      <div className="hero-icon" aria-hidden="true">{icon}</div>
      <h1>{title}</h1>
      {subtitle && <p className="subtitle">{subtitle}</p>}
    </header>
  );
}

// Cube rotation (x, y in degrees) that brings each face to the front.
// Face order matches the CSS classes face-0 … face-5: front, back, right, left, top, bottom.
const FACE_ROTATION = [
  [0, 0], [0, 180], [0, -90], [0, 90], [-90, 0], [90, 0],
];

const labelSize = (s) => ([...s].length <= 6 ? "lg" : [...s].length <= 12 ? "md" : "sm");

/**
 * "Roll the dice" reveal: a 3D die with player names on its faces tumbles in place
 * and lands on `receiver`. `candidates` = names that may appear on the other faces.
 */
export function RevealCard({ name, receiver, candidates = [], onLanded, closingIn = null }) {
  const faces = useMemo(() => diceFaces(receiver, candidates), [receiver, candidates.join("\u0000")]);
  const [phase, setPhase] = useState("idle"); // idle → rolling → landed
  const [rotation, setRotation] = useState({ x: -20, y: 25 });
  const landedTimer = useRef(null);
  const onLandedRef = useRef(onLanded);
  onLandedRef.current = onLanded;

  useEffect(() => () => clearTimeout(landedTimer.current), []);
  useEffect(() => {
    if (phase === "landed") onLandedRef.current?.();
  }, [phase]);

  function roll() {
    if (phase !== "idle") return;
    const [fx, fy] = FACE_ROTATION[faces.target];
    // Several full turns on both axes, then settle exactly on the target face.
    const spinsX = 3 + randomInt(2);
    const spinsY = 3 + randomInt(2);
    setRotation({ x: fx + 360 * spinsX, y: fy + 360 * spinsY });
    setPhase("rolling");
    // Fallback in case transitionend doesn't fire (e.g. reduced motion).
    landedTimer.current = setTimeout(() => setPhase("landed"), 3200);
  }

  function onTransitionEnd(e) {
    if (e.propertyName !== "transform" || phase !== "rolling") return;
    clearTimeout(landedTimer.current);
    setPhase("landed");
  }

  return (
    <section className="card center">
      <p className="event">The names are drawn!</p>
      <h1>Hi {name}!</h1>
      <p className="muted">{phase === "idle" ? "Roll the dice to find out who you're gifting to." : phase === "rolling" ? "Rolling…" : " "}</p>

      <div className={`dice-scene ${phase}`}>
        <div className="dice-hop">
          <div
            className="dice"
            style={{ transform: `rotateX(${rotation.x}deg) rotateY(${rotation.y}deg)` }}
            onTransitionEnd={onTransitionEnd}
          >
            {faces.labels.map((label, i) => (
              <div
                key={i}
                className={`face face-${i} size-${labelSize(label)}${phase === "landed" && i === faces.target ? " winner" : ""}`}
                aria-hidden="true"
              >
                <span>{label}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="dice-shadow" />
      </div>

      {phase === "idle" && (
        <button type="button" className="btn primary big" onClick={roll}>
          🎲 Roll the dice
        </button>
      )}
      {phase === "landed" && (
        <div className="reveal-result pop" role="status">
          <p className="muted">You're the Secret Santa for</p>
          <p className="receiver">{receiver}</p>
          <p className="muted small">🤫 Keep it secret!</p>
          {closingIn != null && (
            <p className="muted small">Everyone has seen their match. This room erases itself in {closingIn}s.</p>
          )}
        </div>
      )}
    </section>
  );
}

// ---------- Result kept on this device after the room is erased ----------

const lastMatchKey = (uid) => `secret-santa:last-match:${uid}`;

export function saveLastMatch(uid, name, receiver) {
  try {
    localStorage.setItem(lastMatchKey(uid), JSON.stringify({ name, receiver, at: Date.now() }));
  } catch {
    /* private mode etc. */
  }
}

export function loadLastMatch(uid) {
  try {
    return JSON.parse(localStorage.getItem(lastMatchKey(uid)) || "null");
  } catch {
    return null;
  }
}

/** Shown after the room was erased: this device's own saved result. */
export function LastMatchCard({ match }) {
  return (
    <section className="card center">
      <div className="hero-icon" aria-hidden="true">🎁</div>
      <p className="event">Your last Secret Santa</p>
      <h1>Hi {match.name}!</h1>
      <p className="muted">You're the Secret Santa for</p>
      <p className="receiver">{match.receiver}</p>
      <p className="muted small">The room has been erased. Only this phone remembers your match. 🤫</p>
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

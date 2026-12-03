import { useEffect, useMemo, useState } from "react";
import { decodeAssignment } from "../lib/santa.js";

export default function Reveal({ token }) {
  const data = useMemo(() => decodeAssignment(token), [token]);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    document.title = data?.event ? `${data.event} — Secret Santa` : "Secret Santa";
  }, [data]);

  if (!data) {
    return (
      <section className="card center reveal-wrap">
        <div className="hero-icon" aria-hidden="true">🤔</div>
        <h1>This link doesn't work</h1>
        <p>It may have been copied incompletely. Ask your organizer to send it again.</p>
      </section>
    );
  }

  return (
    <section className="card center reveal-wrap">
      <div className="hero-icon" aria-hidden="true">🎁</div>
      <p className="event">{data.event || "Secret Santa"}</p>
      <h1>Hi {data.giver}!</h1>
      {!revealed ? (
        <button type="button" className="btn primary big" onClick={() => setRevealed(true)}>
          Tap to reveal who you're gifting to
        </button>
      ) : (
        <div className="reveal-result pop">
          <p className="muted">You're the Secret Santa for</p>
          <p className="receiver">{data.receiver}</p>
          <p className="muted small">🤫 Keep it secret!</p>
        </div>
      )}
    </section>
  );
}

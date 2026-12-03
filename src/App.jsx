import { useEffect, useState } from "react";
import { ensureUser, isConfigured } from "./lib/firebase.js";
import Host from "./components/Host.jsx";
import Player from "./components/Player.jsx";

// "#/host" → organizer screen. Anything else → player screen.
const isHostRoute = () => window.location.hash.replace(/^#\/?/, "") === "host";

export default function App() {
  const [host, setHost] = useState(isHostRoute);
  const [uid, setUid] = useState(null);
  const [authError, setAuthError] = useState(null);

  useEffect(() => {
    const onHash = () => setHost(isHostRoute());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    if (!isConfigured) return;
    ensureUser().then(setUid, setAuthError);
  }, []);

  let body;
  if (!isConfigured) {
    body = (
      <section className="card center">
        <div className="hero-icon" aria-hidden="true">🛠️</div>
        <h1>Almost ready</h1>
        <p>This site isn't connected to its Firebase database yet. Paste your Firebase config into <code>src/firebase-config.js</code>.</p>
      </section>
    );
  } else if (authError) {
    body = (
      <section className="card center">
        <div className="hero-icon" aria-hidden="true">📡</div>
        <h1>Can't connect</h1>
        <p>Check your internet connection and reload the page.</p>
        <p className="muted small">{String(authError.code || authError.message || authError)}</p>
      </section>
    );
  } else if (!uid) {
    body = <p className="center muted loading">Connecting…</p>;
  } else {
    body = host ? <Host uid={uid} /> : <Player uid={uid} />;
  }

  return <main className="container">{body}</main>;
}

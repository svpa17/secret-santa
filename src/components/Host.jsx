import { useMemo, useState } from "react";
import {
  AUTO_CLOSE_SECONDS, endRoom, isPermissionError, isRoomExpired, joinRoom, markRevealed, newRound, openRoom,
  removePlayer, startDraw, useAutoClose, useDbValue,
} from "../lib/firebase.js";
import { checkNewName, cleanName, MAX_NAME, MIN_PLAYERS, playerList } from "../lib/santa.js";
import {
  Hero, LastMatchCard, loadLastMatch, PlayerChips, RevealCard, saveLastMatch,
} from "./Shared.jsx";

// Address players should open: this page without "#/host".
const playerUrl = () => window.location.origin + window.location.pathname.replace(/index\.html$/, "");

export default function Host({ uid }) {
  const room = useDbValue("room");
  const isOwner = room.value?.ownerUid === uid;
  const secret = useDbValue(isOwner ? "roomSecret" : null);
  const playersDb = useDbValue(isOwner ? "players" : null);
  const players = useMemo(() => playerList(playersDb.value), [playersDb.value]);
  const started = room.value?.status === "started";
  const meAsPlayer = players.find((p) => p.uid === uid);
  const myMatch = useDbValue(isOwner && started && meAsPlayer ? `assignments/${uid}` : null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const closingIn = useAutoClose(room.value);

  async function run(action, failMsg) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (ex) {
      setError(isPermissionError(ex) ? "Not allowed. Another room may have been opened by someone else." : failMsg);
    } finally {
      setBusy(false);
    }
  }

  if (room.loading) return <p className="center muted loading">Loading…</p>;

  if (!room.value || (!isOwner && isRoomExpired(room.value))) {
    const last = loadLastMatch(uid);
    return (
      <>
        <OpenRoomForm uid={uid} />
        {last && <LastMatchCard match={last} />}
      </>
    );
  }

  if (!isOwner) {
    return (
      <>
        <Hero title="Organizer" />
        <section className="card center">
          <p>Someone else is already running a room. Only one room can be open at a time.</p>
          <p className="muted small">It closes automatically 24 hours after it was opened.</p>
        </section>
      </>
    );
  }

  const code = secret.value?.code || "";
  const codeDisplay = secret.value?.display || code || "…";
  const canStart = players.length >= MIN_PLAYERS;
  const revealedCount = room.value.revealedCount || 0;
  const playerCount = room.value.playerCount || players.length;

  return (
    <>
      <Hero title="Organizer" subtitle={started ? "Names drawn! Everyone sees their match on their own screen." : "Players join on their phones. Start when everyone is in."} />

      {started && (
        <section className="card center reveal-progress" role="status">
          <p className="progress-count">🎲 {revealedCount} / {playerCount} have rolled their dice</p>
          <div className="progress-bar" aria-hidden="true">
            <div style={{ width: `${Math.min(100, (100 * revealedCount) / Math.max(1, playerCount))}%` }} />
          </div>
          <p className="muted small">
            {closingIn != null
              ? `Everyone has seen their match! This room erases itself in ${closingIn}s.`
              : `When everyone has rolled, the room erases itself after ${AUTO_CLOSE_SECONDS} seconds.`}
          </p>
        </section>
      )}

      <section className="card center">
        <p className="muted small">Players go to</p>
        <p className="join-url">{playerUrl()}</p>
        <p className="muted small">and enter the join code</p>
        <p className="join-code">{codeDisplay}</p>
      </section>

      <section className="card">
        <h2>Players ({players.length})</h2>
        <PlayerChips
          players={players}
          meUid={uid}
          onRemove={started ? null : (p) => {
            if (window.confirm(`Remove ${p.name} from the room?`)) run(() => removePlayer(p.uid), "Couldn't remove that player.");
          }}
        />
        {!started && !meAsPlayer && <HostJoin uid={uid} code={code} takenNames={players.map((p) => p.name)} />}
        <p className="error" role="alert" aria-live="polite">{error}</p>

        {!started ? (
          <>
            <button
              type="button"
              className="btn primary big"
              disabled={!canStart || busy}
              onClick={() => run(() => startDraw(players), "Couldn't start the shuffle. Try again.")}
            >
              🎲 Start shuffling
            </button>
            {!canStart && <p className="muted small center">You need at least {MIN_PLAYERS} players.</p>}
          </>
        ) : (
          <button
            type="button"
            className="btn ghost"
            disabled={busy}
            onClick={() => {
              if (window.confirm("Start a new round with the same players? Everyone gets a new match.")) {
                run(newRound, "Couldn't reset the round.");
              }
            }}
          >
            ↻ New round
          </button>
        )}
        <button
          type="button"
          className="btn ghost danger"
          disabled={busy}
          onClick={() => {
            if (window.confirm("End the room? All players and matches are deleted.")) run(endRoom, "Couldn't end the room.");
          }}
        >
          End room
        </button>
      </section>

      {started && meAsPlayer && myMatch.value && (
        <RevealCard
          name={meAsPlayer.name}
          receiver={myMatch.value.receiver}
          candidates={players.filter((p) => p.uid !== uid).map((p) => p.name)}
          closingIn={closingIn}
          onLanded={() => {
            saveLastMatch(uid, meAsPlayer.name, myMatch.value.receiver);
            markRevealed(uid);
          }}
        />
      )}
    </>
  );
}

function OpenRoomForm({ uid }) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (code.trim().length < 3) return setError("Pick a join code of at least 3 characters.");
    if (name.trim()) {
      const err = checkNewName(name, []);
      if (err) return setError(err);
    }
    setBusy(true);
    setError("");
    try {
      await openRoom(uid, code, cleanName(name));
    } catch (ex) {
      setError(isPermissionError(ex) ? "Someone else just opened a room." : "Couldn't open the room. Check your connection.");
      setBusy(false);
    }
  }

  return (
    <>
      <Hero title="Organizer" subtitle="Open a room, then players join on their phones with your code." />
      <form className="card" onSubmit={submit}>
        <label className="field-label" htmlFor="room-code">Join code</label>
        <input id="room-code" type="text" autoComplete="off" autoCapitalize="none" maxLength={30} value={code} onChange={(e) => setCode(e.target.value)} />
        <p className="muted small hint">Players must type exactly this (capital letters don't matter).</p>
        <label className="field-label" htmlFor="host-name">Your name <span className="muted">(to play too, optional)</span></label>
        <input id="host-name" type="text" autoComplete="given-name" maxLength={MAX_NAME} value={name} onChange={(e) => setName(e.target.value)} />
        <p className="error" role="alert" aria-live="polite">{error}</p>
        <button type="submit" className="btn primary big" disabled={busy}>{busy ? "Opening…" : "Open room"}</button>
      </form>
    </>
  );
}

function HostJoin({ uid, code, takenNames }) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    const err = checkNewName(name, takenNames);
    if (err) return setError(err);
    try {
      await joinRoom(uid, cleanName(name), code);
    } catch {
      setError("Couldn't add you. Try again.");
    }
  }

  return (
    <form className="host-join" onSubmit={submit}>
      <input type="text" placeholder="Your name, to play too" aria-label="Your name" maxLength={MAX_NAME} value={name} onChange={(e) => setName(e.target.value)} />
      <button type="submit" className="btn small">Join</button>
      {error && <p className="error">{error}</p>}
    </form>
  );
}

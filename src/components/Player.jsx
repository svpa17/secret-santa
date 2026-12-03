import { useMemo, useState } from "react";
import {
  isPermissionError, joinRoom, markRevealed, removePlayer, useAutoClose, useDbValue,
} from "../lib/firebase.js";
import { checkNewName, cleanName, MAX_NAME, playerList } from "../lib/santa.js";
import {
  Hero, LastMatchCard, loadLastMatch, PlayerChips, RevealCard, saveLastMatch,
} from "./Shared.jsx";

export default function Player({ uid }) {
  // Form state lives here (not in JoinForm) so it survives re-renders while a join is checked.
  const [form, setForm] = useState({ code: "", name: "", error: "", busy: false });
  const room = useDbValue("room");
  const playersDb = useDbValue("players");
  const players = useMemo(() => playerList(playersDb.value), [playersDb.value]);
  const me = players.find((p) => p.uid === uid);
  const started = room.value?.status === "started";
  const assignment = useDbValue(me && started ? `assignments/${uid}` : null);
  const closingIn = useAutoClose(room.value);

  if (room.loading || playersDb.loading) return <p className="center muted loading">Loading…</p>;

  if (!room.value) {
    const last = loadLastMatch(uid);
    if (last) return <LastMatchCard match={last} />;
    return (
      <>
        <Hero subtitle="Waiting for the organizer to open a room." />
        <section className="card center">
          <div className="spinner" aria-hidden="true" />
          <p>No room is open right now. This page updates by itself as soon as one opens.</p>
        </section>
      </>
    );
  }

  // Firebase shows our own write immediately, before the server has checked the join code.
  // Keep showing the form until the server answers.
  if (!me || form.busy) {
    if (started && !form.busy) {
      return (
        <>
          <Hero />
          <section className="card center">
            <p>The names have already been drawn for this room, so it's too late to join. Ask the organizer to start a new round.</p>
          </section>
        </>
      );
    }
    return (
      <JoinForm
        uid={uid}
        form={form}
        setForm={setForm}
        takenNames={players.filter((p) => p.uid !== uid).map((p) => p.name)}
      />
    );
  }

  if (started) {
    if (assignment.loading) return <p className="center muted loading">Loading your match…</p>;
    if (!assignment.value) {
      return (
        <section className="card center">
          <p>The draw happened without you. Ask the organizer to start a new round.</p>
        </section>
      );
    }
    const { receiver } = assignment.value;
    return (
      <RevealCard
        name={me.name}
        receiver={receiver}
        candidates={players.filter((p) => p.uid !== uid).map((p) => p.name)}
        closingIn={closingIn}
        onLanded={() => {
          saveLastMatch(uid, me.name, receiver);
          markRevealed(uid);
        }}
      />
    );
  }

  return (
    <>
      <Hero icon="🎄" title={`You're in, ${me.name}!`} subtitle="Waiting for the organizer to start the shuffle…" />
      <section className="card">
        <h2>Players ({players.length})</h2>
        <PlayerChips players={players} meUid={uid} />
        <div className="spinner small-spinner" aria-hidden="true" />
        <button type="button" className="btn ghost" onClick={() => removePlayer(uid)}>Leave</button>
      </section>
    </>
  );
}

function JoinForm({ uid, form, setForm, takenNames }) {
  const { code, name, error, busy } = form;
  const patch = (p) => setForm((f) => ({ ...f, ...p }));
  const setCode = (v) => patch({ code: v });
  const setName = (v) => patch({ name: v });

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    if (!code.trim()) return patch({ error: "Please enter the join code." });
    const err = checkNewName(name, takenNames);
    if (err) return patch({ error: err });
    patch({ busy: true, error: "" });
    try {
      await joinRoom(uid, cleanName(name), code);
      patch({ busy: false });
    } catch (ex) {
      patch({
        busy: false,
        error: isPermissionError(ex)
          ? "That join code isn't right. Check it with the organizer."
          : "Couldn't join. Check your connection and try again.",
      });
    }
  }

  return (
    <>
      <Hero subtitle="Enter the join code from the organizer and your name." />
      <form className="card" onSubmit={submit}>
        <label className="field-label" htmlFor="code">Join code</label>
        <input id="code" type="text" autoComplete="off" autoCapitalize="none" value={code} onChange={(e) => setCode(e.target.value)} />
        <label className="field-label" htmlFor="name">Your name</label>
        <input id="name" type="text" autoComplete="given-name" maxLength={MAX_NAME} value={name} onChange={(e) => setName(e.target.value)} />
        <p className="error" role="alert" aria-live="polite">{error}</p>
        <button type="submit" className="btn primary big" disabled={busy}>{busy ? "Joining…" : "Join"}</button>
      </form>
    </>
  );
}

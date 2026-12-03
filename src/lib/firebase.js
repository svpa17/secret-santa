import { useEffect, useState } from "react";
import { initializeApp } from "firebase/app";
import {
  getAuth, inMemoryPersistence, onAuthStateChanged, setPersistence, signInAnonymously,
} from "firebase/auth";
import { get, getDatabase, onValue, ref, serverTimestamp, update } from "firebase/database";
import { firebaseConfig } from "../firebase-config.js";
import { derange, normalizeCode } from "./santa.js";

export const isConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.databaseURL);

let auth = null;
let db = null;
if (isConfigured) {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getDatabase(app);
}

/**
 * Every device signs in anonymously and keeps that identity, so a player who
 * closes the tab and comes back is still the same player.
 * Add ?fresh to the URL to get a throwaway identity (handy for testing several players in one browser).
 */
let userPromise = null;
export function ensureUser() {
  // Only ever sign in once per page, even if called twice (React StrictMode does that in dev).
  userPromise ??= (async () => {
    if (new URLSearchParams(window.location.search).has("fresh")) {
      await setPersistence(auth, inMemoryPersistence);
    }
    await new Promise((resolve) => {
      const stop = onAuthStateChanged(auth, () => {
        stop();
        resolve();
      });
    });
    if (auth.currentUser) return auth.currentUser.uid;
    const cred = await signInAnonymously(auth);
    return cred.user.uid;
  })();
  return userPromise;
}

/** Live value at a database path. `path` null → nothing is read. */
export function useDbValue(path) {
  const [state, setState] = useState({ loading: Boolean(path), value: null, error: null });
  useEffect(() => {
    if (!path) {
      setState({ loading: false, value: null, error: null });
      return undefined;
    }
    setState((s) => ({ ...s, loading: true }));
    return onValue(
      ref(db, path),
      (snap) => setState({ loading: false, value: snap.val(), error: null }),
      (error) => setState({ loading: false, value: null, error })
    );
  }, [path]);
  return state;
}

export const isPermissionError = (e) => /permission/i.test(String(e?.code || e?.message || e));

const ROOM_TTL_MS = 24 * 60 * 60 * 1000;
export const isRoomExpired = (room) => Boolean(room?.createdAt) && room.createdAt < Date.now() - ROOM_TTL_MS;

// ---------- Actions ----------
// Data layout (one room at a time):
//   room          { ownerUid, status: "lobby" | "started", createdAt,
//                   playerCount, revealedCount }                         readable by everyone
//   roomSecret    { code, display }                                      owner only
//   players/uid   { name, joinedAt }                                     readable by everyone
//   joinCodes/uid "code"                                                 write-only, checked by the rules
//   assignments/uid { receiver }                                         only that player can read it
//   revealed/uid  true                                                   set once when that player rolls the dice
//
// When revealedCount reaches playerCount, anyone may delete the whole room (see database.rules.json).

const ALL_ROOM_DATA = {
  room: null, roomSecret: null, players: null, joinCodes: null, assignments: null, revealed: null,
};

/** Seconds a finished room stays open after the last player has seen their match. */
export const AUTO_CLOSE_SECONDS = 20;

export const isEveryoneRevealed = (room) =>
  room?.status === "started" && room.playerCount > 0 && (room.revealedCount || 0) >= room.playerCount;

export async function openRoom(uid, code, hostName) {
  const c = normalizeCode(code);
  await update(ref(db), {
    room: { ownerUid: uid, status: "lobby", createdAt: serverTimestamp() },
    roomSecret: { code: c, display: code.trim() },
  });
  // Clear anything left over from an earlier room.
  await update(ref(db), { players: null, joinCodes: null, assignments: null, revealed: null });
  if (hostName) await joinRoom(uid, hostName, c);
}

export function joinRoom(uid, name, code) {
  return update(ref(db), {
    [`players/${uid}`]: { name, joinedAt: serverTimestamp() },
    [`joinCodes/${uid}`]: normalizeCode(code),
  });
}

export function removePlayer(uid) {
  return update(ref(db), { [`players/${uid}`]: null, [`joinCodes/${uid}`]: null });
}

/** Owner only: shuffle and give every player their match in one atomic write. */
export function startDraw(players) {
  const byUid = Object.fromEntries(players.map((p) => [p.uid, p.name]));
  const updates = {
    "room/status": "started",
    "room/startedAt": serverTimestamp(),
    "room/playerCount": players.length,
    "room/revealedCount": 0,
    revealed: null,
  };
  for (const { giver, receiver } of derange(players.map((p) => p.uid))) {
    updates[`assignments/${giver}`] = { receiver: byUid[receiver] };
  }
  return update(ref(db), updates);
}

export function newRound() {
  return update(ref(db), {
    assignments: null,
    revealed: null,
    "room/status": "lobby",
    "room/startedAt": null,
    "room/playerCount": null,
    "room/revealedCount": null,
  });
}

export function endRoom() {
  return update(ref(db), ALL_ROOM_DATA);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Called when this player's dice has landed. Marks them as revealed (once) and bumps
 * room/revealedCount by one. If two players finish at the same moment, one write is
 * rejected by the rules (count changed under it) and simply retries.
 */
export async function markRevealed(uid) {
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      const [mine, count] = await Promise.all([
        get(ref(db, `revealed/${uid}`)),
        get(ref(db, "room/revealedCount")),
      ]);
      if (mine.val() === true) return;
      await update(ref(db), {
        [`revealed/${uid}`]: true,
        "room/revealedCount": (count.val() || 0) + 1,
      });
      return;
    } catch (e) {
      if (!isPermissionError(e)) return;
      await sleep(150 + Math.random() * 450);
    }
  }
}

/** Deletes a room where everyone has seen their match. Allowed for anyone by the rules. */
export async function closeFinishedRoom() {
  try {
    await update(ref(db), ALL_ROOM_DATA);
  } catch {
    // Someone else already closed it (or a new round started). Nothing to do.
  }
}

/**
 * While `room` shows that everyone has revealed, counts down and then deletes the room.
 * Every open screen runs this; whichever finishes first does the delete.
 * Returns the seconds left, or null when no countdown is running.
 */
export function useAutoClose(room) {
  const done = isEveryoneRevealed(room);
  const [left, setLeft] = useState(null);
  useEffect(() => {
    if (!done) {
      setLeft(null);
      return undefined;
    }
    const endAt = Date.now() + AUTO_CLOSE_SECONDS * 1000;
    setLeft(AUTO_CLOSE_SECONDS);
    const tick = setInterval(() => {
      const s = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) {
        clearInterval(tick);
        closeFinishedRoom();
      }
    }, 250);
    return () => clearInterval(tick);
  }, [done]);
  return left;
}

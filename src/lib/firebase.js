import { useEffect, useState } from "react";
import { initializeApp } from "firebase/app";
import {
  getAuth, inMemoryPersistence, onAuthStateChanged, setPersistence, signInAnonymously,
} from "firebase/auth";
import { getDatabase, onValue, ref, serverTimestamp, update } from "firebase/database";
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
//   room          { ownerUid, status: "lobby" | "started", createdAt }   readable by everyone
//   roomSecret    { code, display }                                      owner only
//   players/uid   { name, joinedAt }                                     readable by everyone
//   joinCodes/uid "code"                                                 write-only, checked by the rules
//   assignments/uid { receiver }                                         only that player can read it

export async function openRoom(uid, code, hostName) {
  const c = normalizeCode(code);
  await update(ref(db), {
    room: { ownerUid: uid, status: "lobby", createdAt: serverTimestamp() },
    roomSecret: { code: c, display: code.trim() },
  });
  // Clear anything left over from an earlier room.
  await update(ref(db), { players: null, joinCodes: null, assignments: null });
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
  const updates = { "room/status": "started", "room/startedAt": serverTimestamp() };
  for (const { giver, receiver } of derange(players.map((p) => p.uid))) {
    updates[`assignments/${giver}`] = { receiver: byUid[receiver] };
  }
  return update(ref(db), updates);
}

export function newRound() {
  return update(ref(db), { assignments: null, "room/status": "lobby", "room/startedAt": null });
}

export function endRoom() {
  return update(ref(db), {
    room: null, roomSecret: null, players: null, joinCodes: null, assignments: null,
  });
}

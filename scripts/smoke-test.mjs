// End-to-end check against the REAL Firebase database: node scripts/smoke-test.mjs
// Simulates a host and several players, checks that the security rules block cheating,
// then ends the room. Don't run it while a real game is in progress (it fails if a room is open).
import { initializeApp } from "firebase/app";
import { getAuth, signInAnonymously } from "firebase/auth";
import { get, getDatabase, ref, serverTimestamp, update } from "firebase/database";
import { firebaseConfig } from "../src/firebase-config.js";
import { derange } from "../src/lib/santa.js";

let n = 0;
async function makeUser(label) {
  const app = initializeApp(firebaseConfig, `${label}-${n++}`);
  const cred = await signInAnonymously(getAuth(app));
  return { label, uid: cred.user.uid, db: getDatabase(app) };
}

let passed = 0;
let failed = 0;
const ok = (msg) => { passed++; console.log("ok   -", msg); };
const bad = (msg, e) => { failed++; console.log("FAIL -", msg, e ? `(${e.message || e})` : ""); };

async function expectAllowed(msg, fn) {
  try { const r = await fn(); ok(msg); return r; } catch (e) { bad(msg, e); return undefined; }
}
async function expectDenied(msg, fn) {
  try { await fn(); bad(`${msg} — was ALLOWED`); } catch (e) {
    if (/permission/i.test(e.message)) ok(msg); else bad(msg, e);
  }
}

const CODE = "smoke-test-code";
const join = (u, name, code = CODE) =>
  update(ref(u.db), { [`players/${u.uid}`]: { name, joinedAt: serverTimestamp() }, [`joinCodes/${u.uid}`]: code });

const host = await makeUser("host");
const ana = await makeUser("ana");
const ben = await makeUser("ben");
const cat = await makeUser("cat");
const late = await makeUser("late");
const outsider = await makeUser("outsider");

const existing = (await get(ref(host.db, "room"))).val();
if (existing) {
  console.log("A room is already open. Not touching it. End it from #/host first.");
  process.exit(1);
}

// --- Lobby ---
await expectAllowed("host opens a room", () => update(ref(host.db), {
  room: { ownerUid: host.uid, status: "lobby", createdAt: serverTimestamp() },
  roomSecret: { code: CODE },
}));
await expectAllowed("host clears old data", () => update(ref(host.db), { players: null, joinCodes: null, assignments: null }));
await expectDenied("outsider can't take over an open room", () => update(ref(outsider.db), {
  room: { ownerUid: outsider.uid, status: "lobby", createdAt: serverTimestamp() },
}));
await expectDenied("player can't read the join code", () => get(ref(ana.db, "roomSecret")));
await expectDenied("wrong join code is rejected", () => join(outsider, "Mallory", "wrong-code"));
await expectAllowed("host joins as a player", () => join(host, "Host"));
await expectAllowed("Ana joins with the right code", () => join(ana, "Ana"));
await expectAllowed("Ben joins", () => join(ben, "Ben"));
await expectAllowed("Cat joins", () => join(cat, "Cat"));
await expectDenied("Ben can't kick Ana", () => update(ref(ben.db), { [`players/${ana.uid}`]: null }));
await expectDenied("Ben can't rename Ana", () => update(ref(ben.db), { [`players/${ana.uid}/name`]: "Hacked" }));
await expectDenied("Ben can't start the draw", () => update(ref(ben.db), { "room/status": "started" }));
await expectDenied("Ben can't write assignments", () => update(ref(ben.db), { [`assignments/${ben.uid}`]: { receiver: "Ana" } }));

const players = await expectAllowed("everyone can see the player list", async () => (await get(ref(ana.db, "players"))).val());
const names = Object.values(players || {}).map((p) => p.name).sort();
names.join() === "Ana,Ben,Cat,Host" ? ok("player list is Ana, Ben, Cat, Host") : bad(`player list was ${names}`);

// --- Draw ---
const uids = [host, ana, ben, cat].map((u) => u.uid);
const nameOf = Object.fromEntries(Object.entries(players || {}).map(([uid, p]) => [uid, p.name]));
const updates = {
  "room/status": "started", "room/startedAt": serverTimestamp(), "room/playerCount": 4, "room/revealedCount": 0,
};
for (const { giver, receiver } of derange(uids)) updates[`assignments/${giver}`] = { receiver: nameOf[receiver] };
await expectAllowed("host starts the shuffle", () => update(ref(host.db), updates));

const got = {};
for (const u of [host, ana, ben, cat]) {
  const v = await expectAllowed(`${u.label} reads their own match`, async () => (await get(ref(u.db, `assignments/${u.uid}`))).val());
  got[nameOf[u.uid]] = v?.receiver;
}
const receivers = Object.values(got);
const valid = receivers.length === 4 && new Set(receivers).size === 4 && Object.entries(got).every(([g, r]) => r && g !== r);
valid ? ok(`matches are a valid draw (nobody has themselves, everyone once)`) : bad(`bad draw: ${JSON.stringify(got)}`);

await expectDenied("Ana can't read Ben's match", () => get(ref(ana.db, `assignments/${ben.uid}`)));
await expectDenied("Ana can't list all matches", () => get(ref(ana.db, "assignments")));
await expectDenied("host can't list all matches either", () => get(ref(host.db, "assignments")));
await expectDenied("nobody can join after the shuffle", () => join(late, "Late"));

// --- Reveal tracking & auto-close ---
const ALL = { room: null, roomSecret: null, players: null, joinCodes: null, assignments: null, revealed: null };
const count = async (u) => (await get(ref(u.db, "room/revealedCount"))).val() || 0;
const reveal = async (u) => update(ref(u.db), { [`revealed/${u.uid}`]: true, "room/revealedCount": (await count(u)) + 1 });
// Same as the app's markRevealed: retry when someone else bumped the count first.
async function revealWithRetry(u) {
  for (let i = 0; i < 8; i++) {
    try { await reveal(u); return; } catch (e) {
      if (!/permission/i.test(e.message)) throw e;
      await new Promise((r) => setTimeout(r, 150 + Math.random() * 450));
    }
  }
  throw new Error("gave up after retries");
}

await expectDenied("Ana can't end the room before everyone revealed", () => update(ref(ana.db), ALL));
await expectDenied("Ben can't mark revealed without bumping the count", () => update(ref(ben.db), { [`revealed/${ben.uid}`]: true }));
await expectDenied("Ben can't bump the count by 2", () => update(ref(ben.db), { [`revealed/${ben.uid}`]: true, "room/revealedCount": 2 }));
await expectDenied("outsider (not a player) can't bump the count", () => update(ref(outsider.db), { [`revealed/${outsider.uid}`]: true, "room/revealedCount": 1 }));
await expectAllowed("Ana reveals", () => reveal(ana));
await expectDenied("Ana can't reveal twice", () => reveal(ana));
await expectDenied("Ben can't change the player count", () => update(ref(ben.db), { "room/playerCount": 1 }));
await expectAllowed("Ben reveals", () => reveal(ben));
await expectDenied("still can't close with 2 of 4 revealed", () => update(ref(cat.db), ALL));
await expectAllowed("host and Cat reveal at the same moment (one retries)", () => Promise.all([revealWithRetry(host), revealWithRetry(cat)]));
(await count(ana)) === 4 ? ok("revealed count is 4 of 4") : bad(`revealed count is ${await count(ana)}`);
await expectAllowed("any player can close the room once everyone revealed", () => update(ref(cat.db), ALL));
const after = (await get(ref(host.db, "room"))).val();
after === null ? ok("room is gone") : bad("room still exists");
const leftover = (await get(ref(ana.db, `assignments/${ana.uid}`))).val();
leftover === null ? ok("matches were erased too") : bad("Ana's match is still stored");

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

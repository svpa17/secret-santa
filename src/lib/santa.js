// Core Secret Santa logic. No React or Firebase here, so Node tests can import it.

/** Uniform random integer in [0, max). Rejection sampling avoids modulo bias. */
export function randomInt(max) {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / max) * max;
  let x;
  do {
    globalThis.crypto.getRandomValues(buf);
    x = buf[0];
  } while (x >= limit);
  return x % max;
}

export function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Uniform random derangement: shuffle until nobody gets themselves.
 * Returns [{ giver, receiver }] in the same order as `items`.
 */
export function derange(items) {
  if (!Array.isArray(items) || items.length < 2) throw new Error("Need at least 2 players");
  for (;;) {
    const receivers = shuffle(items);
    if (receivers.every((r, i) => r !== items[i])) {
      return items.map((giver, i) => ({ giver, receiver: receivers[i] }));
    }
  }
}

/**
 * Labels for the 6 faces of the reveal dice.
 * `receiver` goes on a random face (`target`); the other faces get the other
 * candidate names in random order, repeated if there are fewer than 5 of them.
 */
export function diceFaces(receiver, candidates) {
  const others = shuffle([...new Set(candidates)].filter((n) => n !== receiver));
  const target = randomInt(6);
  const labels = [];
  let k = 0;
  for (let i = 0; i < 6; i++) {
    if (i === target) labels.push(receiver);
    else labels.push(others.length ? others[k++ % others.length] : receiver);
  }
  return { labels, target };
}

export const MIN_PLAYERS = 3;
export const MAX_NAME = 40;

export const cleanName = (s) => s.trim().replace(/\s+/g, " ");
const nameKey = (s) => cleanName(s).toLowerCase();

/** Join codes are compared ignoring case and surrounding spaces. */
export const normalizeCode = (s) => s.trim().replace(/\s+/g, " ").toLowerCase();

/** Returns an error message for a name someone wants to join with, or "". */
export function checkNewName(name, existingNames) {
  const n = cleanName(name);
  if (!n) return "Please enter your name.";
  if (n.length > MAX_NAME) return `Names can be at most ${MAX_NAME} characters.`;
  if (existingNames.some((e) => nameKey(e) === nameKey(n))) {
    return `Someone called "${n}" already joined. Add a last name or initial.`;
  }
  return "";
}

/** Players map from the database → array sorted by join time. */
export function playerList(playersObj) {
  return Object.entries(playersObj || {})
    .map(([uid, p]) => ({ uid, name: p.name, joinedAt: p.joinedAt || 0 }))
    .sort((a, b) => a.joinedAt - b.joinedAt);
}

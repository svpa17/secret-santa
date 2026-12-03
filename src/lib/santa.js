// Core Secret Santa logic. No React or browser APIs here, so Node tests can import it.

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
 * Returns [{ giver, receiver }] in the same order as `names`.
 */
export function derange(names) {
  if (!Array.isArray(names) || names.length < 2) throw new Error("Need at least 2 names");
  for (;;) {
    const receivers = shuffle(names);
    if (receivers.every((r, i) => r !== names[i])) {
      return names.map((giver, i) => ({ giver, receiver: receivers[i] }));
    }
  }
}

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(token) {
  let b64 = token.replace(/-/g, "+").replace(/_/g, "/");
  while (b64.length % 4) b64 += "=";
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

export function encodeAssignment({ event, giver, receiver }) {
  const payload = { v: 1, g: giver, r: receiver };
  if (event) payload.e = event;
  return toBase64Url(JSON.stringify(payload));
}

/** Returns { event, giver, receiver } or null if the token is invalid. */
export function decodeAssignment(token) {
  try {
    const o = JSON.parse(fromBase64Url(token));
    if (!o || o.v !== 1 || typeof o.g !== "string" || !o.g || typeof o.r !== "string" || !o.r) {
      return null;
    }
    return { event: typeof o.e === "string" ? o.e : "", giver: o.g, receiver: o.r };
  } catch {
    return null;
  }
}

export const cleanName = (s) => s.trim().replace(/\s+/g, " ");
const normalize = (s) => cleanName(s).toLowerCase();

/** Returns an error message, or "" when the names are OK. */
export function validateNames(names) {
  const cleaned = names.map(cleanName);
  if (cleaned.some((n) => !n)) return "Every player needs a name (or remove the empty row).";
  if (cleaned.length < 3) return "You need at least 3 players.";
  const seen = new Set();
  for (const n of cleaned) {
    const k = normalize(n);
    if (seen.has(k)) return `"${n}" is listed twice. Add a last name or initial to tell them apart.`;
    seen.add(k);
  }
  return "";
}

/** `base` like "http://192.168.1.20:5173" (no trailing slash). */
export function buildLink(base, assignment) {
  return `${base.replace(/\/+$/, "")}/#${encodeAssignment(assignment)}`;
}

// Run: npm test
import assert from "node:assert/strict";
import {
  derange, encodeAssignment, decodeAssignment, validateNames, buildLink,
} from "../src/lib/santa.js";

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log("ok -", name);
}

const makeNames = (n) => Array.from({ length: n }, (_, i) => `Player ${i + 1}`);

for (const n of [2, 3, 5, 50]) {
  test(`derange N=${n}: valid permutation, nobody draws themselves (2000 runs)`, () => {
    const names = makeNames(n);
    for (let run = 0; run < 2000; run++) {
      const pairs = derange(names);
      assert.equal(pairs.length, n);
      assert.deepEqual(pairs.map((p) => p.giver), names);
      for (const p of pairs) assert.notEqual(p.giver, p.receiver);
      assert.deepEqual(pairs.map((p) => p.receiver).sort(), [...names].sort());
    }
  });
}

test("derange N=3 hits both possible derangements roughly evenly", () => {
  const names = ["A", "B", "C"];
  const counts = {};
  const runs = 6000;
  for (let i = 0; i < runs; i++) {
    const key = derange(names).map((p) => p.receiver).join("");
    counts[key] = (counts[key] || 0) + 1;
  }
  assert.deepEqual(Object.keys(counts).sort(), ["BCA", "CAB"]);
  for (const c of Object.values(counts)) assert.ok(Math.abs(c - runs / 2) < runs * 0.05, JSON.stringify(counts));
});

test("encode/decode round-trips unicode names and event", () => {
  const a = { event: "Navidad 2026 ✨", giver: "José", receiver: "Zoë 🎄" };
  const token = encodeAssignment(a);
  assert.match(token, /^[A-Za-z0-9_-]+$/, "token must be URL-safe");
  assert.deepEqual(decodeAssignment(token), a);
});

test("encode/decode without event", () => {
  const a = { event: "", giver: "Ana", receiver: "Ben" };
  assert.deepEqual(decodeAssignment(encodeAssignment(a)), a);
});

test("decode rejects garbage", () => {
  for (const bad of ["", "garbage", "!!!", "eyJ2IjoyfQ", "bnVsbA", "eyJ2IjoxLCJnIjoiIiwiciI6IkIifQ"]) {
    assert.equal(decodeAssignment(bad), null, `should reject ${bad}`);
  }
});

test("buildLink uses the given network address", () => {
  const url = buildLink("http://192.168.1.20:5173/", { event: "", giver: "Ana", receiver: "Ben" });
  assert.ok(url.startsWith("http://192.168.1.20:5173/#"));
  assert.deepEqual(decodeAssignment(url.split("#")[1]), { event: "", giver: "Ana", receiver: "Ben" });
});

test("validateNames", () => {
  assert.equal(validateNames(["A", "B", "C"]), "");
  assert.match(validateNames(["A", "B"]), /at least 3/);
  assert.match(validateNames(["A", "", "C"]), /needs a name/);
  assert.match(validateNames(["Ana", "ana ", "C"]), /twice/);
  assert.match(validateNames(["Mary  Jane", "mary jane", "C"]), /twice/);
});

console.log(`\n${passed} tests passed`);

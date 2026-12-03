// Run: npm test
import assert from "node:assert/strict";
import { checkNewName, derange, diceFaces, normalizeCode, playerList } from "../src/lib/santa.js";

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log("ok -", name);
}

const makeIds = (n) => Array.from({ length: n }, (_, i) => `uid${i + 1}`);

for (const n of [2, 3, 5, 50]) {
  test(`derange N=${n}: valid permutation, nobody draws themselves (2000 runs)`, () => {
    const ids = makeIds(n);
    for (let run = 0; run < 2000; run++) {
      const pairs = derange(ids);
      assert.equal(pairs.length, n);
      assert.deepEqual(pairs.map((p) => p.giver), ids);
      for (const p of pairs) assert.notEqual(p.giver, p.receiver);
      assert.deepEqual(pairs.map((p) => p.receiver).sort(), [...ids].sort());
    }
  });
}

test("derange N=3 hits both possible derangements roughly evenly", () => {
  const ids = ["A", "B", "C"];
  const counts = {};
  const runs = 6000;
  for (let i = 0; i < runs; i++) {
    const key = derange(ids).map((p) => p.receiver).join("");
    counts[key] = (counts[key] || 0) + 1;
  }
  assert.deepEqual(Object.keys(counts).sort(), ["BCA", "CAB"]);
  for (const c of Object.values(counts)) assert.ok(Math.abs(c - runs / 2) < runs * 0.05, JSON.stringify(counts));
});

test("diceFaces: 6 faces, receiver exactly on the target face", () => {
  for (const others of [["Ben"], ["Ben", "Cat"], ["Ben", "Cat", "Dan", "Eve", "Fay", "Gus", "Hal"]]) {
    for (let run = 0; run < 500; run++) {
      const { labels, target } = diceFaces("Ana", ["Ana", ...others]);
      assert.equal(labels.length, 6);
      assert.ok(target >= 0 && target < 6);
      assert.equal(labels[target], "Ana");
      assert.equal(labels.filter((l) => l === "Ana").length, 1, "receiver only on one face");
      for (const l of labels) assert.ok(l === "Ana" || others.includes(l));
    }
  }
  const { labels } = diceFaces("Ana", []);
  assert.deepEqual(labels, Array(6).fill("Ana"));
});

test("checkNewName", () => {
  assert.equal(checkNewName("Ana", ["Ben"]), "");
  assert.match(checkNewName("   ", []), /enter your name/);
  assert.match(checkNewName("ana ", ["Ana"]), /already joined/);
  assert.match(checkNewName("Mary  Jane", ["mary jane"]), /already joined/);
  assert.match(checkNewName("x".repeat(41), []), /at most 40/);
});

test("normalizeCode ignores case and outer spaces", () => {
  assert.equal(normalizeCode("  XMas 2026 "), "xmas 2026");
  assert.equal(normalizeCode("Elf"), normalizeCode("eLF"));
});

test("playerList sorts by join time", () => {
  const list = playerList({ b: { name: "Ben", joinedAt: 2 }, a: { name: "Ana", joinedAt: 1 } });
  assert.deepEqual(list.map((p) => p.name), ["Ana", "Ben"]);
  assert.deepEqual(playerList(null), []);
});

console.log(`\n${passed} tests passed`);

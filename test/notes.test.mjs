import test from "node:test";
import assert from "node:assert/strict";
import { noteTools, DEPTH } from "../scripts/notes.mjs";
const tools = await noteTools();

test("each populated leaf reconstructs the same root", () => {
  const leaves = [11n, 12n, 13n].map((secret, index) => tools.leaf(tools.commitment(10n, secret), BigInt(index + 1)));
  const tree = tools.tree(leaves);
  for (let index = 0; index < leaves.length; index++) {
    const { siblings, directions } = tree.path(index);
    let node = leaves[index];
    for (let level = 0; level < DEPTH; level++) {
      node = directions[level] === 0n
        ? tools.hash(4n, node, siblings[level])
        : tools.hash(4n, siblings[level], node);
    }
    assert.equal(node, tree.root);
  }
  assert.throws(() => tree.path(3));
  assert.throws(() => tools.tree([leaves[0], leaves[0]]));
  assert.throws(() => tools.tree([0n]));
});

test("authorization binds destination while spending identifier remains stable", () => {
  const nullifier = tools.nullifier(10n, 11n);
  assert.notEqual(tools.tag(10n, 11n, 12n), tools.tag(10n, 11n, 13n));
  assert.equal(tools.nullifier(10n, 11n), nullifier);
  assert.notEqual(tools.nullifier(20n, 11n), nullifier);
  assert.notEqual(tools.commitment(10n, 11n), nullifier);
});

test("deposit leaf binds amount", () => {
  const commitment = tools.commitment(10n, 11n);
  assert.notEqual(tools.leaf(commitment, 1n), tools.leaf(commitment, 2n));
  assert.throws(() => tools.leaf(commitment, 0n));
});

test("test pool has four slots", () => {
  assert.equal(2 ** DEPTH, 4);
  assert.doesNotThrow(() => tools.tree([1n, 2n, 3n, 4n]));
  assert.throws(() => tools.tree([1n, 2n, 3n, 4n, 5n]), /Pool is full/);
});

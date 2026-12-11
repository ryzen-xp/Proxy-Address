import assert from "node:assert/strict";
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
const original = JSON.parse(await readFile("circuits/input.json", "utf8"));
const temporary = await mkdtemp(join(tmpdir(), "proxy-witness-"));
function calculate(input, label) {
  return spawnSync("node_modules/.bin/snarkjs", [
    "wtns", "calculate", ".artifacts/zk/main/main_js/main.wasm", input,
    join(temporary, label + ".wtns"),
  ], { encoding: "utf8" });
}
try {
  const valid = calculate("circuits/input.json", "valid");
  assert.equal(valid.status, 0, valid.stdout + valid.stderr);
  for (const key of ["destinationDigest", "nullifier", "root", "amount"]) {
    const changed = { ...original, [key]: (BigInt(original[key]) + 1n).toString() };
    const file = join(temporary, key + ".json");
    await writeFile(file, JSON.stringify(changed));
    const result = calculate(file, key);
    assert.notEqual(result.status, 0, key + " alteration must fail");
    assert.equal(result.error, undefined, String(result.error));
    assert.equal(result.signal, null, String(result.signal));
    assert.match(result.stdout + result.stderr, /Assert Failed|Assert failed/, "Expected a circuit constraint failure");
  }
  console.log("Valid witness accepted; destination, nullifier, root and amount alterations rejected.");
} finally {
  await rm(temporary, { recursive: true, force: true });
}

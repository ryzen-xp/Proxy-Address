import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { groth16 } from "snarkjs";
const directory = ".artifacts/zk/main";
const read = async name => JSON.parse(await readFile(directory + "/" + name, "utf8"));
try {
  const [key, proof, signals] = await Promise.all([
    read("verification_key.json"), read("proof.json"), read("public.json"),
  ]);
  assert.equal(signals.length, 5);
  assert.equal(await groth16.verify(key, signals, proof), true, "Baseline proof must verify");
  const altered = [...signals];
  altered[3] = (BigInt(altered[3]) + 1n).toString();
  assert.equal(await groth16.verify(key, altered, proof), false, "Changed destination must be rejected");
  console.log("Valid proof accepted; changed-destination proof rejected.");
  process.exit(0);
} catch (error) {
  console.error(error);
  process.exit(1);
}

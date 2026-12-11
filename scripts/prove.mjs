import { spawn } from "node:child_process";
import { access } from "node:fs/promises";
import { resolve } from "node:path";

const prover = process.env.SNARKRS_BIN || resolve(".tools/bin/snarkrs");
const directory = resolve(".artifacts/zk/main");
const input = resolve("circuits/input.json");
const wasm = resolve(directory, "main_js/main.wasm");
const zkey = resolve(directory, "circuit_final.zkey");
const proof = resolve(directory, "proof.json");
const publicSignals = resolve(directory, "public.json");

try {
  await Promise.all([prover, input, wasm, zkey].map(path => access(path)));
} catch {
  throw new Error("Install snarkrs with npm run zk:install-prover, build the key with npm run zk:build, and save private input at circuits/input.json.");
}

const start = performance.now();
const child = spawn(prover, ["groth16", "fullprove", input, wasm, zkey, proof, publicSignals, "--backend", "cpu", "--stage-timings"], { stdio: "inherit" });
const code = await new Promise((resolve, reject) => {
  child.on("error", reject);
  child.on("exit", (code, signal) => signal ? reject(new Error(`Prover stopped by ${signal}`)) : resolve(code));
});
if (code !== 0) throw new Error(`snarkrs exited with code ${code}`);
console.log(`Proof written in ${((performance.now() - start) / 1000).toFixed(2)} seconds.`);

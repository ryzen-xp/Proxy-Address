import { NextRequest, NextResponse } from "next/server";
import { access, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { execFile } from "node:child_process";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const wasm = resolve(".artifacts/zk/main/main_js/main.wasm");
const zkey = resolve(".artifacts/zk/main/circuit_final.zkey");
const exec = promisify(execFile);
const prover = process.env.SNARKRS_BIN || resolve(".tools/bin/snarkrs");

export async function POST(request: NextRequest) {
  const hostname = request.nextUrl.hostname;
  if (hostname !== "localhost" && hostname !== "127.0.0.1") return NextResponse.json({ error: "Local proving is only available on this computer." }, { status: 403 });
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== request.headers.get("host")) return NextResponse.json({ error: "Wrong origin." }, { status: 403 });
  if (Number(request.headers.get("content-length") ?? 0) > 100_000) return NextResponse.json({ error: "Claim input is too large." }, { status: 413 });
  try {
    await Promise.all([access(wasm), access(zkey)]);
  } catch {
    return NextResponse.json({ error: "Proving key is missing. Complete npm run zk:build first." }, { status: 409 });
  }
  try {
    const raw = await request.text();
    if (raw.length > 100_000) return NextResponse.json({ error: "Claim input is too large." }, { status: 413 });
    const input = JSON.parse(raw);
    await access(prover);
    const directory = await mkdtemp(join(tmpdir(), "proxy-address-proof-"));
    try {
      const inputPath = join(directory, "input.json");
      const proofPath = join(directory, "proof.json");
      const publicPath = join(directory, "public.json");
      await writeFile(inputPath, JSON.stringify(input), { mode: 0o600 });
      const started = performance.now();
      await exec(prover, ["groth16", "fullprove", inputPath, wasm, zkey, proofPath, publicPath, "--backend", "cpu"], {
        timeout: 300_000,
        maxBuffer: 1024 * 1024,
      });
      const [proof, publicSignals] = await Promise.all([readFile(proofPath, "utf8"), readFile(publicPath, "utf8")]);
      return NextResponse.json({ proof: JSON.parse(proof), publicSignals: JSON.parse(publicSignals), durationMs: Math.round(performance.now() - started) });
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  } catch (error) {
    const missingProver = error instanceof Error && "code" in error && error.code === "ENOENT";
    return NextResponse.json({ error: missingProver ? "snarkrs is missing. Run npm run zk:install-prover first." : error instanceof Error ? error.message : String(error) }, { status: 400 });
  }
}

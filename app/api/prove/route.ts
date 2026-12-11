import { NextRequest, NextResponse } from "next/server";
import { access } from "node:fs/promises";
import { resolve } from "node:path";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const wasm = resolve(".artifacts/zk/main/main_js/main.wasm");
const zkey = resolve(".artifacts/zk/main/circuit_final.zkey");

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
    const { groth16 } = await import("snarkjs");
    const { proof, publicSignals } = await groth16.fullProve(input, wasm, zkey);
    return NextResponse.json({ proof, publicSignals });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : String(error) }, { status: 400 });
  }
}

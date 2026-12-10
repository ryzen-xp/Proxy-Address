import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { access } from "node:fs/promises";
import { resolve } from "node:path";

const wasm = resolve(".artifacts/zk/main/main_js/main.wasm");
const zkey = resolve(".artifacts/zk/main/circuit_final.zkey");

export default defineConfig({
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: "stellar-xdr", test: /node_modules\/@stellar\/stellar-sdk\/lib\/esm\/xdr\// },
            { name: "stellar-sdk", test: /node_modules\/@stellar\/stellar-sdk/ },
            { name: "stellar-wallet", test: /node_modules\/@stellar\/freighter-api/ },
            { name: "caatinga", test: /node_modules\/@caatinga/ },
            { name: "react", test: /node_modules\/(react|react-dom|scheduler)\// },
          ],
        },
      },
    },
  },
  plugins: [react(), {
    name: "local-proof-api",
    configureServer(server) {
      server.middlewares.use("/api/prove", async (request, response) => {
        response.setHeader("Content-Type", "application/json");
        if (request.headers.origin && request.headers.origin !== `http://${request.headers.host}`) { response.statusCode = 403; response.end(JSON.stringify({ error: "Local origin required." })); return; }
        if (request.method !== "POST") { response.statusCode = 405; response.end(JSON.stringify({ error: "Use POST." })); return; }
        if (Number(request.headers["content-length"] ?? 0) > 100_000) { response.statusCode = 413; response.end(JSON.stringify({ error: "Claim input is too large." })); return; }
        try {
          try { await Promise.all([access(wasm), access(zkey)]); }
          catch { throw new Error("Proving key is missing. Complete npm run zk:build first."); }
          let body = "";
          for await (const chunk of request) {
            body += chunk.toString();
            if (body.length > 100_000) throw new Error("Claim input is too large.");
          }
          const input = JSON.parse(body);
          const { groth16 } = await import("snarkjs");
          const { proof, publicSignals } = await groth16.fullProve(input, wasm, zkey);
          response.end(JSON.stringify({ proof, publicSignals }));
        } catch (error) {
          response.statusCode = 400;
          response.end(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }));
        }
      });
    },
  }],
});

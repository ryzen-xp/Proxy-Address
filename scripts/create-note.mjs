import { mkdir, writeFile } from "node:fs/promises";
import { field, newSecret, noteTools, json } from "./notes.mjs";

const [pool, domainText] = process.argv.slice(2);
if (!pool || !/^C[A-Z2-7]{55}$/.test(pool) || !domainText) {
  throw new Error("Usage: node scripts/create-note.mjs POOL_CONTRACT DOMAIN_DECIMAL");
}
const domain = field(domainText);
const secret = newSecret();
const { commitment } = await noteTools();
const value = commitment(domain, secret);
await mkdir(".private", { recursive: true, mode: 0o700 });
const backup = ".private/" + value.toString() + ".json";
await writeFile(backup, json({ pool, domain, secret, commitment: value }), { flag: "wx", mode: 0o600 });
console.log(json({ version: 1, network: "testnet", pool, domain, commitment: value }));
console.error("Private note saved to " + backup + ". Keep it backed up.");

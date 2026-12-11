import { mkdir, writeFile } from "node:fs/promises";
import { noteTools, json } from "./notes.mjs";

// Public test values only. Never fund these notes with real assets.
const tools = await noteTools();
const domain = 100n;
const secrets = [101n, 102n, 103n];
const commitments = secrets.map(secret => tools.commitment(domain, secret));
const amounts = [10_000_000n, 25_000_000n, 50_000_000n];
const tree = tools.tree(commitments.map((commitment, index) => tools.leaf(commitment, amounts[index])));
const secret = secrets[1];
const destinationDigest = 200n;
const witness = {
  domain, root: tree.root, amount: amounts[1],
  nullifier: tools.nullifier(domain, secret), destinationDigest,
  tag: tools.tag(domain, secret, destinationDigest), secret,
  ...tree.path(1),
};
await mkdir("circuits", { recursive: true });
await writeFile("circuits/input.json", json(witness), { mode: 0o600 });
console.log("Wrote public synthetic witness to circuits/input.json");

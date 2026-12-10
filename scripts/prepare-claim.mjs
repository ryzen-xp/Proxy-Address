import { readFile, writeFile } from "node:fs/promises";
import { field, noteTools, json } from "./notes.mjs";
const [noteFile, snapshotFile, destinationText] = process.argv.slice(2);
if (!noteFile || !snapshotFile || !destinationText) {
  throw new Error("Usage: node scripts/prepare-claim.mjs PRIVATE_NOTE POOL_SNAPSHOT DESTINATION_DIGEST_DECIMAL");
}
// Snapshot schema: {pool, domain, leaves}, with all field values decimal strings.
// Fetch all leaves together; do not disclose the selected leaf to a remote reader.
const note = JSON.parse(await readFile(noteFile, "utf8"));
const snapshot = JSON.parse(await readFile(snapshotFile, "utf8"));
if (note.pool !== snapshot.pool || note.domain !== snapshot.domain) throw new Error("Pool/domain mismatch");
const tools = await noteTools();
const secret = field(note.secret);
const domain = field(note.domain);
const commitment = tools.commitment(domain, secret);
if (commitment !== field(note.commitment)) throw new Error("Corrupt note");
const leaves = snapshot.leaves.map(field);
const index = leaves.indexOf(commitment);
if (index < 0) throw new Error("Note is not funded in this snapshot");
const tree = tools.tree(leaves);
const destinationDigest = field(destinationText);
await writeFile("circuits/input.json", json({
  domain, root: tree.root, nullifier: tools.nullifier(domain, secret),
  destinationDigest, tag: tools.tag(domain, secret, destinationDigest),
  secret, ...tree.path(index),
}), { mode: 0o600 });
console.log("Private witness written. Run npm run zk:prove.");

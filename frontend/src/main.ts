import { Buffer } from "buffer";
import { Networks } from "@stellar/stellar-sdk";
import { requestAccess, getNetworkDetails, signTransaction } from "@stellar/freighter-api";
import { Client as PoolClient } from "./bindings/pool";
import { Client as VerifierClient } from "./bindings/verifier";
import artifacts from "../../caatinga.artifacts.json";
import "./style.css";

const contracts = artifacts.networks.testnet.contracts as Record<string, { contractId: string }>;
const poolId = contracts.pool?.contractId;
const verifierId = contracts.verifier?.contractId;
const rpcUrl = "https://soroban-testnet.stellar.org";
let account = "";
let verifierReady = false;
let currentState: import("./bindings/pool").State;
let savedNote: any;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const input = (id: string) => $<HTMLInputElement>(id).value.trim();
const decimal = (bytes: Uint8Array) => BigInt("0x" + Buffer.from(bytes).toString("hex")).toString();
function fieldBytes(value: string) {
  if (!/^(0|[1-9][0-9]*)$/.test(value) || BigInt(value) >= 1n << 248n) throw new Error("Invalid decimal field value.");
  return Buffer.from(BigInt(value).toString(16).padStart(64, "0"), "hex");
}
function message(text: string, error = false) {
  $("status").textContent = text;
  $("status").classList.toggle("error", error);
}
function download(name: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function requireWallet() {
  if (!account) throw new Error("Connect a funded Freighter testnet wallet first.");
  const network = await getNetworkDetails();
  if (network.error || network.networkPassphrase !== Networks.TESTNET) throw new Error("Switch Freighter to Stellar testnet.");
}
function client() {
  if (!poolId) throw new Error("Pool deployment is missing from caatinga.artifacts.json.");
  return new PoolClient({
    contractId: poolId, networkPassphrase: Networks.TESTNET, rpcUrl,
    ...(account ? { publicKey: account } : {}),
    signTransaction: async (xdr: string) => {
      await requireWallet();
      const signed = await signTransaction(xdr, { networkPassphrase: Networks.TESTNET, address: account });
      if (signed.error) throw new Error(signed.error.message);
      return signed;
    },
  });
}
async function refresh() {
  const verifier = new VerifierClient({ contractId: verifierId, rpcUrl, networkPassphrase: Networks.TESTNET });
  try { verifierReady = (await verifier.is_ready()).result; }
  catch { verifierReady = false; }
  $("readiness").textContent = verifierReady ? "Verifier ready" : "Proving-key setup pending · deposits and claims disabled";

  currentState = (await client().state()).result;
  $("deposits").textContent = String(currentState.leaves.length);
  $("claims").textContent = String(currentState.spent.length);
  $("root").textContent = currentState.roots.length ? Buffer.from(currentState.roots.at(-1)!).toString("hex") : "No deposits yet";
  $("domain").textContent = decimal(currentState.domain);
  if (currentState.verifier !== verifierId) throw new Error("Pool verifier differs from deployment artifacts.");
}
async function hash(...values: string[]) {
  const bytes = Buffer.concat(values.map(value => fieldBytes(value).subarray(1)));
  const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
  return decimal(new Uint8Array(digest).slice(0, 31));
}
function lockPayments() {
  ["deposit", "claim", "verify"].forEach(id => $<HTMLButtonElement>(id).disabled = !verifierReady);
}
function action(id: string, work: () => Promise<void>) {
  $(id).addEventListener("click", async () => {
    const buttons = [...document.querySelectorAll("button")];
    buttons.forEach(button => button.disabled = true);
    try { message("Working…"); await work(); }
    catch (error) { message(error instanceof Error ? error.message : String(error), true); }
    finally { buttons.forEach(button => button.disabled = false); lockPayments(); }
  });
}

$("app").innerHTML = `
<main>
<header><div><div class="network">Stellar testnet</div><h1>Proxy-Address</h1><p>Test private payment codes and ZK claims.</p></div><button id="connect">Connect Freighter</button></header>
<section>
<h2>Payment pool</h2><small id="readiness">Checking verifier readiness…</small>
<div class="addresses"><div>Pool <code id="pool-id"></code></div><div>Verifier <code id="verifier-id"></code></div><div>Connected wallet <code id="wallet">Not connected</code></div></div>
<div class="metrics"><div><strong>10 XLM</strong><span>Per payment · test funds</span></div><div><strong id="deposits">—</strong><span>Deposits / 256</span></div><div><strong id="claims">—</strong><span>Claims</span></div></div>
<details><summary>Pool state</summary><p>Domain <code id="domain"></code></p><p>Latest root <code id="root"></code></p></details>
<div class="toolbar"><button id="refresh" class="secondary">Refresh pool</button><button id="snapshot" class="secondary">Download pool snapshot</button></div>
</section>
<div class="grid">
<section><h2>Receive a payment</h2><p>Create a code to share with the sender. Save the private note to claim the payment later.</p><div class="toolbar"><button id="create">Create payment code</button><button id="backup" class="secondary">Download private note</button></div><label for="invoice">Public payment code</label><textarea id="invoice" readonly placeholder="Your public invoice appears here"></textarea><small>The secret stays in this browser tab until downloaded. Reloading clears it.</small></section>
<section><h2>Send 10 test XLM</h2><label for="pay-invoice">Recipient payment code</label><textarea id="pay-invoice" placeholder="Paste the public invoice JSON"></textarea><small>Freighter will ask you to authorize the deposit.</small><button id="deposit">Deposit payment</button></section>
<section><h2>Prepare a claim</h2><label for="destination">Payout address</label><input id="destination" placeholder="G… or C…"/><div class="toolbar"><button id="digest" class="secondary">Get destination digest</button></div><p><code id="digest-value"></code></p><small>Use this decimal digest, your private note and the pool snapshot with scripts/prepare-claim.mjs. Then run npm run zk:prove locally.</small></section>
<section><h2>Verify and claim</h2><label for="proof-file">Caatinga proof.json</label><input id="proof-file" type="file" accept=".json"/><label for="signals-file">Caatinga public.json</label><input id="signals-file" type="file" accept=".json"/><small>The payout uses the address entered under Prepare a claim. Proof generation runs through the local CLI.</small><div class="toolbar"><button id="verify" class="secondary">Check proof</button><button id="claim">Submit claim</button></div></section>
</div>
<div id="status" role="status" aria-live="polite">Loading deployment…</div>
<footer>Development prototype. Deposits, payout addresses and transaction metadata are public. The verifier has administrator upgrade authority. Use testnet funds.</footer>
</main>`;
$("pool-id").textContent = poolId ?? "Not deployed";
$("verifier-id").textContent = verifierId ?? "Not deployed";

action("connect", async () => {
  const result = await requestAccess();
  if (result.error || !result.address) throw new Error(result.error?.message ?? "Wallet connection declined.");
  account = result.address; await requireWallet(); $("wallet").textContent = account;
  await refresh(); message("Connected to Stellar testnet.");
});
action("refresh", async () => { await refresh(); message("Pool state refreshed."); });
action("snapshot", async () => {
  await refresh();
  download("pool-snapshot.json", { pool: poolId, domain: decimal(currentState.domain), leaves: currentState.leaves.map(decimal) });
  message("Pool snapshot downloaded.");
});
action("create", async () => {
  await refresh();
  let secret: string;
  do { secret = decimal(crypto.getRandomValues(new Uint8Array(31))); } while (secret === "0");
  const domain = decimal(currentState.domain);
  const commitment = await hash("1", domain, secret);
  savedNote = { pool: poolId, domain, secret, commitment };
  $<HTMLTextAreaElement>("invoice").value = JSON.stringify({ version: 1, network: "testnet", pool: poolId, domain, commitment }, null, 2);
  message("Payment code created. Download your private note before closing this tab.");
});
action("backup", async () => {
  if (!savedNote) throw new Error("Create a payment code first.");
  download("private-note-" + savedNote.commitment + ".json", savedNote);
  message("Private note downloaded. Keep it private.");
});
action("deposit", async () => {
  await requireWallet(); await refresh();
  if (!verifierReady) throw new Error("Verifier key setup is still pending.");
  const invoice = JSON.parse(input("pay-invoice"));
  if (invoice.version !== 1 || invoice.network !== "testnet" || invoice.pool !== poolId || invoice.domain !== decimal(currentState.domain)) throw new Error("Invoice does not match this testnet pool.");
  const transaction = await client().deposit({ payer: account, commitment: fieldBytes(invoice.commitment) });
  const sent = await transaction.signAndSend(); void sent.result; await refresh(); message("Deposit confirmed. Transaction " + sent.sendTransactionResponse?.hash);
});
action("digest", async () => {
  const digest = (await client().destination_digest({ destination: input("destination") })).result;
  $("digest-value").textContent = decimal(digest); message("Destination digest ready.");
});
async function proofInput() {
  const read = async (id: string) => {
    const file = $<HTMLInputElement>(id).files?.[0];
    if (!file || file.size > 100000) throw new Error("Select a JSON file smaller than 100 KB.");
    return JSON.parse(await file.text());
  };
  const [proof, signals] = await Promise.all([read("proof-file"), read("signals-file")]);
  if (proof.curve !== "bls12381" || proof.protocol !== "groth16" || !Array.isArray(signals) || signals.length !== 5) throw new Error("Expected a BLS12-381 Groth16 proof and five public signals.");
  signals.forEach(fieldBytes);
  const coordinate = (value: string) => {
    if (!/^[0-9]+$/.test(value) || BigInt(value) >= 1n << 384n) throw new Error("Invalid proof coordinate.");
    return Buffer.from(BigInt(value).toString(16).padStart(96, "0"), "hex");
  };
  const g1 = (point: string[]) => Buffer.concat([coordinate(point[0]), coordinate(point[1])]);
  const g2 = (point: string[][]) => Buffer.concat([coordinate(point[0][1]), coordinate(point[0][0]), coordinate(point[1][1]), coordinate(point[1][0])]);
  await refresh();
  const destination = input("destination");
  const digest = (await client().destination_digest({ destination })).result;
  if (signals[0] !== decimal(currentState.domain) || signals[3] !== decimal(digest)) throw new Error("Proof belongs to a different pool or payout address.");
  return { proof: { a: g1(proof.pi_a), b: g2(proof.pi_b), c: g1(proof.pi_c) }, signals, destination };
}
action("verify", async () => {
  const { proof, signals } = await proofInput();
  const verifier = new VerifierClient({ contractId: verifierId, rpcUrl, networkPassphrase: Networks.TESTNET });
  const result = (await verifier.verify_proof_embedded({ proof, pub_signals: signals.map(BigInt) })).result;
  if (!result.unwrap()) throw new Error("Verifier rejected this proof.");
  message("Verifier accepted the proof in RPC simulation. Submit a claim to record a transaction.");
});
action("claim", async () => {
  await requireWallet();
  if (!verifierReady) throw new Error("Verifier key setup is still pending.");
  const { proof, signals, destination } = await proofInput();
  const transaction = await client().claim({ proof, destination, root: fieldBytes(signals[1]), nullifier: fieldBytes(signals[2]), tag: fieldBytes(signals[4]) });
  const sent = await transaction.signAndSend(); void sent.result; await refresh(); message("Claim confirmed. Transaction " + sent.sendTransactionResponse?.hash);
});
lockPayments();
refresh().then(() => { lockPayments(); message("Pool loaded. Connect a wallet to send or claim."); }).catch(error => message(String(error), true));

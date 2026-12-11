"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Buffer } from "buffer";
import { Networks, StrKey } from "@stellar/stellar-sdk";
import { Client as PoolClient, type State } from "../bindings/pool";
import { Client as LegacyPoolClient } from "../bindings/pool/src/client";
import { Client as VerifierClient } from "../bindings/verifier";
import artifacts from "../../caatinga.artifacts.json";
import { xlmToStroops, formatXlm } from "../lib/amount";
import { walletKit, signWithWallet } from "../lib/wallet";
import { listNotes, saveNote, type Note } from "../lib/note-store";

type Tab = "receive" | "send" | "claim";
type Notice = { text: string; error?: boolean };
const POOL_DEPTH = 2;
const POOL_CAPACITY = 2 ** POOL_DEPTH;
const deployments = artifacts.networks.testnet.contracts;
const poolId = deployments.pool.contractId;
const verifierId = deployments.verifier.contractId;
const rpcUrl = "https://soroban-testnet.stellar.org";
const decimal = (bytes: Uint8Array) => BigInt(`0x${Buffer.from(bytes).toString("hex")}`).toString();
const field = (value: string) => {
  if (typeof value !== "string" || !/^(0|[1-9][0-9]*)$/.test(value) || BigInt(value) >= 1n << 248n) throw new Error("Expected a canonical decimal value below 2²⁴⁸.");
  return BigInt(value);
};
const fieldBytes = (value: string) => Buffer.from(field(value).toString(16).padStart(64, "0"), "hex");
const paymentCode = (note: Note) => `PA1.${note.pool}.${note.domain}.${note.commitment}`;
function parsePaymentCode(text: string) {
  const trimmed = text.trim();
  if (trimmed.startsWith("PA1.")) {
    const [version, pool, domain, commitment] = trimmed.split(".");
    if (version !== "PA1" || !pool || !domain || !commitment) throw new Error("Payment code is incomplete.");
    return { version: 1, network: "testnet", pool, domain, commitment };
  }
  try { return JSON.parse(trimmed); } catch { throw new Error("Paste a valid payment code."); }
}
const short = (value: string) => `${value.slice(0, 8)}…${value.slice(-6)}`;
function saveJson(name: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2) + "\n"], { type: "application/json" }));
  const link = document.createElement("a"); link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function readJson(file?: File) {
  if (!file || file.size > 100_000) throw new Error("Choose a JSON file smaller than 100 KB.");
  return JSON.parse(await file.text());
}
async function hash(...values: string[]) {
  const bytes = Buffer.concat(values.map(value => fieldBytes(value).subarray(1)));
  const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
  return decimal(new Uint8Array(digest).slice(0, 31));
}
async function tree(leaves: string[]) {
  if (leaves.length > POOL_CAPACITY) throw new Error("Pool capacity exceeded.");
  let nodes = [...leaves, ...Array(POOL_CAPACITY - leaves.length).fill("0")];
  const levels = [nodes];
  for (let depth = 0; depth < POOL_DEPTH; depth++) {
    const next = await Promise.all(Array.from({ length: nodes.length / 2 }, (_, index) => hash("4", nodes[index * 2], nodes[index * 2 + 1])));
    levels.push(next); nodes = next;
  }
  return { root: nodes[0], path(index: number) {
    const siblings: string[] = [], directions: string[] = [];
    for (let depth = 0; depth < POOL_DEPTH; depth++) {
      siblings.push(levels[depth][index ^ 1]); directions.push(String(index & 1)); index >>= 1;
    }
    return { siblings, directions };
  } };
}
function poolClient(account?: string) {
  return new PoolClient({ contractId: poolId, networkPassphrase: Networks.TESTNET, rpcUrl,
    ...(account ? { publicKey: account } : {}),
    signTransaction: async (xdr: string) => {
      if (!account) throw new Error("Connect a wallet before signing.");
      return signWithWallet(xdr, account);
    },
  });
}
function verifierClient() { return new VerifierClient({ contractId: verifierId, rpcUrl, networkPassphrase: Networks.TESTNET }); }
function explain(error: unknown) { return error instanceof Error ? error.message : String(error); }

export default function PaymentApp({ page }: { page: Tab }) {
  const tab = page;
  const [account, setAccount] = useState("");
  const [state, setState] = useState<State | null>(null);
  const [legacyStats, setLegacyStats] = useState<{ deposits: number; claims: number } | null>(null);
  const [ready, setReady] = useState<boolean | null>(null);
  const variablePoolDeployed = deployments.pool.wasmHash !== "8d91a89733b04704a05592516c4351332a1de8c1405c8a5909f3ce781c8f0e6a";
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState<Notice>({ text: "Connecting to Stellar testnet…" });
  const [note, setNote] = useState<Note | null>(null);
  const [savedNotes, setSavedNotes] = useState<Note[]>([]);
  const [noteSaved, setNoteSaved] = useState(true);
  const [invoice, setInvoice] = useState("");
  const [payInvoice, setPayInvoice] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [reviewPayment, setReviewPayment] = useState(false);
  const [destination, setDestination] = useState("");
  const [proofFile, setProofFile] = useState<File>();
  const [signalsFile, setSignalsFile] = useState<File>();
  const [proofResult, setProofResult] = useState("");
  const [generated, setGenerated] = useState<{ proof: unknown; publicSignals: string[] } | null>(null);
  const [digest, setDigest] = useState("");
  const [walletError, setWalletError] = useState("");

  const refresh = useCallback(async () => {
    if (!variablePoolDeployed) {
      const legacy = await new LegacyPoolClient({ contractId: poolId, networkPassphrase: Networks.TESTNET, rpcUrl }).state();
      setLegacyStats({ deposits: legacy.result.leaves.length, claims: legacy.result.spent.length });
      setState(null); setReady(false);
      return { pool: null, verifierReady: false };
    }
    const [pool, verifier] = await Promise.all([poolClient().state(), verifierClient().is_ready()]);
    if (!Array.isArray(pool.result.commitments) || !Array.isArray(pool.result.amounts)) throw new Error("This deployment still uses the old fixed-amount pool. Deploy the updated pool to enable flexible amounts.");
    if (pool.result.verifier !== verifierId) throw new Error("Pool verifier does not match deployment artifacts.");
    setState(pool.result); setReady(verifier.result); setLegacyStats(null);
    return { pool: pool.result, verifierReady: verifier.result };
  }, []);
  useEffect(() => {
    let active = true;
    listNotes().then(notes => {
      if (!active) return;
      const available = notes.filter(item => item.pool === poolId);
      setSavedNotes(available);
      if (available.length) { setNote(available[0]); setInvoice(paymentCode(available[0])); setNoteSaved(true); }
    }).catch(error => { if (active) setNotice({ text: `Could not read saved notes: ${explain(error)}`, error: true }); });
    walletKit().then(async kit => {
      const current = await kit.getAddress();
      if (active && current.address) setAccount(current.address);
    }).catch(() => {});
    refresh().then(() => { if (active) setNotice({ text: variablePoolDeployed ? "Pool loaded. Choose a task to get started." : "Testnet pool is online. Flexible payments will open after its upgrade." }); })
      .catch(error => { if (active) setNotice({ text: `Could not reach the testnet pool: ${explain(error)}. Check your connection, then refresh.`, error: true }); });
    return () => { active = false; };
  }, [refresh]);
  const run = async (label: string, work: () => Promise<string>) => {
    if (busy) return;
    setBusy(label); setNotice({ text: label + "…" });
    try { setNotice({ text: await work() }); }
    catch (error) { setNotice({ text: explain(error), error: true }); }
    finally { setBusy(""); }
  };
  const connect = () => run("Connecting wallet", async () => {
    const kit = await walletKit();
    const result = await kit.authModal();
    if (!result.address) throw new Error("No wallet address was returned.");
    const network = await kit.getNetwork();
    if (network.networkPassphrase !== Networks.TESTNET) { setWalletError("Switch your wallet to Testnet, then reconnect."); throw new Error("Switch your wallet to Stellar testnet."); }
    setWalletError(""); setAccount(result.address);
    return "Wallet connected on Stellar testnet.";
  });
  const requireWallet = async () => {
    if (!account) throw new Error("Connect a funded wallet first.");
    const network = await (await walletKit()).getNetwork();
    if (network.networkPassphrase !== Networks.TESTNET) throw new Error("Switch your wallet to Stellar testnet.");
    return account;
  };
  const createNote = () => run("Creating payment code", async () => {
    const { pool } = await refresh();
    if (!pool) throw new Error("Payment codes will be available after the pool update.");
    let secret: string;
    do { secret = decimal(crypto.getRandomValues(new Uint8Array(31))); } while (secret === "0");
    const domain = decimal(pool.domain);
    const commitment = await hash("1", domain, secret);
    const next = { pool: poolId, domain, secret, commitment };
    const stored = { ...next, createdAt: Date.now() };
    setNote(stored); setInvoice(paymentCode(stored)); setNoteSaved(false);
    try {
      await saveNote(stored);
      setSavedNotes(previous => [stored, ...previous]); setNoteSaved(true);
      return "Payment code created. Your private note was saved automatically on this browser.";
    } catch {
      return "Payment code created, but this browser could not save its private note. Download a backup before sharing the code.";
    }
  });
  const restoreNote = (file?: File) => run("Restoring private note", async () => {
    const candidate: Note = await readJson(file);
    const { pool } = await refresh();
    if (!pool) throw new Error("This note belongs to an older pool. Restore it with the earlier app version.");
    if (candidate.pool !== poolId || candidate.domain !== decimal(pool.domain)) throw new Error("This note belongs to a different pool.");
    if (field(candidate.secret) === 0n || candidate.commitment !== await hash("1", candidate.domain, candidate.secret)) throw new Error("The private note is invalid.");
    await saveNote({ ...candidate, createdAt: candidate.createdAt ?? Date.now() });
    setSavedNotes(previous => [candidate, ...previous.filter(item => item.commitment !== candidate.commitment)]);
    setNote(candidate); setInvoice(paymentCode(candidate)); setNoteSaved(true);
    return "Private note restored. You can share its payment code or prepare a claim.";
  });
  const deposit = () => run("Sending payment", async () => {
    const wallet = await requireWallet();
    const { pool, verifierReady } = await refresh();
    if (!pool) throw new Error("Flexible payments will be available after the pool update.");
    if (!verifierReady) throw new Error("Verifier setup is pending. Payments are disabled until the key is installed.");
    const parsed = parsePaymentCode(payInvoice);
    const stroops = xlmToStroops(payAmount);
    if (parsed.version !== 1 || parsed.network !== "testnet" || parsed.pool !== poolId || parsed.domain !== decimal(pool.domain)) throw new Error("Payment code does not belong to this testnet pool.");
    const commitment = fieldBytes(parsed.commitment ?? "");
    if (field(parsed.commitment!) === 0n) throw new Error("Payment code has a zero commitment.");
    if (pool.leaves.length >= POOL_CAPACITY) throw new Error("Pool is full.");
    if (pool.commitments.some(item => decimal(item) === parsed.commitment)) throw new Error("This payment code has already been funded.");
    const tx = await poolClient(wallet).deposit({ payer: wallet, commitment, amount: stroops });
    const sent = await tx.signAndSend();
    await refresh();
    return `${formatXlm(stroops)} test XLM deposited. Transaction: ${sent.sendTransactionResponse?.hash ?? "confirmed"}`;
  });
  const destinationDigest = () => run("Getting destination digest", async () => {
    if (!(StrKey.isValidEd25519PublicKey(destination.trim()) || StrKey.isValidContract(destination.trim()))) throw new Error("Enter a valid Stellar G or C address.");
    const result = (await poolClient().destination_digest({ destination: destination.trim() })).result;
    const value = decimal(result); setDigest(value);
    return "Destination digest ready. It binds your claim to the payout address.";
  });
  const prepareWitness = async () => {
    if (!note) throw new Error("Create or restore your private note first.");
    if (!(StrKey.isValidEd25519PublicKey(destination.trim()) || StrKey.isValidContract(destination.trim()))) throw new Error("Enter a valid payout address.");
    const { pool } = await refresh();
    if (!pool) throw new Error("Claims will be available after the pool update.");
    const commitments = pool.commitments.map(decimal);
    const index = commitments.indexOf(note.commitment);
    if (index < 0) throw new Error("This note has not been funded in the pool.");
    const destinationValue = decimal((await poolClient().destination_digest({ destination: destination.trim() })).result);
    setDigest(destinationValue);
    const amount = pool.amounts[index];
    const computedLeaves = await Promise.all(commitments.map((commitment, position) => hash("5", commitment, pool.amounts[position].toString())));
    if (computedLeaves.some((leaf, position) => leaf !== decimal(pool.leaves[position]))) throw new Error("Pool deposit data is inconsistent.");
    const membership = await tree(computedLeaves);
    if (!pool.roots.some(root => decimal(root) === membership.root)) throw new Error("Current pool root is not accepted by the contract.");
    const nullifier = await hash("2", note.domain, note.secret);
    if (pool.spent.some(item => decimal(item) === nullifier)) throw new Error("This note has already been claimed.");
    const tag = await hash("3", note.domain, note.secret, destinationValue);
    return { domain: note.domain, root: membership.root, nullifier, destinationDigest: destinationValue, tag, amount: amount.toString(), secret: note.secret, ...membership.path(index) };
  };
  const witness = () => run("Preparing private claim", async () => {
    saveJson("claim-input.json", await prepareWitness());
    return "Private claim input downloaded. Keep it secret. Place it at circuits/input.json and run npm run zk:prove, then upload proof.json and public.json below.";
  });
  const generateProof = () => run("Generating proof locally", async () => {
    const input = await prepareWitness();
    const response = await fetch("/api/prove", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
    const result = response.headers.get("content-type")?.includes("application/json") ? await response.json() : { error: "Local prover is available only through npm run start." };
    if (!response.ok) throw new Error(result.error ?? "Local proof generation failed. Run npm run zk:build first.");
    setGenerated(result);
    const duration = typeof result.durationMs === "number" ? ` in ${(result.durationMs / 1000).toFixed(1)} seconds` : "";
    setProofResult(`Proof generated locally${duration}`);
    return `Proof generated on this machine${duration}. Check it, then submit the claim with your wallet.`;
  });
  const parseProof = async () => {
    const proof = generated ? generated.proof : await readJson(proofFile);
    const signals: string[] = generated ? generated.publicSignals : await readJson(signalsFile);
    if (proof.curve !== "bls12381" || proof.protocol !== "groth16" || !Array.isArray(signals) || signals.length !== 6) throw new Error("Choose a BLS12-381 Groth16 proof and six public signals.");
    signals.forEach(field);
    const coordinate = (value: string) => {
      if (typeof value !== "string" || !/^[0-9]+$/.test(value) || BigInt(value) >= 1n << 384n) throw new Error("Invalid proof coordinate.");
      return Buffer.from(BigInt(value).toString(16).padStart(96, "0"), "hex");
    };
    const g1 = (point: string[]) => Buffer.concat([coordinate(point[0]), coordinate(point[1])]);
    const g2 = (point: string[][]) => Buffer.concat([coordinate(point[0][1]), coordinate(point[0][0]), coordinate(point[1][1]), coordinate(point[1][0])]);
    const { pool, verifierReady } = await refresh();
    if (!pool) throw new Error("Flexible payments will be available after the pool update.");
    if (!verifierReady) throw new Error("Verifier setup is pending. Claims are disabled until the key is installed.");
    if (!(StrKey.isValidEd25519PublicKey(destination.trim()) || StrKey.isValidContract(destination.trim()))) throw new Error("Enter a valid payout address.");
    const target = decimal((await poolClient().destination_digest({ destination: destination.trim() })).result);
    if (signals[0] !== decimal(pool.domain) || signals[3] !== target) throw new Error("Proof does not match this pool and payout address.");
    if (!pool.roots.some(root => decimal(root) === signals[1])) throw new Error("Proof root expired. Prepare and prove a new claim.");
    if (pool.spent.some(item => decimal(item) === signals[2])) throw new Error("This note was already claimed.");
    if (BigInt(signals[5]) <= 0n || BigInt(signals[5]) > (1n << 127n) - 1n) throw new Error("Proof amount is invalid.");
    return { proof: { a: g1(proof.pi_a), b: g2(proof.pi_b), c: g1(proof.pi_c) }, signals };
  };
  const verify = () => run("Checking proof", async () => {
    const { proof, signals } = await parseProof();
    const result = (await verifierClient().verify_proof_embedded({ proof, pub_signals: signals.map(BigInt) })).result;
    if (!result.unwrap()) throw new Error("Verifier rejected this proof.");
    setProofResult("Proof accepted in simulation");
    return "Proof accepted in simulation. You can submit the claim with your wallet.";
  });
  const claim = () => run("Submitting claim", async () => {
    const wallet = await requireWallet();
    const { proof, signals } = await parseProof();
    const tx = await poolClient(wallet).claim({ proof, destination: destination.trim(), root: fieldBytes(signals[1]), nullifier: fieldBytes(signals[2]), tag: fieldBytes(signals[4]), amount: BigInt(signals[5]) });
    const sent = await tx.signAndSend();
    await refresh();
    setProofResult("Claim submitted");
    return `Claim confirmed. Transaction: ${sent.sendTransactionResponse?.hash ?? "confirmed"}`;
  });
  const readiness = !variablePoolDeployed ? "Pool update needed" : ready === null ? "Checking verifier" : ready ? "Verifier ready" : "Verifier key pending";
  const paidIndex = note && state ? state.commitments.findIndex(item => decimal(item) === note.commitment) : -1;
  const paidAmount = paidIndex >= 0 && state ? formatXlm(state.amounts[paidIndex]) : null;
  return <main>
    <header className="site-header"><Link className="brand" href="/"><span className="brand-mark">◈</span> PROXY<span>ADDRESS</span></Link><nav className="site-nav" aria-label="Main navigation"><Link href="/receive" aria-current={page === "receive" ? "page" : undefined}>Receive</Link><Link href="/send" aria-current={page === "send" ? "page" : undefined}>Send</Link><Link href="/claim" aria-current={page === "claim" ? "page" : undefined}>Claim</Link></nav><div className="header-right"><span className="network-pill"><i/> STELLAR TESTNET</span><button className="wallet-button" onClick={connect} disabled={!!busy}>{account ? `Switch wallet · ${short(account)}` : "Choose wallet ↗"}</button></div></header>
    <div id="top" className="hero"><div className="eyebrow">STELLAR TESTNET · PRIVATE PAYMENTS</div><h1>{page === "receive" ? "Create a payment code." : page === "send" ? "Send a payment." : "Claim your payment."}</h1><p>{page === "receive" ? "Create once, share the code, and your private note is saved here automatically." : page === "send" ? "Paste a code, choose an amount, and approve it with your wallet." : "Choose a saved payment and your payout address. We handle the proof steps for you."}</p></div>
    <div className="dashboard"><section className="pool-card"><div className="section-heading"><div><span className="eyebrow">LIVE CONTRACT</span><h2>Shared payment pool</h2></div><span className={`readiness ${ready ? "ready" : "pending"}`}>{readiness}</span></div><div className="metrics"><div><strong>Any <small>amount</small></strong><span>sender chooses XLM</span></div><div><strong>{state?.leaves.length ?? legacyStats?.deposits ?? "—"}<small>{state ? ` / ${POOL_CAPACITY}` : legacyStats ? " in old pool" : ""}</small></strong><span>deposits</span></div><div><strong>{state?.spent.length ?? legacyStats?.claims ?? "—"}</strong><span>claims</span></div></div><details className="pool-details"><summary>Contract details</summary><div className="pool-meta"><div><span>Pool contract</span><code title={poolId}>{short(poolId)}</code></div><div><span>Verifier contract</span><code title={verifierId}>{short(verifierId)}</code></div><div><span>Connected wallet</span><code>{account ? short(account) : "Not connected"}</code></div></div></details><button className="text-button" onClick={() => run("Refreshing pool", async () => { await refresh(); return variablePoolDeployed ? "Pool is up to date." : "Current testnet pool is online. Flexible payments await the updated deployment."; })} disabled={!!busy}>↻ Refresh pool</button>{walletError && <p className="inline-error">{walletError}</p>}{!variablePoolDeployed ? <p className="setup-note">Flexible amounts need the updated pool to be deployed on testnet. Payments are paused until then.</p> : ready === false && <p className="setup-note">The deployed verifier still needs its proof key. Payment and claim submissions are paused until the contract is upgraded.</p>}</section>
    <section className="flow-card"><span className="eyebrow">YOUR WORKFLOW</span><h2>{page === "receive" ? "Your payment codes" : page === "send" ? "Payment details" : "Your claim"}</h2>
    {tab === "receive" && <div className="panel"><h3>Receive privately</h3><p>Make a code and share it. Your private note is saved automatically in this browser.</p><div className="button-row"><button onClick={createNote} disabled={!!busy || !state}>Create new code</button></div>{savedNotes.length > 0 && <div className="saved-notes"><h4>Saved on this browser</h4>{savedNotes.map(item => <button key={item.commitment} className={note?.commitment === item.commitment ? "selected" : ""} onClick={() => { setNote(item); setInvoice(paymentCode(item)); setNoteSaved(true); }}><span>{short(item.commitment)}</span><small>{state && state.commitments.some(commitment => decimal(commitment) === item.commitment) ? "Funded" : "Payment code"}</small></button>)}</div>}<details className="advanced-claim"><summary>Backup or restore a private note</summary><div className="button-row"><button className="secondary" onClick={() => { if (note) { saveJson(`private-note-${note.commitment}.json`, note); setNoteSaved(true); setNotice({ text: "Private note backup downloaded. Keep it safe." }); } }} disabled={!note || !!busy}>Download backup</button></div><label htmlFor="restore-note">Restore a note file</label><input id="restore-note" type="file" accept=".json,application/json" onChange={event => { if (event.target.files?.[0]) void restoreNote(event.target.files[0]); }}/></details>{invoice && <div className="result-box"><div className="result-heading"><strong>Public payment code</strong><button className="text-button" disabled={!noteSaved} onClick={() => run("Copying code", async () => { await navigator.clipboard.writeText(invoice); return "Payment code copied."; })}>Copy code ↗</button></div><textarea aria-label="Public payment code" value={noteSaved ? invoice : "Download your backup to unlock this code"} readOnly rows={5}/><span>{paidAmount ? `Funded: ${paidAmount} XLM` : "Awaiting deposit"}</span></div>}{!noteSaved && note && <p className="inline-error">Automatic save failed. Open “Backup or restore” and download your private note before sharing the code.</p>}<p className="fine-print">Your note stays on this browser, even after closing the page. Clearing browser data loses it. Anyone with access to this browser profile can read the note and claim the payment; save an optional backup if you need one.</p></div>}
    {tab === "send" && <div className="panel"><h3>Send a private payment</h3><p>Paste the recipient's public code. Choose the amount. Your wallet will show the exact payment before you approve it.</p><label htmlFor="pay-code">Payment code</label><textarea id="pay-code" value={payInvoice} onChange={event => { setPayInvoice(event.target.value); setReviewPayment(false); }} placeholder="Paste the recipient’s code" rows={3}/><label htmlFor="pay-amount">Amount to send (XLM)</label><input id="pay-amount" inputMode="decimal" value={payAmount} onChange={event => { setPayAmount(event.target.value); setReviewPayment(false); }} placeholder="For example, 2.5"/><div className="button-row"><button onClick={() => { try { xlmToStroops(payAmount); parsePaymentCode(payInvoice); setReviewPayment(true); } catch (error) { setNotice({ text: explain(error), error: true }); } }} disabled={!!busy || !account || !ready || !payInvoice || !payAmount || reviewPayment}>Review payment →</button></div>{reviewPayment && <div className="result-box"><strong>Review your payment</strong><p>You will send <b>{payAmount} test XLM</b> to the payment code above. Your wallet will ask you to approve it.</p><div className="button-row"><button onClick={deposit} disabled={!!busy}>Confirm in wallet →</button><button className="secondary" onClick={() => setReviewPayment(false)}>Change amount</button></div></div>}{!account && <p className="inline-help">Connect a funded wallet on testnet to send.</p>}{!variablePoolDeployed ? <p className="inline-help">Sending opens after the updated pool is deployed.</p> : ready === false && <p className="inline-help">Sending opens when the verifier key is installed.</p>}<p className="fine-print">The amount is public on Stellar. An unusual amount can make the payment and claim easier to link.</p></div>}
    {tab === "claim" && <div className="panel"><h3>Claim your payment</h3><p>Select a saved payment and enter where you want the XLM sent.</p>{savedNotes.length ? <><label htmlFor="claim-note">Saved payment</label><select id="claim-note" value={note?.commitment ?? ""} onChange={event => { setNote(savedNotes.find(item => item.commitment === event.target.value) ?? null); setNoteSaved(true); }}>{savedNotes.map(item => <option key={item.commitment} value={item.commitment}>{short(item.commitment)}</option>)}</select></> : <p className="inline-help">No saved payments yet. <Link href="/receive">Create a payment code</Link> or restore a note on the Receive page.</p>}<label htmlFor="destination">Payout address</label><input id="destination" value={destination} onChange={event => { setDestination(event.target.value); setDigest(""); setProofResult(""); setGenerated(null); }} placeholder="G… or C…"/><div className="button-row"><button onClick={generateProof} disabled={!!busy || !note || !destination || !state}>Generate proof locally</button></div><details className="advanced-claim"><summary>Advanced: prove using command line</summary><div className="button-row"><button className="secondary" onClick={destinationDigest} disabled={!!busy || !destination}>Get destination digest</button><button className="secondary" onClick={witness} disabled={!!busy || !note || !destination || !state}>Download claim input</button><button className="secondary" onClick={() => state && saveJson("pool-snapshot.json", { pool: poolId, domain: decimal(state.domain), commitments: state.commitments.map(decimal), amounts: state.amounts.map(String) })} disabled={!state}>Download pool snapshot</button></div>{digest && <div className="result-box"><strong>Destination digest</strong><code>{digest}</code></div>}<div className="proving-step"><span className="eyebrow">LOCAL PROVING STEP</span><p>The local prover needs the completed key from <code>npm run zk:build</code>. If it is unavailable, download the claim input, save it as <code>circuits/input.json</code>, run <code>npm run zk:prove</code>, then upload <code>proof.json</code> and <code>public.json</code> below. Keep claim input private.</p></div><div className="file-grid"><div><label htmlFor="proof">proof.json</label><input id="proof" type="file" accept=".json,application/json" onChange={event => { setProofFile(event.target.files?.[0]); setGenerated(null); }}/></div><div><label htmlFor="signals">public.json</label><input id="signals" type="file" accept=".json,application/json" onChange={event => { setSignalsFile(event.target.files?.[0]); setGenerated(null); }}/></div></div></details><div className="button-row"><button className="secondary" onClick={verify} disabled={!!busy || !ready || !(generated || (proofFile && signalsFile)) || !destination}>Check proof</button><button onClick={claim} disabled={!!busy || !ready || !account || !(generated || (proofFile && signalsFile)) || !destination}>Submit claim →</button></div>{proofResult && <p className="inline-success">{proofResult}</p>}</div>}
    </section></div><div className={`notice ${notice.error ? "error" : ""}`} role="status" aria-live="polite">{busy && <span className="spinner"/>}{notice.text}</div><footer><span>PROXY ADDRESS · TESTNET PROTOTYPE</span><p>Deposits, payout addresses and transaction metadata are public. The verifier has administrator upgrade authority. Use testnet funds only.</p></footer>
  </main>;
}



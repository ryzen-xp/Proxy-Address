import { useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Buffer } from "buffer";
import { Networks, StrKey } from "@stellar/stellar-sdk";
import { getAddress, getNetworkDetails, isAllowed, isConnected, requestAccess, signTransaction } from "@stellar/freighter-api";
import { Client as PoolClient, type State } from "./bindings/pool";
import { Client as VerifierClient } from "./bindings/verifier";
import artifacts from "../../caatinga.artifacts.json";
import "./style.css";

type Note = { pool: string; domain: string; secret: string; commitment: string };
type Tab = "receive" | "send" | "claim";
type Notice = { text: string; error?: boolean };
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
  if (leaves.length > 256) throw new Error("Pool capacity exceeded.");
  let nodes = [...leaves, ...Array(256 - leaves.length).fill("0")];
  const levels = [nodes];
  for (let depth = 0; depth < 8; depth++) {
    const next = await Promise.all(Array.from({ length: nodes.length / 2 }, (_, index) => hash("4", nodes[index * 2], nodes[index * 2 + 1])));
    levels.push(next); nodes = next;
  }
  return { root: nodes[0], path(index: number) {
    const siblings: string[] = [], directions: string[] = [];
    for (let depth = 0; depth < 8; depth++) {
      siblings.push(levels[depth][index ^ 1]); directions.push(String(index & 1)); index >>= 1;
    }
    return { siblings, directions };
  } };
}
function poolClient(account?: string) {
  return new PoolClient({ contractId: poolId, networkPassphrase: Networks.TESTNET, rpcUrl,
    ...(account ? { publicKey: account } : {}),
    signTransaction: async (xdr: string) => {
      if (!account) throw new Error("Connect Freighter before signing.");
      const network = await getNetworkDetails();
      if (network.error || network.networkPassphrase !== Networks.TESTNET) throw new Error("Switch Freighter to Stellar testnet.");
      const signed = await signTransaction(xdr, { networkPassphrase: Networks.TESTNET, address: account });
      if (signed.error) throw new Error(signed.error.message);
      return signed;
    },
  });
}
function verifierClient() { return new VerifierClient({ contractId: verifierId, rpcUrl, networkPassphrase: Networks.TESTNET }); }
function explain(error: unknown) { return error instanceof Error ? error.message : String(error); }

function App() {
  const [tab, setTab] = useState<Tab>("receive");
  const [account, setAccount] = useState("");
  const [walletPresent, setWalletPresent] = useState<boolean | null>(null);
  const [state, setState] = useState<State | null>(null);
  const [ready, setReady] = useState<boolean | null>(null);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState<Notice>({ text: "Connecting to Stellar testnet…" });
  const [note, setNote] = useState<Note | null>(null);
  const [invoice, setInvoice] = useState("");
  const [payInvoice, setPayInvoice] = useState("");
  const [destination, setDestination] = useState("");
  const [proofFile, setProofFile] = useState<File>();
  const [signalsFile, setSignalsFile] = useState<File>();
  const [proofResult, setProofResult] = useState("");
  const [generated, setGenerated] = useState<{ proof: unknown; publicSignals: string[] } | null>(null);
  const [digest, setDigest] = useState("");
  const [walletError, setWalletError] = useState("");

  const refresh = useCallback(async () => {
    const [pool, verifier] = await Promise.all([poolClient().state(), verifierClient().is_ready()]);
    if (pool.result.verifier !== verifierId) throw new Error("Pool verifier does not match deployment artifacts.");
    setState(pool.result); setReady(verifier.result);
    return { pool: pool.result, verifierReady: verifier.result };
  }, []);
  useEffect(() => {
    let active = true;
    Promise.all([isConnected(), isAllowed(), getAddress()]).then(async ([connected, allowed, address]) => {
      if (!active) return;
      setWalletPresent(connected.isConnected);
      if (connected.isConnected && allowed.isAllowed && address.address) {
        const network = await getNetworkDetails();
        if (network.networkPassphrase === Networks.TESTNET) setAccount(address.address);
      }
    }).catch(() => { if (active) setWalletPresent(false); });
    refresh().then(() => { if (active) setNotice({ text: "Pool loaded. Choose a task to get started." }); })
      .catch(error => { if (active) setNotice({ text: `Could not load testnet pool: ${explain(error)}. Try Refresh pool.`, error: true }); });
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
    const present = await isConnected();
    if (!present.isConnected) throw new Error("Install the Freighter wallet extension, then reload this page.");
    const result = await requestAccess();
    if (result.error || !result.address) throw new Error(result.error?.message ?? "Wallet connection declined.");
    const network = await getNetworkDetails();
    if (network.error || network.networkPassphrase !== Networks.TESTNET) { setWalletError("Switch Freighter to Testnet, then reconnect."); throw new Error("Switch Freighter to Stellar testnet."); }
    setWalletError(""); setAccount(result.address);
    return "Freighter connected on Stellar testnet.";
  });
  const requireWallet = async () => {
    if (!account) throw new Error("Connect a funded Freighter wallet first.");
    const network = await getNetworkDetails();
    if (network.error || network.networkPassphrase !== Networks.TESTNET) throw new Error("Switch Freighter to Stellar testnet.");
    return account;
  };
  const createNote = () => run("Creating payment code", async () => {
    const { pool } = await refresh();
    let secret: string;
    do { secret = decimal(crypto.getRandomValues(new Uint8Array(31))); } while (secret === "0");
    const domain = decimal(pool.domain);
    const commitment = await hash("1", domain, secret);
    const next = { pool: poolId, domain, secret, commitment };
    setNote(next); setInvoice(JSON.stringify({ version: 1, network: "testnet", pool: poolId, domain, commitment }, null, 2));
    return "Payment code created. Download its private note before leaving this page.";
  });
  const restoreNote = (file?: File) => run("Restoring private note", async () => {
    const candidate: Note = await readJson(file);
    const { pool } = await refresh();
    if (candidate.pool !== poolId || candidate.domain !== decimal(pool.domain)) throw new Error("This note belongs to a different pool.");
    if (field(candidate.secret) === 0n || candidate.commitment !== await hash("1", candidate.domain, candidate.secret)) throw new Error("The private note is invalid.");
    setNote(candidate); setInvoice(JSON.stringify({ version: 1, network: "testnet", pool: poolId, domain: candidate.domain, commitment: candidate.commitment }, null, 2));
    return "Private note restored. You can share its payment code or prepare a claim.";
  });
  const deposit = () => run("Sending payment", async () => {
    const wallet = await requireWallet();
    const { pool, verifierReady } = await refresh();
    if (!verifierReady) throw new Error("Verifier setup is pending. Payments are disabled until the key is installed.");
    let parsed: { version?: number; network?: string; pool?: string; domain?: string; commitment?: string };
    try { parsed = JSON.parse(payInvoice); } catch { throw new Error("Paste a valid payment code JSON."); }
    if (parsed.version !== 1 || parsed.network !== "testnet" || parsed.pool !== poolId || parsed.domain !== decimal(pool.domain)) throw new Error("Payment code does not belong to this testnet pool.");
    const commitment = fieldBytes(parsed.commitment ?? "");
    if (field(parsed.commitment!) === 0n) throw new Error("Payment code has a zero commitment.");
    if (pool.leaves.length >= 256) throw new Error("Pool is full.");
    if (pool.leaves.some(leaf => decimal(leaf) === parsed.commitment)) throw new Error("This payment code has already been funded.");
    const tx = await poolClient(wallet).deposit({ payer: wallet, commitment });
    const sent = await tx.signAndSend();
    await refresh();
    return `10 test XLM deposited. Transaction: ${sent.sendTransactionResponse?.hash ?? "confirmed"}`;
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
    const leaves = pool.leaves.map(decimal);
    const index = leaves.indexOf(note.commitment);
    if (index < 0) throw new Error("This note has not been funded in the pool.");
    const destinationValue = decimal((await poolClient().destination_digest({ destination: destination.trim() })).result);
    setDigest(destinationValue);
    const membership = await tree(leaves);
    if (!pool.roots.some(root => decimal(root) === membership.root)) throw new Error("Current pool root is not accepted by the contract.");
    const nullifier = await hash("2", note.domain, note.secret);
    if (pool.spent.some(item => decimal(item) === nullifier)) throw new Error("This note has already been claimed.");
    const tag = await hash("3", note.domain, note.secret, destinationValue);
    return { domain: note.domain, root: membership.root, nullifier, destinationDigest: destinationValue, tag, secret: note.secret, ...membership.path(index) };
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
    setProofResult("Proof generated locally");
    return "Proof generated on this machine. Check it, then submit the claim with Freighter.";
  });
  const parseProof = async () => {
    const proof = generated ? generated.proof : await readJson(proofFile);
    const signals: string[] = generated ? generated.publicSignals : await readJson(signalsFile);
    if (proof.curve !== "bls12381" || proof.protocol !== "groth16" || !Array.isArray(signals) || signals.length !== 5) throw new Error("Choose a BLS12-381 Groth16 proof and five public signals.");
    signals.forEach(field);
    const coordinate = (value: string) => {
      if (typeof value !== "string" || !/^[0-9]+$/.test(value) || BigInt(value) >= 1n << 384n) throw new Error("Invalid proof coordinate.");
      return Buffer.from(BigInt(value).toString(16).padStart(96, "0"), "hex");
    };
    const g1 = (point: string[]) => Buffer.concat([coordinate(point[0]), coordinate(point[1])]);
    const g2 = (point: string[][]) => Buffer.concat([coordinate(point[0][1]), coordinate(point[0][0]), coordinate(point[1][1]), coordinate(point[1][0])]);
    const { pool, verifierReady } = await refresh();
    if (!verifierReady) throw new Error("Verifier setup is pending. Claims are disabled until the key is installed.");
    if (!(StrKey.isValidEd25519PublicKey(destination.trim()) || StrKey.isValidContract(destination.trim()))) throw new Error("Enter a valid payout address.");
    const target = decimal((await poolClient().destination_digest({ destination: destination.trim() })).result);
    if (signals[0] !== decimal(pool.domain) || signals[3] !== target) throw new Error("Proof does not match this pool and payout address.");
    if (!pool.roots.some(root => decimal(root) === signals[1])) throw new Error("Proof root expired. Prepare and prove a new claim.");
    if (pool.spent.some(item => decimal(item) === signals[2])) throw new Error("This note was already claimed.");
    return { proof: { a: g1(proof.pi_a), b: g2(proof.pi_b), c: g1(proof.pi_c) }, signals };
  };
  const verify = () => run("Checking proof", async () => {
    const { proof, signals } = await parseProof();
    const result = (await verifierClient().verify_proof_embedded({ proof, pub_signals: signals.map(BigInt) })).result;
    if (!result.unwrap()) throw new Error("Verifier rejected this proof.");
    setProofResult("Proof accepted in simulation");
    return "Proof accepted in simulation. You can submit the claim with Freighter.";
  });
  const claim = () => run("Submitting claim", async () => {
    const wallet = await requireWallet();
    const { proof, signals } = await parseProof();
    const tx = await poolClient(wallet).claim({ proof, destination: destination.trim(), root: fieldBytes(signals[1]), nullifier: fieldBytes(signals[2]), tag: fieldBytes(signals[4]) });
    const sent = await tx.signAndSend();
    await refresh();
    setProofResult("Claim submitted");
    return `Claim confirmed. Transaction: ${sent.sendTransactionResponse?.hash ?? "confirmed"}`;
  });
  const readiness = ready === null ? "Checking verifier" : ready ? "Verifier ready" : "Verifier key pending";
  const paid = note && state?.leaves.some(leaf => decimal(leaf) === note.commitment);
  return <main>
    <header className="site-header"><a className="brand" href="#top"><span className="brand-mark">◈</span> PROXY<span>ADDRESS</span></a><div className="header-right"><span className="network-pill"><i/> STELLAR TESTNET</span><button className="wallet-button" onClick={connect} disabled={!!busy}>{account ? short(account) : "Connect Freighter ↗"}</button></div></header>
    <div id="top" className="hero"><div className="eyebrow">PRIVATE PAYMENTS · PUBLIC NETWORK</div><h1>Receive without revealing<br/><em>your wallet.</em></h1><p>Create a payment code, let someone fund it with 10 test XLM, then claim it to the address you choose.</p></div>
    <div className="dashboard"><section className="pool-card"><div className="section-heading"><div><span className="eyebrow">LIVE CONTRACT</span><h2>Shared payment pool</h2></div><span className={`readiness ${ready ? "ready" : "pending"}`}>{readiness}</span></div><div className="metrics"><div><strong>10 <small>XLM</small></strong><span>per payment</span></div><div><strong>{state?.leaves.length ?? "—"}<small> / 256</small></strong><span>deposits</span></div><div><strong>{state?.spent.length ?? "—"}</strong><span>claims</span></div></div><div className="pool-meta"><div><span>Pool contract</span><code title={poolId}>{short(poolId)}</code></div><div><span>Verifier contract</span><code title={verifierId}>{short(verifierId)}</code></div><div><span>Connected wallet</span><code>{account ? short(account) : "Not connected"}</code></div></div><button className="text-button" onClick={() => run("Refreshing pool", async () => { await refresh(); return "Pool is up to date."; })} disabled={!!busy}>↻ Refresh pool</button>{walletPresent === false && <p className="inline-help">Freighter is not installed. <a href="https://freighter.app/" target="_blank" rel="noreferrer">Get Freighter ↗</a></p>}{walletError && <p className="inline-error">{walletError}</p>}{ready === false && <p className="setup-note">The deployed verifier still needs its proof key. Payment and claim submissions are paused until the contract is upgraded.</p>}</section>
    <section className="flow-card"><span className="eyebrow">YOUR WORKFLOW</span><h2>Choose what you want to do</h2><nav className="tabs" aria-label="Payment tasks">{(["receive", "send", "claim"] as const).map((item, i) => <button key={item} className={tab === item ? "active" : ""} onClick={() => setTab(item)} aria-current={tab === item ? "step" : undefined}><span>0{i + 1}</span>{item === "receive" ? "Receive" : item === "send" ? "Send" : "Claim"}</button>)}</nav>
    {tab === "receive" && <div className="panel"><h3>Create a payment code</h3><p>Share the public code with the payer. Keep the private note to claim the funds later.</p><div className="button-row"><button onClick={createNote} disabled={!!busy || !state}>Create payment code</button><button className="secondary" onClick={() => note && saveJson(`private-note-${note.commitment}.json`, note)} disabled={!note || !!busy}>Download private note</button></div><label htmlFor="restore-note">Already have a private note?</label><input id="restore-note" type="file" accept=".json,application/json" onChange={event => { if (event.target.files?.[0]) void restoreNote(event.target.files[0]); }}/>{invoice && <div className="result-box"><div className="result-heading"><strong>Public payment code</strong><button className="text-button" onClick={() => run("Copying code", async () => { await navigator.clipboard.writeText(invoice); return "Payment code copied."; })}>Copy code ↗</button></div><textarea aria-label="Public payment code" value={invoice} readOnly rows={5}/><span>{paid ? "Funded on testnet" : "Awaiting deposit"}</span></div>}<p className="fine-print">The secret stays in this tab. Download the private note before closing it. Anyone with the private note can claim the payment.</p></div>}
    {tab === "send" && <div className="panel"><h3>Send a private payment</h3><p>Paste the recipient's public code. Freighter will ask you to approve exactly 10 test XLM.</p><label htmlFor="pay-code">Payment code</label><textarea id="pay-code" value={payInvoice} onChange={event => setPayInvoice(event.target.value)} placeholder="Paste payment code JSON" rows={6}/><div className="button-row"><button onClick={deposit} disabled={!!busy || !account || !ready || !payInvoice}>Send 10 test XLM →</button></div>{!account && <p className="inline-help">Connect a funded Freighter wallet on testnet to send.</p>}{ready === false && <p className="inline-help">Sending opens when the verifier key is installed.</p>}</div>}
    {tab === "claim" && <div className="panel"><h3>Claim your payment</h3><p>Choose a payout address. Prepare the private claim, generate its proof locally, then submit with Freighter.</p><label htmlFor="destination">Payout address</label><input id="destination" value={destination} onChange={event => { setDestination(event.target.value); setDigest(""); setProofResult(""); setGenerated(null); }} placeholder="G… or C…"/><div className="button-row"><button className="secondary" onClick={destinationDigest} disabled={!!busy || !destination}>Get destination digest</button><button onClick={generateProof} disabled={!!busy || !note || !destination || !state}>Generate proof locally</button><button className="secondary" onClick={witness} disabled={!!busy || !note || !destination || !state}>Download claim input</button></div>{digest && <div className="result-box"><strong>Destination digest</strong><code>{digest}</code></div>}<div className="proving-step"><span className="eyebrow">LOCAL PROVING STEP</span><p>The local prover needs the completed key from <code>npm run zk:build</code>. If it is unavailable, download the claim input, save it as <code>circuits/input.json</code>, run <code>npm run zk:prove</code>, then upload <code>proof.json</code> and <code>public.json</code> below. Keep claim input private.</p></div><div className="file-grid"><div><label htmlFor="proof">proof.json</label><input id="proof" type="file" accept=".json,application/json" onChange={event => { setProofFile(event.target.files?.[0]); setGenerated(null); }}/></div><div><label htmlFor="signals">public.json</label><input id="signals" type="file" accept=".json,application/json" onChange={event => { setSignalsFile(event.target.files?.[0]); setGenerated(null); }}/></div></div><div className="button-row"><button className="secondary" onClick={verify} disabled={!!busy || !ready || !(generated || (proofFile && signalsFile)) || !destination}>Check proof</button><button onClick={claim} disabled={!!busy || !ready || !account || !(generated || (proofFile && signalsFile)) || !destination}>Submit claim →</button></div>{proofResult && <p className="inline-success">{proofResult}</p>}</div>}
    </section></div><div className={`notice ${notice.error ? "error" : ""}`} role="status" aria-live="polite">{busy && <span className="spinner"/>}{notice.text}</div><footer><span>PROXY ADDRESS · TESTNET PROTOTYPE</span><p>Deposits, payout addresses and transaction metadata are public. The verifier has administrator upgrade authority. Use testnet funds only.</p></footer>
  </main>;
}

createRoot(document.getElementById("app")!).render(<App />);

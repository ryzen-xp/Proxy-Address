<h1 align="center">Proxy-Address</h1>

<p align="center">
  Receive Stellar payments without sharing your main wallet address.
</p>

<p align="center">
  Stellar Testnet · Soroban · Caatinga · Zero-Knowledge Proofs
</p>

<p align="center">
  <a href="docs/architecture.md">Architecture</a> ·
  <a href="docs/threat-model.md">Privacy &amp; Security</a> ·
  <a href="docs/bounty.md">Bounty Brief</a> ·
  <a href="#getting-started">Getting Started</a>
</p>

## Overview

Proxy-Address is a Stellar testnet payment prototype. A recipient creates a one-time payment code containing a public commitment. A sender funds that commitment through a shared Soroban pool. The recipient then generates a zero-knowledge proof to claim one funded deposit without revealing which deposit belongs to them.

The updated test pool accepts a payer-chosen positive XLM amount, to seven decimal places, and supports **4 deposits**. This small capacity makes the testnet proof setup faster; a larger pool requires a new circuit key and deployment. The currently deployed testnet pool still has the old fixed-amount interface and must be replaced before this app can send payments. A payment code works through this application's contract flow. It is not a standard Stellar account address.

## How it works

1. **Create a payment code.** The recipient generates a secret locally and shares its public commitment.
2. **Fund the payment.** The sender authorizes a deposit into the pool, which records the commitment in a Merkle tree.
3. **Generate a claim proof.** The recipient proves ownership of a funded commitment and binds the claim to a payout address.
4. **Receive the payout.** The pool verifies the proof, records a nullifier to prevent reuse, and transfers the deposited amount to the chosen address.

```mermaid
flowchart LR
    Recipient[Recipient] -->|Public payment code| Sender[Sender]
    Sender -->|Chosen XLM amount and commitment| Pool[Soroban pool]
    Recipient -->|Proof bound to payout address| Pool
    Pool -->|Check proof| Verifier[ZK verifier]
    Verifier -->|Valid result| Pool
    Pool -->|Record nullifier and pay| Destination[Payout address]
```

## Implementation status

| Component | Current state |
| --- | --- |
| Custom claim circuit | Compiled with 754,855 constraints |
| Local witness checks | Valid input accepted; altered destination, root, nullifier and amount rejected |
| Soroban pool | Implemented; WASM built through Caatinga |
| Pool tests | Shared Merkle-root vector, duplicate rejection and insufficient-funds rollback verified |
| Note and claim-input scripts | Implemented |
| Development proving keys | Completion pending; proof artifacts are not yet present |
| Generated-proof verification | Test script provided; successful run pending |
| Testnet deployment | Old fixed-amount pool and placeholder verifier deployed; new pool and key pending |
| On-chain proof evidence | Pending completed verifier key |
| Testing app | Next.js + Stellar Wallets Kit, generated bindings, artifact-based addresses; payments gated on verifier readiness |

The available interfaces are a local testing frontend and the developer CLI workflow below. The bounty submission still needs completed proof tests, testnet transaction evidence, a public repository link and a demo video.

## Privacy and trust assumptions

The intended privacy guarantee is that a claim proof hides which eligible deposit it spends. Deposits, payout addresses, amounts, transaction times and submitting accounts remain public. A single deposit in the pool can reveal the link by elimination. A distinctive amount can also link a deposit to its claim; timing or later wallet activity can reveal further associations.

Note secrets stay on the recipient's device. Losing a secret can make its funds inaccessible, while sharing it gives another person the ability to claim those funds. Ordinary Stellar balances remain visible for known accounts.

The current verifier retains Caatinga's administrator upgrade function, so the pool trusts that upgrade authority. The proving-key setup is a development ceremony intended for testnet. See the [threat model](docs/threat-model.md) for the full assumptions and limitations.

## Technology

| Layer | Implementation |
| --- | --- |
| Network | Stellar testnet |
| Contracts | Rust and Soroban SDK 27.0.6 |
| Build and deployment | Caatinga CLI 3.14.1 |
| Circuit | Circom with Groth16 on BLS12-381 |
| Hashing | SHA-256 truncated to 248 bits with explicit domain prefixes |
| Local tools | Node.js scripts, snarkjs setup, and snarkrs proving |

## Repository structure

```text
circuits/                 Custom claim circuit
contracts/pool/           Deposit, root history, nullifier and payout logic
contracts/verifier/       Caatinga Groth16 verifier scaffold
scripts/                  Notes, fixtures, claim inputs and proof checks
test/                     Local note and Merkle-tree tests
docs/                     Architecture, threat model and bounty documentation
caatinga.config.ts        Circuit, contract and testnet configuration
caatinga.artifacts.json   Caatinga-managed deployment records
```

Generated proving artifacts live in `.artifacts/`. Private notes live in `.private/`. Both directories and `circuits/input.json` are excluded from Git.

## Documentation

- [Frontend testing guide](docs/frontend.md)
- [Architecture and payment diagrams](docs/architecture.md)
- [Circuit specification and encodings](docs/circuit.md)
- [Threat model](docs/threat-model.md)
- [Build and deployment details](docs/build-and-deploy.md)
- [Test plan and recorded results](docs/testing.md)
- [Bounty submission checklist and demo outline](docs/submission.md)
- [Caatinga friction log](docs/caatinga-friction.md)

## Getting started

Run the following commands from the repository root. The deployment command uses Bash-style environment variables.

### 1. Prepare your environment

The initial implementation used Node.js 24, npm 11, Rust 1.100 and Stellar CLI 27.0.0. Install these tools and the Rust WASM target before building contracts.

```sh
node --version
npm --version
rustc --version
stellar --version
rustup target add wasm32v1-none
npm ci
npm run doctor
```

Caatinga is installed locally through `@caatinga/cli`. Use the npm scripts or `npx ctg` from this repository after installation.

### 2. Start the testing frontend

```sh
npm run dev
```

Open the displayed localhost URL. Choose a funded Stellar testnet wallet from the wallet picker. The app reads deployed addresses from caatinga.artifacts.json and uses clients generated by Caatinga in src/bindings.

The deployed verifier currently reports that its circuit key is pending. The updated app pauses payment actions until the flexible-amount pool is deployed and the verifier is upgraded with the new key. See the [frontend guide](docs/frontend.md) for the full flow.

To regenerate bindings or build the frontend for hosting, run npm run bindings or npm run app.

### 3. Run the local tests

```sh
npm test
```

This runs note utility tests and Soroban pool tests. To run only the Node.js tests, use `npm run test:notes`.

### 4. Build and exercise the ZK circuit

```sh
npm run fixture
npm run zk:install-prover
npm run zk:build
npm run test:witness
npm run zk:prove
npm run test:proof
```

`fixture` creates a witness with public synthetic secrets for local testing. `zk:install-prover` builds a pinned [snarkrs](https://github.com/zemse/snarkrs) revision into the ignored `.tools` directory. It needs Rust and may take several minutes the first time. `zk:build` compiles the BLS12-381 circuit, runs the development ceremony and embeds the verification key into the verifier source. It still uses Caatinga's setup. `zk:prove` and the local Claim page use snarkrs to generate proofs compatible with that key and the existing Soroban verifier. The first setup run creates large proving artifacts. The four-deposit test circuit has 392,467 constraints, down from 754,855, but still requires a substantial Groth16 setup. Proof time depends on the machine and can only be measured after setup completes. Do not deploy until it finishes and the sample proof passes.

Wait for each command to succeed before running the next. `test:witness` checks circuit constraints. `test:proof` checks an actual generated proof and verifies that changing its bound destination causes rejection. A missing key or proof is a failed prerequisite.

Running `npm run fixture` replaces `circuits/input.json`. Keep a separate backup of any private note before switching between synthetic tests and your own claims.

### 5. Build and deploy the contracts

After the ZK build and proof checks succeed, build both contracts.

```sh
npm run build
```

For testnet deployment, configure and fund a Stellar CLI identity first. Replace `your-testnet-identity` with its alias.

```sh
CAATINGA_SOURCE=your-testnet-identity npm run deploy
```

The script deploys the verifier and then the updated pool through Caatinga. Configuration fixes the testnet XLM asset and resolves the verifier ID through Caatinga artifacts. The earlier fixed-amount contracts were deployed with the admin identity. The updated variable-amount pool, matching verifier key and proof transaction evidence are still pending. Preserve the generated artifact file and record the resulting transaction links.

### 6. Create a payment code

After deployment, obtain the pool contract ID and the domain from its `state` method. Convert the domain from its contract byte representation to a decimal integer. Replace the uppercase arguments below with those values.

```sh
node scripts/create-note.mjs POOL_CONTRACT DOMAIN_DECIMAL
```

The command prints the public invoice and saves the private note as `.private/<commitment>.json`. Share the public invoice with the sender and keep the note secret backed up privately.

Funding the invoice requires invoking the pool's `deposit` method with the sender's authorization. The testing app provides this action once the verifier is ready.

### 7. Prepare a claim for a funded note

Download a pool snapshot from the app’s advanced claim options, or fetch `state` and save `pool`, `domain`, `commitments` and `amounts` as decimal strings in on-chain order. Obtain the destination digest by calling the pool's `destination_digest` method for the intended payout address and converting its result to decimal.

```sh
node scripts/prepare-claim.mjs PRIVATE_NOTE POOL_SNAPSHOT DESTINATION_DIGEST_DECIMAL
npm run zk:prove
npm run test:proof
```

`PRIVATE_NOTE` and `POOL_SNAPSHOT` are paths to your JSON files. The script checks the pool and domain, finds the funded commitment and writes the private witness to `circuits/input.json`. The computed root must still be accepted by the pool when the claim is submitted.

Upload the generated proof.json and public.json to the testing app to verify by simulation and submit a claim after verifier readiness is confirmed. The release checklist tracks the remaining on-chain verification and payout demo.

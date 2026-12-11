# Architecture

The payment code is an app-specific invoice. It carries the network, pool identifier and a commitment derived from a secret Bob keeps. Alice opens it in Proxy-Address and authorizes a deposit. Pasting the code into a standard Stellar payment form would not execute the deposit contract.

## Components

```mermaid
flowchart LR
    B[Bob's device] -->|Public payment code| A[Alice's wallet and app]
    A -->|Authorize deposit| P[Soroban pool]
    P <-->|Transfer chosen XLM amount| T[Stellar Asset Contract]
    P -->|Ordered public commitments| I[Ledger reader]
    I -->|Tree path and root| B
    B -->|Proof and public inputs| R[Transaction submitter]
    R -->|Claim| P
    P -->|Verify with fixed circuit key| V[Soroban verifier]
    T -->|Payout| D[Bob's chosen account]
```

Bob's device creates the note, stores a private backup and runs the prover locally. A ledger reader can rebuild the tree from ordered deposit events. For the demo, fetch the whole small tree and find the path locally. Asking a remote reader for Bob's exact leaf would disclose which deposit interests him.

## One payment

```mermaid
sequenceDiagram
    actor Bob
    actor Alice
    participant P as Pool
    participant T as Asset contract
    participant S as Submitter
    participant V as Verifier
    Bob->>Alice: Send code containing commitment
    Alice->>P: Authorize deposit for commitment
    P->>T: Transfer chosen amount from Alice to pool
    P->>P: Append leaf and record new root
    P-->>Bob: Public deposit history
    Bob->>Bob: Build path and prove claim for destination
    Bob->>S: Send proof and public claim fields
    S->>P: Submit claim
    P->>V: Verify public inputs and proof
    alt Valid proof, accepted root and unused nullifier
        P->>P: Mark nullifier spent
        P->>T: Transfer chosen amount to destination
    else Check fails
        P-->>S: Reject without spending or paying
    end
```

## Contract responsibilities

| Proposed entry point | Required behavior |
| --- | --- |
| Pool initialization | Set the network/pool domain, asset, tree parameters and verifier once. Bind deployment to the intended verification key. |
| deposit(payer, commitment, amount) | Require payer authorization. Reject duplicate or invalid commitments and a full tree. Transfer the chosen positive amount, append the amount-bound leaf, persist the root and emit the leaf index and commitment in the same transaction. |
| claim(root, nullifier, destination, tag, amount, proof) | Rebuild the public inputs using pool configuration and the supplied payout address. Check the root and nullifier. Require a positive verifier result, mark the nullifier spent and pay the bound destination atomically. |
| Verifier | Check the proof against the deployed circuit key and the exact public signal order. A false result or verification error must prevent payout. |

## State and recovery

```mermaid
stateDiagram-v2
    [*] --> Created: Device generates note
    Created --> Funded: Deposit confirmed
    Funded --> Funded: Rejected claim
    Funded --> Paid: Valid claim and successful transfer
    Paid --> Paid: Replay rejected
```

These are wallet-visible stages. The contract stores commitments and spent nullifiers separately. Recording a spent flag on the corresponding leaf would disclose the link the proof hides.

Use an append-only tree and a bounded history of accepted roots so a new deposit need not immediately invalidate a pending proof. If a root expires from that history, rebuild the path and prove against a newer root. The four-deposit test implementation stores leaves, the last 16 roots and spent nullifiers together in contract instance storage. Mutations extend the instance TTL. Restoring an archived instance restores the complete spent set. A missing state record causes an error. This deliberately bounds the test pool; supporting larger pools needs a new circuit key, deployment, separate storage and resource measurements.

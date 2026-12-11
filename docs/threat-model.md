# Threat model

The privacy claim concerns an observer of the public ledger. Given several plausible deposits, a valid proof establishes ownership of one of them without identifying its leaf. Real-world anonymity also depends on how the users acquired funds, submitted the claim and used the payout.

| Observer or failure | Exposure or consequence | Design response and limit |
| --- | --- | --- |
| Public ledger observer | Sees payer, pool, chosen amount, deposit times, commitments, claim times, submitter and payout address. A pool with one deposit reveals the link by elimination. | Distinctive amounts can directly link a deposit to its claim. Show this limitation in the app and demo. Timing and later wallet activity can still narrow the set. |
| Sender | Knows the code and whoever received it through the communication channel. | The code includes no main account address. The app cannot hide an off-chain conversation from its participants. |
| Submitter or RPC provider | May learn IP address, time and public claim data. A main wallet used as submitter reveals that wallet's involvement. | Prove locally. A separate submitter can pay fees, but may still log or censor requests. |
| Someone copies a proof | Can resubmit the authorized payout. | Bind the destination inside the circuit. Mark the nullifier spent atomically. A copied proof can only pay the same destination once. |
| Note secret stolen or lost | A thief can authorize a payout, or the owner can lose access to the funds. | Back up the note privately. Exclude secrets from URLs, analytics, logs, repository fixtures for real notes, and recordings. |
| Incorrect circuit, deployment or state recovery | May allow invalid claims or lock funds. | Pin the verifier key and artifact versions, test mismatched inputs, preserve spent state, and document any proving setup assumptions. The demo uses testnet assets. |

Ordinary Stellar balances remain observable for known public accounts. Withdrawing to a known main account exposes the destination. The app never needs the user's Stellar secret key to prove a claim. A wallet signs the sender's ordinary deposit authorization.

The generated Caatinga verifier currently has an administrator who can upgrade its WASM. The pool trusts that verifier address. An administrator who replaces verification logic can compromise funds. Remove or explicitly govern this upgrade authority before making a trustless claim. The current proving-key ceremony is a local development ceremony and requires trusting its setup. No production security claim is made.

The four-deposit SHA-256 test circuit has 392,467 constraints, down from 754,855 for the 256-deposit version. Ceremony generation, proof latency, instance storage size and on-chain resource use remain release measurements to capture.

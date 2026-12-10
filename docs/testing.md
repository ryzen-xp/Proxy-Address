# Verification plan

Use three distinct synthetic notes and two funded, eligible testnet payout accounts A and B. Record the pool balance, payout balances and nullifier state before each claim. Use a separate fee payer so transaction fees do not obscure the payout assertions.

| Case | Action | Expected result |
| --- | --- | --- |
| Funded deposit | Deposit one denomination with a fresh commitment | Payer debited, pool credited, exactly one leaf appended |
| Failed deposit | Repeat a commitment or use an unfunded payer | No transfer, no new leaf or root |
| Invalid proof for public inputs | Generate a valid proof for A. Before spending the note, pass the same proof with B's destination digest to the verifier, keeping other signals fixed. | Verifier returns false or explicitly rejects. Passing the same mismatch through the pool cannot pay B or consume the nullifier. |
| Valid claim | Submit the original proof and public inputs for A | Accepted. A receives exactly one denomination and the nullifier becomes spent. |
| Replay | Submit the original valid claim again | Pool rejects the spent nullifier. No additional payout. |
| Unauthorized root | Generate membership under a tree the pool has never accepted | Pool rejects the root even if membership verifies under that tree. |
| Transfer failure | Exercise a claim where the token payout fails | Whole claim rolls back, including the spent marker. |
| Encoding mismatch | Compare wallet, circuit and contract outputs for two distinct destinations | All implementations agree per destination and produce different destination digests across the pair. |

**Required automated test.** Assert the verifier accepts the baseline fixture and rejects the same well-formed proof after changing a bound public input. Fail the test on serialization, network or fixture errors rather than counting them as verifier rejection.

**Required on-chain evidence.** Submit both verifier invocations as testnet transactions and save their transaction hashes, ledger numbers and decoded outcomes. If a reverting call is stopped by CLI preflight, use a test harness contract that calls the actual verifier, handles its rejection and records the boolean outcome in a submitted transaction. Clearly label the harness and verifier IDs. A local simulation or replay rejection alone does not demonstrate on-chain invalid-proof rejection.

## Recorded local results — 2026-12-10

- Node note tests passed for canonical encodings, secret range, Merkle paths and destination-dependent authorization.
- The Soroban pool test passed for the shared JavaScript root vector, duplicate rejection and insufficient-funds rollback.
- snarkjs checked the synthetic witness against all 694,460 compiled constraints successfully.
- npm run test:witness passed for valid input and rejected altered destination, nullifier and root witnesses.
- Caatinga built the pool WASM successfully.
- npm run test:proof requires the completed development ceremony and generated proof. It has not yet run successfully. On-chain verifier results are still pending.

## Frontend and deployment checks

- Caatinga deployed the pool and verifier to Stellar testnet using the admin CLI identity and generated both TypeScript binding packages.
- Read pool.state and verifier.is_ready on testnet. The pool references the expected verifier; readiness is false while the development key is pending.
- npm run build:frontend passed TypeScript checking and the production Vite build.
- A Chromium smoke test loaded the real testnet pool, found no page errors, confirmed deposits were disabled while the verifier was unready, and generated a public invoice without exposing its secret.
- Freighter approval, signed deposits and claims remain untested while the embedded key is pending.

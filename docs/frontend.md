# Frontend testing

The Vite frontend uses Caatinga-generated clients under frontend/src/bindings. It imports the testnet pool and verifier IDs directly from the root caatinga.artifacts.json. Wallet signing uses Freighter. The Stellar CLI admin key is used only for deployment and never enters the browser.

## Run locally

From the repository root, run npm ci followed by npm run dev. Open the displayed localhost address. Connect a funded Freighter wallet configured for Stellar testnet.

The page supports reading pool state, creating public invoices and downloading private notes, exporting a pool snapshot, depositing a fixed payment, reading destination digests, verifying uploaded proofs by simulation, and submitting claims.

## Current deployment

Both contracts were deployed with the admin CLI identity on Stellar testnet. Caatinga artifacts contain the authoritative IDs and deployment metadata. The deployed verifier's is_ready method currently returns false while its circuit key is pending. The frontend disables deposits, proof checks and claims in that state. Pool reads and invoice creation remain available.

## Bindings and deployment

Run npm run bindings after a deployment or contract interface change. Caatinga writes both generated client packages into frontend/src/bindings. Do not manually edit the generated clients.

npm run build:frontend runs TypeScript checking and creates frontend/dist. npm run deploy uses the admin CLI identity by default and automatically generates bindings. Override CAATINGA_SOURCE to use another deployment identity.

When the existing ZK build finishes successfully, generate and check a fixture proof using npm run zk:prove and npm run test:proof. Then run npx ctg upgrade verifier --network testnet --source admin --generate. Caatinga rebuilds the verifier with its embedded key, upgrades the same contract ID, updates artifacts and refreshes bindings. Confirm is_ready returns true before testing payments.

## Payment testing

1. Create a payment code and download its private note before reloading the page.
2. Share the public invoice JSON. The payer pastes it under Send and approves the 10 test XLM deposit in Freighter.
3. Download the complete pool snapshot. Enter the intended payout address and obtain its destination digest.
4. Run node scripts/prepare-claim.mjs PRIVATE_NOTE POOL_SNAPSHOT DESTINATION_DIGEST_DECIMAL, followed by npm run zk:prove and npm run test:proof.
5. Select .artifacts/zk/main/proof.json and public.json in the frontend. Keep the payout address identical to the one used for proof generation.
6. Check the proof by simulation, then submit the claim with Freighter and wait for confirmation.

The connected wallet pays the claim transaction fee and is public. This initial testing interface has no independent relayer. The browser keeps a newly generated secret in memory until the page is closed. Downloaded note files are sensitive, unencrypted backups.

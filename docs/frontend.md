# Frontend testing

The Next.js site has Home, Receive, Send and Claim pages and uses contract clients under src/bindings. It imports the testnet pool and verifier IDs directly from the root caatinga.artifacts.json. Wallet signing uses Stellar Wallets Kit, so users can choose from its supported providers. The Stellar CLI admin key is used only for deployment and never enters the browser.

## Run locally

From the repository root, run npm ci followed by npm run start. Open the displayed localhost address. Choose a funded wallet configured for Stellar testnet.

The site supports reading pool state, creating and copying public invoices, automatically saving private notes in IndexedDB, optional backups and restores, preparing a private claim input from the live pool, depositing a chosen payment amount, reading destination digests, generating a proof locally when the key is available, verifying proofs by simulation, and submitting claims.

## Current deployment

Both contracts were deployed with the admin CLI identity on Stellar testnet. Caatinga artifacts contain the authoritative IDs and deployment metadata. The currently deployed pool uses the old fixed-amount interface, and the deployed verifier has no completed key. The updated app reads the old pool’s deposit and claim counts, and pauses new payment codes, deposits and claims until a variable-amount pool is deployed and the verifier key is installed. Notes for the old pool do not carry over to a new pool.

## Bindings and deployment

The pool binding in the app was generated from the updated local WASM. After deploying the variable-amount pool, run npm run bindings to regenerate clients from the new on-chain contracts. Running it before the new deployment would restore the old pool interface.

npm run app builds the Next.js site; npm run preview serves that production build. npm run deploy uses the admin CLI identity by default and automatically generates bindings. Override CAATINGA_SOURCE to use another deployment identity.

When the existing ZK build finishes successfully, generate and check a fixture proof using npm run zk:prove and npm run test:proof. Then run npx ctg upgrade verifier --network testnet --source admin --generate. Caatinga rebuilds the verifier with its embedded key, upgrades the same contract ID, updates artifacts and refreshes bindings. Confirm is_ready returns true before testing payments.

## Payment testing

1. Create a payment code and download its private note before reloading the page.
2. Share the public payment code. The payer pastes it under Send, chooses an XLM amount, reviews it, and approves the deposit in the selected wallet.
3. Restore the private note in the Claim tab, enter the intended payout address and download the private claim input. The app checks the current pool root and spent set.
4. Run npm run zk:install-prover once, then select Generate proof locally. This uses snarkrs on the development server at 127.0.0.1 and the proving artifacts under .artifacts/zk/main. If the key is unavailable, place the downloaded claim input at circuits/input.json after running npm run zk:build, run npm run zk:prove and npm run test:proof, then select .artifacts/zk/main/proof.json and public.json in the app. Keep claim input and the private note secret.
5. Keep the payout address identical to the one used for proof generation.
6. Check the proof by simulation, then submit the claim with the selected wallet and wait for confirmation.

The connected wallet pays the claim transaction fee and is public. This initial testing interface has no independent relayer. Amounts are public on the ledger; a distinctive amount can reveal the link between a deposit and a claim. Private notes are saved automatically in this browser using IndexedDB. Clearing browser data removes them, and they are not encrypted at rest; users can optionally download a backup. Local proof generation sends the claim input to the development server on your own machine; do not expose that server on a public interface. Static hosting does not include the local proving endpoint. Downloaded note files and claim inputs are sensitive, unencrypted backups.

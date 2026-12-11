# Implementation and testnet deployment

This is a build plan. A reproducible release runbook still needs the tested tool versions, final contract aliases, actual invocations and deployment outputs from the implementation.

1. Scaffold a separate project directory with `ctg zk init proxy-address-app`. Follow the generated dependency setup. Record Caatinga, Stellar CLI, Rust, circuit compiler and prover versions. Commit the dependency lockfiles.
2. Replace the example circuit with the [claim circuit](circuit.md). Generate synthetic vectors for the hash encodings and Merkle tree. Run `ctg zk build` for the configured circuit. Export the verification key and use the corresponding verifier. Record setup provenance, circuit digest and key digest. A development proving setup is a testnet assumption.
3. Implement the pool and local note/proof scripts. Check that wallet, circuit and contract produce identical public inputs for a single fixture. Run the [verification scenarios](testing.md) before deploying.
4. Configure a funded testnet identity and the testnet XLM asset contract. Build and deploy the verifier through Caatinga, then the pool referencing that verifier. The new pool accepts a positive amount in stroops on each deposit. Deploy it as a new contract after the updated circuit key and verifier are ready. Preserve the generated Caatinga deployment artifacts.
5. From a clean checkout, repeat the documented install and build. Generate fresh notes, fund three commitments, prove one claim and submit both the invalid and valid transactions described in the test plan. Confirm ledger inclusion and query pool state after each.
6. Publish the tested commands in this file together with the release commit, network passphrase, pool and verifier IDs, WASM hashes, key digest, artifact location and evidence links. Use identity aliases in commands and keep live note secrets and signing credentials out of deployment artifacts.

Use the exact aliases and arguments from the pinned release's CLI help and generated configuration. [Caatinga ZK workflow reference](https://dione-b.github.io/caatinga/zk.html)

## Initial implementation commands

The root project now has pinned npm dependencies and a lockfile. Run npm ci, npm test, npm run fixture, npm run zk:build, npm run test:witness, npm run zk:prove, npm run test:proof and npm run build in that order. The circuit build embeds the key; do not deploy the placeholder key.

Caatinga configuration includes verifier and pool contracts, fixes the testnet XLM asset ID, and resolves the pool verifier constructor argument from Caatinga artifacts. Once builds and real-proof tests pass, set CAATINGA_SOURCE to a funded testnet CLI identity and run npm run deploy. This deployment command has not yet been exercised.

Create a private note with node scripts/create-note.mjs POOL_CONTRACT DOMAIN_DECIMAL using the domain returned by the deployed pool's state method. The command prints a public invoice and saves the secret in .private with owner-only file permissions. The live deposit/claim client and demo UI remain to be integrated.

For a local claim witness, export a pool snapshot as JSON with pool, domain and leaves (decimal field strings). Run node scripts/prepare-claim.mjs PRIVATE_NOTE POOL_SNAPSHOT DESTINATION_DIGEST_DECIMAL. Obtain the digest from destination_digest on the deployed pool for the desired payout address. This writes ignored circuits/input.json for Caatinga's prover. The snapshot root must still be in the pool's accepted root history when claiming.

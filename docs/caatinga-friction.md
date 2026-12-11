# Caatinga friction log

No Caatinga build or deployment has been recorded for this project. Add observations during actual runs, including successful steps that required undocumented configuration.

| Date and tool versions | Command and context | Expected result | Observed result | Resolution or open issue | Reproduction or evidence |
| --- | --- | --- | --- | --- | --- |

For each issue, record the smallest reproducible command, relevant operating system and sanitized error output. Distinguish a Caatinga issue from a circuit error, missing dependency or testnet RPC failure. If a step succeeds on the first attempt, record that outcome with the tool version. Redact account credentials and private witnesses before sharing logs.

## First implementation run — 2026-12-10

- npm's package named ctg is an unrelated Common Test Generator. The correct install is @caatinga/cli@3.14.1, which exposes the ctg executable.
- Generated the minimal scaffold using the official CLI. Integrated its verifier and configuration into this repository.
- The generated verifier and build pipeline use BLS12-381. Replaced the proposed BN254-oriented Poseidon dependency with SHA-256 over explicitly encoded 248-bit values.
- The circuit compiled into 754,855 constraints. Caatinga selected a size-21 development powers-of-tau ceremony. Setup is expensive and must finish before proof generation.
- For faster testnet iteration, reducing the tree to four deposits and depth two compiled to 392,467 constraints. This changes the circuit and pool together; the older size-21 cache does not automatically supply the size-20 file Caatinga selects for this circuit. A fresh key is still required before deployment.
- Running Circom's generated generate_witness.js directly inside an ESM project failed because it uses CommonJS require. snarkjs wtns calculate successfully generated the witness.
- The development environment required cache-write permission for Caatinga compiler tools and Cargo dependencies.
- npm installation reported 20 dependency advisories. Dependency remediation and production review are pending.

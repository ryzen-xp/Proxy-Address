# Proxy-Address documentation

Alice wants to pay Bob an amount of test XLM chosen by Alice. Bob sends her a one-time code created on his device. Alice funds that code through a shared Soroban pool. Later, Bob chooses a payout account and proves he owns one funded code. The ledger records a deposit and a payout. The proof omits the connection between them.

**Project status:** Initial implementation. The repository contains a custom circuit, Caatinga verifier scaffold, Soroban pool, note utilities and automated local checks. Updated testnet deployment and proof transaction evidence are pending. The updated test pool supports payer-chosen amounts and four deposits, but is not deployed yet.

| Read | What you will find |
| --- | --- |
| [Architecture](architecture.md) | Components, transaction sequence, state transitions and contract responsibilities |
| [Circuit specification](circuit.md) | Private witness, public signals, constraints and contract checks |
| [Threat model](threat-model.md) | Who learns what, trust assumptions and remaining risks |
| [Implementation and deployment](build-and-deploy.md) | Build order, Caatinga workflow and deployment evidence to capture |
| [Verification plan](testing.md) | Positive, negative and replay cases with expected outcomes |
| [Submission and demo](submission.md) | Bounty coverage, missing evidence and a timed demo outline |
| [Caatinga friction log](caatinga-friction.md) | Record of tooling issues and template for the first run |

The first release covers deposits and withdrawals with payer-chosen positive amounts. A transfer entirely inside the pool would require a circuit that consumes an existing note and creates a fresh commitment for the next recipient. It is outside the first demo.

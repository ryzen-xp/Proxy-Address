# Bounty submission

The [original brief](bounty.md) is the source of the judging requirements. Replace each pending item with reviewable evidence before submission.

| Requirement | Evidence for judges | Current status |
| --- | --- | --- |
| Original circuit and Caatinga ZK workflow | Circuit source, build commands and artifacts | Custom circuit compiled; embedded-key setup in progress |
| Deploy verifier with Caatinga | Testnet verifier ID and generated artifact | Deployed with admin; embedded key upgrade pending |
| Valid proof accepted and invalid proof rejected on-chain | Two transaction links with decoded verifier results | Pending |
| Document guarantees and limitations | [Threat model](threat-model.md) | Drafted; reconcile with final implementation |
| Public GitHub repository | Public URL and release commit containing circuit, verifier and proof scripts | Pending |
| Reproducible deployment | [Runbook](build-and-deploy.md), pinned tools, tested commands | Clean-checkout reproduction pending |
| Automated invalid-proof rejection test | Test file, invocation and passing output | Local witness checks implemented; real-proof and on-chain rejection pending |
| Demo video of at most three minutes | Publicly accessible video URL | Pending |
| Caatinga friction log | [Run notes](caatinga-friction.md) | First-run findings recorded |

## Demo outline

| Time | Show |
| --- | --- |
| 0:00–0:30 | Bob creates a public code. Explain that his main wallet address and note secret stay off the invoice. |
| 0:30–1:00 | Alice funds the code. Show three equal deposits and their public commitments on testnet. |
| 1:00–1:40 | Show the altered-destination verifier transaction and its rejection. Confirm the note is still spendable. |
| 1:40–2:20 | Show the original proof accepted, payout to A and the spent marker. Point out which fields are visible on the ledger. |
| 2:20–2:50 | Show the original circuit, automated negative test and Caatinga deployment artifact. Explain the single-deposit privacy limit. |

Submit both the public repository link and the video link. Check access while signed out.

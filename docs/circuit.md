# Claim circuit specification

The proposed circuit proves knowledge of a secret behind one funded commitment under a public tree root. It produces a stable spending identifier for that note and authorizes a specific payout. Spending the note only once is a property of the circuit **and** the pool's persistent nullifier check.

| Private witness | Public signals, in proposed order |
| --- | --- |
| Random note secret, Merkle siblings and path direction bits | Pool domain, accepted root, nullifier, destination digest, authorization tag, amount |

## Constraints

The implementation uses SHA-256 truncated to its first 31 bytes. H hashes the concatenation of canonical 31-byte big-endian integers. Every hash input is constrained to 248 bits. The prefixes COMMIT, SPEND, AUTH, TREE and LEAF are the integers 1, 2, 3, 4 and 5. The testnet tree has depth 2, allowing four deposits, and starts with zero leaves. Nodes use H(TREE, left, right). This supplies approximately 124-bit collision resistance and avoids applying BN254 Poseidon parameters to Caatinga's BLS12-381 field.

The pool domain is the truncated SHA-256 of the Soroban XDR tuple (symbol proxy_v2, network ID, pool address, asset address). The destination digest is the truncated SHA-256 of the XDR tuple (symbol dest_v1, destination address). The pool exposes both through its read methods. Use those values to generate a claim. Contract BytesN<32> representations have one leading zero byte followed by the 31-byte value.

```text
commitment = H(COMMIT, domain, secret)
nullifier  = H(SPEND, domain, secret)
tag        = H(AUTH, domain, secret, destination_digest)
leaf       = H(LEAF, commitment, amount_in_stroops)
```

1. Constrain the leaf to the computed commitment and public amount. At each tree level constrain the direction bit to zero or one, order the two children accordingly, and hash with the tree-node prefix. Require the final node to equal the public root.
2. Constrain the computed nullifier and tag to equal their respective public inputs. Keeping the destination out of the nullifier ensures a second destination cannot create a second spend.
3. Define one canonical encoding for the network, pool contract and asset used to derive the domain. Define the destination digest over a tagged canonical encoding of the complete Stellar payout address. Use the same specified hash-to-field procedure in the pool and wallet. The pool must compute both public values itself. Accepting caller-selected digests alongside an unrelated payout address breaks the payment guarantee.
4. Generate a fresh high-entropy secret using the device's cryptographic random generator. The prover keeps the leaf index, path and secret off-chain. Use public fixtures with synthetic secrets for reproducibility.

The verifier proves membership and authorization. The pool establishes that the root represents real deposits, fixes the asset and checks a positive amount, and enforces single use. No wallet balance or Stellar signing key is a circuit input.

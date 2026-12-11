#![no_std]
use soroban_sdk::crypto::bls12_381::{Bls12381G1Affine, Bls12381G2Affine};
use soroban_sdk::{
    contract, contractclient, contractimpl, contracttype, crypto::bls12_381::Bls12381Fr,
    symbol_short, token, vec, xdr::ToXdr, Address, Bytes, BytesN, Env, Vec, U256,
};

#[contracttype]
#[derive(Clone)]
pub struct Proof {
    pub a: Bls12381G1Affine,
    pub b: Bls12381G2Affine,
    pub c: Bls12381G1Affine,
}

#[contractclient(name = "VerifierClient")]
pub trait Verifier {
    fn verify_proof_embedded(env: Env, proof: Proof, pub_signals: Vec<Bls12381Fr>) -> bool;
}

const CAPACITY: u32 = 256;

#[contracttype]
#[derive(Clone)]
pub struct State {
    pub asset: Address,
    pub verifier: Address,
    pub domain: BytesN<32>,
    pub leaves: Vec<BytesN<32>>,
    pub commitments: Vec<BytesN<32>>,
    pub amounts: Vec<i128>,
    pub roots: Vec<BytesN<32>>,
    pub spent: Vec<BytesN<32>>,
}

#[contract]
pub struct Pool;

fn truncate(env: &Env, input: &Bytes) -> BytesN<32> {
    let digest = env.crypto().sha256(input).to_array();
    let mut result = [0u8; 32];
    result[1..].copy_from_slice(&digest[..31]);
    BytesN::from_array(env, &result)
}

fn hash_node(env: &Env, left: &BytesN<32>, right: &BytesN<32>) -> BytesN<32> {
    let mut prefix = [0u8; 31];
    prefix[30] = 4;
    let mut input = Bytes::from_slice(env, &prefix);
    input.extend_from_slice(&left.to_array()[1..]);
    input.extend_from_slice(&right.to_array()[1..]);
    truncate(env, &input)
}

fn amount_bytes(env: &Env, amount: i128) -> BytesN<32> {
    assert!(amount > 0, "amount must be positive");
    let mut bytes = [0u8; 32];
    bytes[16..].copy_from_slice(&(amount as u128).to_be_bytes());
    BytesN::from_array(env, &bytes)
}

fn hash_leaf(env: &Env, commitment: &BytesN<32>, amount: i128) -> BytesN<32> {
    let mut prefix = [0u8; 31];
    prefix[30] = 5;
    let amount = amount_bytes(env, amount);
    let mut input = Bytes::from_slice(env, &prefix);
    input.extend_from_slice(&commitment.to_array()[1..]);
    input.extend_from_slice(&amount.to_array()[1..]);
    truncate(env, &input)
}

fn root(env: &Env, leaves: &Vec<BytesN<32>>) -> BytesN<32> {
    let mut nodes = leaves.clone();
    while nodes.len() < CAPACITY {
        nodes.push_back(BytesN::from_array(env, &[0; 32]));
    }
    while nodes.len() > 1 {
        let mut parents = Vec::new(env);
        let mut index = 0;
        while index < nodes.len() {
            parents.push_back(hash_node(
                env,
                &nodes.get(index).unwrap(),
                &nodes.get(index + 1).unwrap(),
            ));
            index += 2;
        }
        nodes = parents;
    }
    nodes.get(0).unwrap()
}

fn load(env: &Env) -> State {
    // Instance storage keeps the whole small pool and its spent set together.
    // An archived instance must be restored before any contract invocation.
    env.storage()
        .instance()
        .get(&symbol_short!("state"))
        .unwrap()
}

fn save(env: &Env, state: &State) {
    env.storage().instance().set(&symbol_short!("state"), state);
    env.storage().instance().extend_ttl(100_000, 500_000);
}

fn scalar(env: &Env, value: &BytesN<32>) -> Bls12381Fr {
    assert!(value.get(0).unwrap() == 0, "noncanonical field");
    Bls12381Fr::from_u256(U256::from_be_bytes(env, &value.to_bytes()))
}

#[contractimpl]
impl Pool {
    pub fn __constructor(env: Env, asset: Address, verifier: Address) {
        let domain = truncate(
            &env,
            &(
                symbol_short!("proxy_v2"),
                env.ledger().network_id(),
                env.current_contract_address(),
                asset.clone(),
            )
                .to_xdr(&env),
        );
        save(
            &env,
            &State {
                asset,
                verifier,
                domain,
                leaves: Vec::new(&env),
                commitments: Vec::new(&env),
                amounts: Vec::new(&env),
                roots: Vec::new(&env),
                spent: Vec::new(&env),
            },
        );
    }

    pub fn state(env: Env) -> State {
        load(&env)
    }

    pub fn destination_digest(env: Env, destination: Address) -> BytesN<32> {
        truncate(&env, &(symbol_short!("dest_v1"), destination).to_xdr(&env))
    }

    pub fn deposit(env: Env, payer: Address, commitment: BytesN<32>, amount: i128) {
        payer.require_auth();
        let mut state = load(&env);
        assert!(commitment.get(0).unwrap() == 0, "noncanonical commitment");
        assert!(
            commitment != BytesN::from_array(&env, &[0; 32]),
            "zero commitment"
        );
        assert!(state.leaves.len() < CAPACITY, "pool full");
        assert!(!state.commitments.contains(&commitment), "duplicate commitment");
        let leaf = hash_leaf(&env, &commitment, amount);
        token::Client::new(&env, &state.asset).transfer(
            &payer,
            &env.current_contract_address(),
            &amount,
        );
        let index = state.leaves.len();
        state.leaves.push_back(leaf);
        state.commitments.push_back(commitment.clone());
        state.amounts.push_back(amount);
        state.roots.push_back(root(&env, &state.leaves));
        if state.roots.len() > 16 {
            state.roots.pop_front();
        }
        save(&env, &state);
        env.events()
            .publish((symbol_short!("deposit"),), (index, commitment, amount));
    }

    pub fn claim(
        env: Env,
        root: BytesN<32>,
        nullifier: BytesN<32>,
        destination: Address,
        tag: BytesN<32>,
        amount: i128,
        proof: Proof,
    ) {
        let mut state = load(&env);
        let amount_field = amount_bytes(&env, amount);
        assert!(state.roots.contains(&root), "unknown root");
        assert!(!state.spent.contains(&nullifier), "already spent");
        let digest = Self::destination_digest(env.clone(), destination.clone());
        let signals = vec![
            &env,
            scalar(&env, &state.domain),
            scalar(&env, &root),
            scalar(&env, &nullifier),
            scalar(&env, &digest),
            scalar(&env, &tag),
            scalar(&env, &amount_field),
        ];
        assert!(
            VerifierClient::new(&env, &state.verifier).verify_proof_embedded(&proof, &signals),
            "invalid proof"
        );
        state.spent.push_back(nullifier.clone());
        save(&env, &state);
        token::Client::new(&env, &state.asset).transfer(
            &env.current_contract_address(),
            &destination,
            &amount,
        );
        env.events()
            .publish((symbol_short!("claim"),), (nullifier, destination, amount));
    }
}

#[cfg(test)]
mod test;

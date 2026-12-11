use super::*;
use soroban_sdk::{testutils::Address as _, token::StellarAssetClient};

#[test]
fn deposit_is_atomic_and_matches_javascript_root() {
    let env = Env::default();
    env.cost_estimate().budget().reset_unlimited();
    let payer = Address::generate(&env);
    let admin = Address::generate(&env);
    let asset = env.register_stellar_asset_contract_v2(admin).address();
    let verifier = Address::generate(&env);
    let pool = env.register(Pool, (asset.clone(), verifier));
    let client = PoolClient::new(&env, &pool);
    env.mock_all_auths();
    StellarAssetClient::new(&env, &asset).mint(&payer, &(200_000_000));
    env.mock_all_auths();
    let commitment = soroban_sdk::bytesn!(
        &env,
        0x00135749446847a702fbe81761a1d7af2ea97c1ea272bd18da4d03def35e526d
    );
    client.deposit(&payer, &commitment, &100_000_000);
    let state = client.state();
    assert_eq!(
        state.roots.get(0).unwrap(),
        soroban_sdk::bytesn!(
            &env,
            0x0002787c3fe3a4436cdb5ec9499a0e0111695f2577d3a37632d2211d185f578e
        )
    );
    assert_eq!(token::Client::new(&env, &asset).balance(&pool), 100_000_000);
    assert!(client.try_deposit(&payer, &commitment, &100_000_000).is_err());
    assert_eq!(client.state().leaves.len(), 1);
    assert_eq!(client.state().amounts.get(0), Some(100_000_000));
    assert_eq!(token::Client::new(&env, &asset).balance(&pool), 100_000_000);
    assert!(client.try_deposit(&payer, &other_commitment(&env), &0).is_err());
    assert!(client.try_deposit(&payer, &other_commitment(&env), &-1).is_err());
    let poor = Address::generate(&env);
    let mut raw = [0u8; 32];
    raw[31] = 2;
    let other = BytesN::from_array(&env, &raw);
    assert!(client.try_deposit(&poor, &other, &100_000_000).is_err());
    assert_eq!(client.state().leaves.len(), 1);

    for number in 4..=6 {
        let mut raw = [0u8; 32];
        raw[31] = number;
        client.deposit(&payer, &BytesN::from_array(&env, &raw), &1);
    }
    assert_eq!(client.state().leaves.len(), CAPACITY);
    assert!(client.try_deposit(&payer, &other_commitment(&env), &1).is_err());
}

fn other_commitment(env: &Env) -> BytesN<32> {
    let mut raw = [0u8; 32];
    raw[31] = 3;
    BytesN::from_array(env, &raw)
}

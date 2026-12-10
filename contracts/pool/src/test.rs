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
    StellarAssetClient::new(&env, &asset).mint(&payer, &(AMOUNT * 2));
    env.mock_all_auths();
    let commitment = soroban_sdk::bytesn!(
        &env,
        0x00135749446847a702fbe81761a1d7af2ea97c1ea272bd18da4d03def35e526d
    );
    client.deposit(&payer, &commitment);
    let state = client.state();
    assert_eq!(
        state.roots.get(0).unwrap(),
        soroban_sdk::bytesn!(
            &env,
            0x00e7b635e1c349338d2a7ef8f2e2ad9757ee378703a4717c0dbfc819c93316c9
        )
    );
    assert_eq!(token::Client::new(&env, &asset).balance(&pool), AMOUNT);
    assert!(client.try_deposit(&payer, &commitment).is_err());
    assert_eq!(client.state().leaves.len(), 1);
    assert_eq!(token::Client::new(&env, &asset).balance(&pool), AMOUNT);
    let poor = Address::generate(&env);
    let mut raw = [0u8; 32];
    raw[31] = 2;
    let other = BytesN::from_array(&env, &raw);
    assert!(client.try_deposit(&poor, &other).is_err());
    assert_eq!(client.state().leaves.len(), 1);
}

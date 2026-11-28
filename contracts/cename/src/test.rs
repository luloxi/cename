#![cfg(test)]
use super::*;
use soroban_sdk::testutils::{Address as _, Ledger};
use soroban_sdk::{token::StellarAssetClient, token::TokenClient};

fn setup() -> (Env, CenameClient<'static>, Address, Address, Address) {
    let env = Env::default();
    env.mock_all_auths();
    let admin = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(admin);
    let token = sac.address();
    let collector = Address::generate(&env);
    let artist = Address::generate(&env);
    StellarAssetClient::new(&env, &token).mint(&collector, &1_000_0000000);
    let id = env.register(Cename, ());
    let client = CenameClient::new(&env, &id);
    (env, client, token, collector, artist)
}

#[test]
fn happy_path() {
    let (env, c, token, collector, artist) = setup();
    let t = TokenClient::new(&env, &token);
    let s = |x: &str| String::from_str(&env, x);
    let id = c.create(&collector, &artist, &token, &s("Retrato"), &s("oleo"), &100, &30, &600, &1000);
    assert_eq!(t.balance(&c.address), 100);
    c.accept(&id);
    assert_eq!(t.balance(&artist), 30);
    c.deliver(&id, &s("https://x"), &s("abc"));
    let cert = c.approve(&id);
    assert_eq!(t.balance(&artist), 100);
    assert_eq!(t.balance(&c.address), 0);
    assert_eq!(c.owner_of(&cert), collector);
    assert_eq!(c.royalty_info(&cert, &1000), (artist.clone(), 100));
    c.set_registry(&cert, &s("EX-2026-1"));
    assert_eq!(c.certificate(&cert).registry, s("EX-2026-1"));
    assert_eq!(c.get(&id).status, Status::Completed);
}

#[test]
fn refund_after_deadline() {
    let (env, c, token, collector, artist) = setup();
    let t = TokenClient::new(&env, &token);
    let s = |x: &str| String::from_str(&env, x);
    let before = t.balance(&collector);
    let id = c.create(&collector, &artist, &token, &s("t"), &s("b"), &100, &30, &60, &0);
    c.accept(&id);
    assert!(c.try_refund(&id).is_err());
    env.ledger().with_mut(|l| l.timestamp += 61);
    assert_eq!(c.refund(&id), 70);
    assert_eq!(t.balance(&collector), before - 30);
    assert_eq!(c.get(&id).status, Status::Refunded);
}

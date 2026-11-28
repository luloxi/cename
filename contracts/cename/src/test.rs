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
fn four_milestones() {
    let (env, c, token, collector, artist) = setup();
    let t = TokenClient::new(&env, &token);
    let s = |x: &str| String::from_str(&env, x);
    let id = c.create(&collector, &artist, &token, &s("Retrato"), &s("oleo"), &101, &600, &1000);
    assert_eq!(t.balance(&c.address), 101);
    c.accept(&id);
    assert_eq!(t.balance(&artist), 25);
    assert!(c.try_approve_sketches(&id).is_err());
    c.submit_sketches(&id, &s("https://sk"), &s("h1"));
    c.approve_sketches(&id);
    assert_eq!(t.balance(&artist), 50);
    c.deliver_jpg(&id, &s("https://jpg"), &s("h2"));
    assert_eq!(t.balance(&artist), 75);
    assert!(c.try_approve(&id).is_err());
    c.deliver_finals(&id, &s("https://final"), &s("h3"));
    let cert = c.approve(&id);
    assert_eq!(t.balance(&artist), 101); // the last milestone carries the rounding remainder
    assert_eq!(t.balance(&c.address), 0);
    assert_eq!(c.owner_of(&cert), collector);
    assert_eq!(c.certificate(&cert).work_url, s("https://final"));
    assert_eq!(c.royalty_info(&cert, &1000), (artist.clone(), 100));
    c.set_registry(&cert, &s("EX-2026-1"));
    assert_eq!(c.certificate(&cert).registry, s("EX-2026-1"));
    assert_eq!(c.get(&id).status, Status::Completed);
}

#[test]
fn partial_refund_after_deadline() {
    let (env, c, token, collector, artist) = setup();
    let t = TokenClient::new(&env, &token);
    let s = |x: &str| String::from_str(&env, x);
    let before = t.balance(&collector);
    let id = c.create(&collector, &artist, &token, &s("t"), &s("b"), &100, &60, &0);
    c.accept(&id);
    c.submit_sketches(&id, &s("u"), &s("h"));
    c.approve_sketches(&id);
    assert!(c.try_refund(&id).is_err());
    env.ledger().with_mut(|l| l.timestamp += 61);
    assert!(c.try_deliver_jpg(&id, &s("u"), &s("h")).is_err());
    assert_eq!(c.refund(&id), 50);
    assert_eq!(t.balance(&collector), before - 50);
    assert_eq!(t.balance(&artist), 50);
    assert_eq!(c.get(&id).status, Status::Refunded);
}

#[test]
fn no_refund_once_finals_delivered() {
    let (env, c, token, collector, artist) = setup();
    let s = |x: &str| String::from_str(&env, x);
    let id = c.create(&collector, &artist, &token, &s("t"), &s("b"), &100, &60, &0);
    c.accept(&id);
    c.submit_sketches(&id, &s("u"), &s("h"));
    c.approve_sketches(&id);
    c.deliver_jpg(&id, &s("u"), &s("h"));
    c.deliver_finals(&id, &s("u"), &s("h"));
    env.ledger().with_mut(|l| l.timestamp += 61);
    assert!(c.try_refund(&id).is_err());
    c.approve(&id);
    let _ = (token, collector, artist);
}

#[test]
fn extension_moves_the_refund_deadline() {
    let (env, c, token, collector, artist) = setup();
    let t = TokenClient::new(&env, &token);
    let s = |x: &str| String::from_str(&env, x);
    let id = c.create(&collector, &artist, &token, &s("t"), &s("b"), &100, &60, &0);
    c.accept(&id);
    let d0 = c.get(&id).deadline;
    assert!(c.try_request_extension(&id, &d0, &s("same")).is_err());
    assert!(c.try_accept_extension(&id).is_err());
    c.request_extension(&id, &(d0 + 600), &s("el lienzo tarda en secar"));
    c.reject_extension(&id);
    assert_eq!(c.get(&id).deadline, d0);
    c.request_extension(&id, &(d0 + 600), &s("el lienzo tarda en secar"));
    c.accept_extension(&id);
    let k = c.get(&id);
    assert_eq!((k.deadline, k.ext_deadline, k.extensions), (d0 + 600, 0, 1));
    env.ledger().with_mut(|l| l.timestamp += 61);
    assert!(c.try_refund(&id).is_err()); // the old deadline passed, but the extension holds
    c.submit_sketches(&id, &s("u"), &s("h")); // the artist can keep working
    env.ledger().with_mut(|l| l.timestamp += 600);
    assert_eq!(c.refund(&id), 75);
    assert_eq!(t.balance(&artist), 25);
}


#[test]
fn trustless_mint_once_by_admin() {
    let (env, client, _admin, collector, artist) = setup();
    let op = Address::generate(&env);
    client.set_admin(&op);
    let esc = String::from_str(&env, "CESCROW");
    let id = client.mint(&100001, &esc, &collector, &artist, &client.address, &String::from_str(&env, "t"),
        &String::from_str(&env, "u"), &String::from_str(&env, "h"), &50_000_000, &1000);
    let c = client.certificate(&id);
    assert_eq!(c.owner, collector);
    assert_eq!(c.commission_id, 100001);
    assert_eq!(client.cert_escrow(&id), esc);
    assert!(client.try_mint(&100001, &esc, &collector, &artist, &client.address, &String::from_str(&env, "t"),
        &String::from_str(&env, "u"), &String::from_str(&env, "h"), &50_000_000, &1000).is_err());
    assert!(client.try_set_admin(&artist).is_err());
}

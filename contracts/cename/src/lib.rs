#![no_std]
//! CENAME: art commission escrow + certificate of origin on Stellar (Soroban).
//!
//! Flow: collector `create`s a commission and locks the full USDC amount in this contract.
//! The artist `accept`s (mutual agreement) and receives the advance. The artist `deliver`s
//! the work (link + hash). The collector `approve`s: the remaining balance goes to the artist
//! and a non-transferable-by-default certificate of origin is minted to the collector, with
//! royalty info (ERC-2981 style) ready for future resales. If the deadline passes without
//! delivery, the collector can `refund` whatever is still locked.

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, panic_with_error, symbol_short, token,
    Address, Env, String,
};

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    NotFound = 1,
    BadStatus = 2,
    BadAmount = 3,
    DeadlineNotReached = 4,
    DeadlinePassed = 5,
    BadRoyalty = 6,
    NotOwner = 7,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Status {
    Created = 0,
    Accepted = 1,
    Delivered = 2,
    Completed = 3,
    Refunded = 4,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Commission {
    pub id: u32,
    pub collector: Address,
    pub artist: Address,
    pub token: Address,
    pub title: String,
    pub brief: String,
    pub total: i128,
    pub advance: i128,
    pub released: i128,
    pub refunded: i128,
    pub royalty_bps: u32,
    pub created_at: u64,
    pub deadline: u64,
    pub status: Status,
    pub work_url: String,
    pub work_hash: String,
    pub cert_id: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Certificate {
    pub id: u32,
    pub commission_id: u32,
    pub owner: Address,
    pub collector: Address,
    pub artist: Address,
    pub title: String,
    pub work_url: String,
    pub work_hash: String,
    pub amount: i128,
    pub token: Address,
    pub royalty_bps: u32,
    pub issued_at: u64,
    /// Official registry reference (e.g. DNDA Argentina file number), set by the artist.
    pub registry: String,
}

#[contracttype]
pub enum Key {
    Count,
    CertCount,
    Commission(u32),
    Cert(u32),
}

const TTL_MIN: u32 = 518_400; // ~30 days
const TTL_MAX: u32 = 3_110_400; // ~180 days

fn load(env: &Env, id: u32) -> Commission {
    let k = Key::Commission(id);
    let c: Commission = env
        .storage()
        .persistent()
        .get(&k)
        .unwrap_or_else(|| panic_with_error!(env, Error::NotFound));
    env.storage().persistent().extend_ttl(&k, TTL_MIN, TTL_MAX);
    c
}

fn save(env: &Env, c: &Commission) {
    let k = Key::Commission(c.id);
    env.storage().persistent().set(&k, c);
    env.storage().persistent().extend_ttl(&k, TTL_MIN, TTL_MAX);
}

fn load_cert(env: &Env, id: u32) -> Certificate {
    let k = Key::Cert(id);
    let c: Certificate = env
        .storage()
        .persistent()
        .get(&k)
        .unwrap_or_else(|| panic_with_error!(env, Error::NotFound));
    env.storage().persistent().extend_ttl(&k, TTL_MIN, TTL_MAX);
    c
}

fn save_cert(env: &Env, c: &Certificate) {
    let k = Key::Cert(c.id);
    env.storage().persistent().set(&k, c);
    env.storage().persistent().extend_ttl(&k, TTL_MIN, TTL_MAX);
}

fn bump_instance(env: &Env) {
    env.storage().instance().extend_ttl(TTL_MIN, TTL_MAX);
}

#[contract]
pub struct Cename;

#[contractimpl]
impl Cename {
    /// Collector creates a commission and locks `total` of `token` in escrow.
    pub fn create(
        env: Env,
        collector: Address,
        artist: Address,
        token: Address,
        title: String,
        brief: String,
        total: i128,
        advance: i128,
        deadline_secs: u64,
        royalty_bps: u32,
    ) -> u32 {
        collector.require_auth();
        if total <= 0 || advance < 0 || advance > total {
            panic_with_error!(&env, Error::BadAmount);
        }
        if royalty_bps > 5_000 {
            panic_with_error!(&env, Error::BadRoyalty);
        }
        token::Client::new(&env, &token).transfer(
            &collector,
            &env.current_contract_address(),
            &total,
        );
        let id: u32 = env.storage().instance().get(&Key::Count).unwrap_or(0) + 1;
        env.storage().instance().set(&Key::Count, &id);
        bump_instance(&env);
        let now = env.ledger().timestamp();
        let c = Commission {
            id,
            collector: collector.clone(),
            artist: artist.clone(),
            token,
            title,
            brief,
            total,
            advance,
            released: 0,
            refunded: 0,
            royalty_bps,
            created_at: now,
            deadline: now + deadline_secs,
            status: Status::Created,
            work_url: String::from_str(&env, ""),
            work_hash: String::from_str(&env, ""),
            cert_id: 0,
        };
        save(&env, &c);
        env.events()
            .publish((symbol_short!("created"), id), (collector, artist, total));
        id
    }

    /// Artist accepts the commission terms; the advance is released to the artist.
    pub fn accept(env: Env, id: u32) {
        let mut c = load(&env, id);
        c.artist.require_auth();
        if c.status != Status::Created {
            panic_with_error!(&env, Error::BadStatus);
        }
        if env.ledger().timestamp() > c.deadline {
            panic_with_error!(&env, Error::DeadlinePassed);
        }
        if c.advance > 0 {
            token::Client::new(&env, &c.token).transfer(
                &env.current_contract_address(),
                &c.artist,
                &c.advance,
            );
        }
        c.released = c.advance;
        c.status = Status::Accepted;
        save(&env, &c);
        env.events()
            .publish((symbol_short!("accepted"), id), c.advance);
    }

    /// Artist marks the work as delivered (link + content hash).
    pub fn deliver(env: Env, id: u32, work_url: String, work_hash: String) {
        let mut c = load(&env, id);
        c.artist.require_auth();
        if c.status != Status::Accepted {
            panic_with_error!(&env, Error::BadStatus);
        }
        if env.ledger().timestamp() > c.deadline {
            panic_with_error!(&env, Error::DeadlinePassed);
        }
        c.work_url = work_url;
        c.work_hash = work_hash;
        c.status = Status::Delivered;
        save(&env, &c);
        env.events().publish((symbol_short!("delivered"), id), ());
    }

    /// Collector approves the delivery: remaining balance goes to the artist and the
    /// certificate of origin is minted to the collector. Returns the certificate id.
    pub fn approve(env: Env, id: u32) -> u32 {
        let mut c = load(&env, id);
        c.collector.require_auth();
        if c.status != Status::Delivered {
            panic_with_error!(&env, Error::BadStatus);
        }
        let rest = c.total - c.released;
        if rest > 0 {
            token::Client::new(&env, &c.token).transfer(
                &env.current_contract_address(),
                &c.artist,
                &rest,
            );
        }
        c.released = c.total;
        let cert_id: u32 = env.storage().instance().get(&Key::CertCount).unwrap_or(0) + 1;
        env.storage().instance().set(&Key::CertCount, &cert_id);
        bump_instance(&env);
        let cert = Certificate {
            id: cert_id,
            commission_id: id,
            owner: c.collector.clone(),
            collector: c.collector.clone(),
            artist: c.artist.clone(),
            title: c.title.clone(),
            work_url: c.work_url.clone(),
            work_hash: c.work_hash.clone(),
            amount: c.total,
            token: c.token.clone(),
            royalty_bps: c.royalty_bps,
            issued_at: env.ledger().timestamp(),
            registry: String::from_str(&env, ""),
        };
        save_cert(&env, &cert);
        c.cert_id = cert_id;
        c.status = Status::Completed;
        save(&env, &c);
        env.events()
            .publish((symbol_short!("approved"), id), (rest, cert_id));
        env.events()
            .publish((symbol_short!("mint"), cert_id), c.collector);
        cert_id
    }

    /// Collector recovers the locked funds after the deadline if the work was not delivered.
    pub fn refund(env: Env, id: u32) -> i128 {
        let mut c = load(&env, id);
        c.collector.require_auth();
        if c.status != Status::Created && c.status != Status::Accepted {
            panic_with_error!(&env, Error::BadStatus);
        }
        if env.ledger().timestamp() <= c.deadline {
            panic_with_error!(&env, Error::DeadlineNotReached);
        }
        let amount = c.total - c.released;
        if amount > 0 {
            token::Client::new(&env, &c.token).transfer(
                &env.current_contract_address(),
                &c.collector,
                &amount,
            );
        }
        c.refunded = amount;
        c.status = Status::Refunded;
        save(&env, &c);
        env.events()
            .publish((symbol_short!("refunded"), id), amount);
        amount
    }

    /// Artist links the official registry reference (e.g. DNDA file number) to the certificate.
    pub fn set_registry(env: Env, cert_id: u32, registry: String) {
        let mut cert = load_cert(&env, cert_id);
        cert.artist.require_auth();
        cert.registry = registry;
        save_cert(&env, &cert);
        env.events()
            .publish((symbol_short!("registry"), cert_id), ());
    }

    /// Certificate owner transfers it (resale). Royalty info stays with the artist.
    pub fn transfer(env: Env, from: Address, to: Address, cert_id: u32) {
        from.require_auth();
        let mut cert = load_cert(&env, cert_id);
        if cert.owner != from {
            panic_with_error!(&env, Error::NotOwner);
        }
        cert.owner = to.clone();
        save_cert(&env, &cert);
        env.events()
            .publish((symbol_short!("transfer"), cert_id), (from, to));
    }

    // ---- reads ----

    pub fn get(env: Env, id: u32) -> Commission {
        load(&env, id)
    }

    pub fn count(env: Env) -> u32 {
        env.storage().instance().get(&Key::Count).unwrap_or(0)
    }

    pub fn certificate(env: Env, cert_id: u32) -> Certificate {
        load_cert(&env, cert_id)
    }

    pub fn cert_count(env: Env) -> u32 {
        env.storage().instance().get(&Key::CertCount).unwrap_or(0)
    }

    pub fn owner_of(env: Env, cert_id: u32) -> Address {
        load_cert(&env, cert_id).owner
    }

    /// ERC-2981 style: who receives royalties and how much for a given sale price.
    pub fn royalty_info(env: Env, cert_id: u32, sale_price: i128) -> (Address, i128) {
        let cert = load_cert(&env, cert_id);
        (cert.artist, sale_price * cert.royalty_bps as i128 / 10_000)
    }

    pub fn name(env: Env) -> String {
        String::from_str(&env, "CENAME Certificate of Origin")
    }

    pub fn symbol(env: Env) -> String {
        String::from_str(&env, "CENAME")
    }
}

#[cfg(test)]
mod test;

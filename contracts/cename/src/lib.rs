#![no_std]
//! CENAME: art commission escrow + certificate of origin on Stellar (Soroban).
//!
//! v2 — four milestones of 25%:
//! 1. The collector `create`s the commission and locks 100% in this contract. When the artist
//!    `accept`s, the budget is approved and 25% is released.
//! 2. The artist `submit_sketches` (link + hash); the collector `approve_sketches`: 25%.
//! 3. The artist `deliver_jpg` (link + hash): 25% is released on delivery.
//! 4. The artist `deliver_finals`; the collector `approve`s: the last 25% is released and a
//!    certificate of origin is minted to the collector, with ERC-2981 style royalty info.
//! Official extension: the artist `request_extension`s (new deadline + reason) and the collector
//! `accept_extension`s (the deadline moves) or `reject_extension`s. Refunds use the current deadline.
//! If the deadline passes before the finals are delivered, the collector can `refund`
//! whatever has not been released yet (a partial refund once milestones were paid).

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
    NoExtension = 8,
    BadDeadline = 9,
    AlreadySet = 10,
    AlreadyMinted = 11,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Status {
    Created = 0,
    Budget = 1,
    Sketches = 2,
    SketchesOk = 3,
    Jpg = 4,
    Finals = 5,
    Completed = 6,
    Refunded = 7,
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
    pub released: i128,
    pub refunded: i128,
    pub royalty_bps: u32,
    pub created_at: u64,
    pub deadline: u64,
    pub status: Status,
    pub sketch_url: String,
    pub sketch_hash: String,
    pub jpg_url: String,
    pub jpg_hash: String,
    pub work_url: String,
    pub work_hash: String,
    pub cert_id: u32,
    /// Pending extension requested by the artist (0 = none) and its reason.
    pub ext_deadline: u64,
    pub ext_reason: String,
    /// How many extensions the collector accepted.
    pub extensions: u32,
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
    /// v4: operator allowed to mint certificates for escrows held outside this contract (Trustless Work).
    Admin,
    /// v4: certificate id -> external escrow contract id (and the reverse, so one escrow mints once).
    CertEscrow(u32),
    EscrowCert(String),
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

fn quarter(c: &Commission) -> i128 {
    c.total / 4
}

fn pay(env: &Env, c: &mut Commission, amount: i128) {
    if amount > 0 {
        token::Client::new(env, &c.token).transfer(&env.current_contract_address(), &c.artist, &amount);
    }
    c.released += amount;
}

fn before_deadline(env: &Env, c: &Commission) {
    if env.ledger().timestamp() > c.deadline {
        panic_with_error!(env, Error::DeadlinePassed);
    }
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
        deadline_secs: u64,
        royalty_bps: u32,
    ) -> u32 {
        collector.require_auth();
        if total <= 0 {
            panic_with_error!(&env, Error::BadAmount);
        }
        if royalty_bps > 5_000 {
            panic_with_error!(&env, Error::BadRoyalty);
        }
        token::Client::new(&env, &token).transfer(&collector, &env.current_contract_address(), &total);
        let id: u32 = env.storage().instance().get(&Key::Count).unwrap_or(0) + 1;
        env.storage().instance().set(&Key::Count, &id);
        bump_instance(&env);
        let now = env.ledger().timestamp();
        let empty = String::from_str(&env, "");
        let c = Commission {
            id,
            collector: collector.clone(),
            artist: artist.clone(),
            token,
            title,
            brief,
            total,
            released: 0,
            refunded: 0,
            royalty_bps,
            created_at: now,
            deadline: now + deadline_secs,
            status: Status::Created,
            sketch_url: empty.clone(),
            sketch_hash: empty.clone(),
            jpg_url: empty.clone(),
            jpg_hash: empty.clone(),
            work_url: empty.clone(),
            work_hash: empty.clone(),
            cert_id: 0,
            ext_deadline: 0,
            ext_reason: empty,
            extensions: 0,
        };
        save(&env, &c);
        env.events().publish((symbol_short!("created"), id), (collector, artist, total));
        id
    }

    /// Milestone 1: the artist accepts the budget and receives 25%.
    pub fn accept(env: Env, id: u32) {
        let mut c = load(&env, id);
        c.artist.require_auth();
        if c.status != Status::Created {
            panic_with_error!(&env, Error::BadStatus);
        }
        before_deadline(&env, &c);
        let q = quarter(&c);
        pay(&env, &mut c, q);
        c.status = Status::Budget;
        save(&env, &c);
        env.events().publish((symbol_short!("accepted"), id), q);
    }

    /// The artist uploads the sketches (can resubmit while they wait for approval).
    pub fn submit_sketches(env: Env, id: u32, url: String, hash: String) {
        let mut c = load(&env, id);
        c.artist.require_auth();
        if c.status != Status::Budget && c.status != Status::Sketches {
            panic_with_error!(&env, Error::BadStatus);
        }
        before_deadline(&env, &c);
        c.sketch_url = url;
        c.sketch_hash = hash;
        c.status = Status::Sketches;
        save(&env, &c);
        env.events().publish((symbol_short!("sketches"), id), ());
    }

    /// Milestone 2: the collector approves the sketches; 25% goes to the artist.
    pub fn approve_sketches(env: Env, id: u32) {
        let mut c = load(&env, id);
        c.collector.require_auth();
        if c.status != Status::Sketches {
            panic_with_error!(&env, Error::BadStatus);
        }
        let q = quarter(&c);
        pay(&env, &mut c, q);
        c.status = Status::SketchesOk;
        save(&env, &c);
        env.events().publish((symbol_short!("sk_ok"), id), q);
    }

    /// Milestone 3: the artist delivers the JPG (link + hash); 25% is released on delivery.
    pub fn deliver_jpg(env: Env, id: u32, url: String, hash: String) {
        let mut c = load(&env, id);
        c.artist.require_auth();
        if c.status != Status::SketchesOk {
            panic_with_error!(&env, Error::BadStatus);
        }
        before_deadline(&env, &c);
        let q = quarter(&c);
        pay(&env, &mut c, q);
        c.jpg_url = url;
        c.jpg_hash = hash;
        c.status = Status::Jpg;
        save(&env, &c);
        env.events().publish((symbol_short!("jpg"), id), q);
    }

    /// The artist delivers the final files (can resubmit while they wait for approval).
    pub fn deliver_finals(env: Env, id: u32, url: String, hash: String) {
        let mut c = load(&env, id);
        c.artist.require_auth();
        if c.status != Status::Jpg && c.status != Status::Finals {
            panic_with_error!(&env, Error::BadStatus);
        }
        before_deadline(&env, &c);
        c.work_url = url;
        c.work_hash = hash;
        c.status = Status::Finals;
        save(&env, &c);
        env.events().publish((symbol_short!("finals"), id), ());
    }

    /// Milestone 4: the collector approves the finals: the last 25% goes to the artist and the
    /// certificate of origin is minted to the collector. Returns the certificate id.
    pub fn approve(env: Env, id: u32) -> u32 {
        let mut c = load(&env, id);
        c.collector.require_auth();
        if c.status != Status::Finals {
            panic_with_error!(&env, Error::BadStatus);
        }
        let rest = c.total - c.released;
        pay(&env, &mut c, rest);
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
        env.events().publish((symbol_short!("approved"), id), (rest, cert_id));
        env.events().publish((symbol_short!("mint"), cert_id), c.collector);
        cert_id
    }

    /// After the deadline, if the finals were not delivered, the collector recovers whatever
    /// has not been released yet (a partial refund once some milestones were paid).
    pub fn refund(env: Env, id: u32) -> i128 {
        let mut c = load(&env, id);
        c.collector.require_auth();
        if (c.status as u32) > (Status::Jpg as u32) {
            panic_with_error!(&env, Error::BadStatus);
        }
        if env.ledger().timestamp() <= c.deadline {
            panic_with_error!(&env, Error::DeadlineNotReached);
        }
        let amount = c.total - c.released;
        if amount > 0 {
            token::Client::new(&env, &c.token).transfer(&env.current_contract_address(), &c.collector, &amount);
        }
        c.refunded = amount;
        c.status = Status::Refunded;
        save(&env, &c);
        env.events().publish((symbol_short!("refunded"), id), amount);
        amount
    }

    /// The artist officially asks for more time: a new (later) deadline and a reason.
    /// Allowed until the finals are approved or the commission is refunded.
    pub fn request_extension(env: Env, id: u32, new_deadline: u64, reason: String) {
        let mut c = load(&env, id);
        c.artist.require_auth();
        if (c.status as u32) > (Status::Finals as u32) {
            panic_with_error!(&env, Error::BadStatus);
        }
        if new_deadline <= c.deadline || new_deadline <= env.ledger().timestamp() {
            panic_with_error!(&env, Error::BadDeadline);
        }
        c.ext_deadline = new_deadline;
        c.ext_reason = reason;
        save(&env, &c);
        env.events().publish((symbol_short!("ext_req"), id), new_deadline);
    }

    /// The collector accepts the pending extension: the deadline moves (refunds respect it).
    pub fn accept_extension(env: Env, id: u32) {
        let mut c = load(&env, id);
        c.collector.require_auth();
        if c.ext_deadline == 0 {
            panic_with_error!(&env, Error::NoExtension);
        }
        if (c.status as u32) > (Status::Finals as u32) {
            panic_with_error!(&env, Error::BadStatus);
        }
        c.deadline = c.ext_deadline;
        c.ext_deadline = 0;
        c.extensions += 1;
        save(&env, &c);
        env.events().publish((symbol_short!("ext_ok"), id), c.deadline);
    }

    /// The collector rejects the pending extension; the deadline stays as it was.
    pub fn reject_extension(env: Env, id: u32) {
        let mut c = load(&env, id);
        c.collector.require_auth();
        if c.ext_deadline == 0 {
            panic_with_error!(&env, Error::NoExtension);
        }
        c.ext_deadline = 0;
        save(&env, &c);
        env.events().publish((symbol_short!("ext_no"), id), ());
    }

    /// v4: one-time setup of the operator that mints certificates for Trustless Work escrows.
    pub fn set_admin(env: Env, admin: Address) {
        if env.storage().instance().has(&Key::Admin) {
            panic_with_error!(&env, Error::AlreadySet);
        }
        admin.require_auth();
        env.storage().instance().set(&Key::Admin, &admin);
        bump_instance(&env);
    }

    /// v4: certificate of origin for a commission whose money moved through an external escrow
    /// (Trustless Work multi-release). The operator mints it right after the last milestone is
    /// released, once it has checked on-chain that all four milestones were paid. One per escrow.
    #[allow(clippy::too_many_arguments)]
    pub fn mint(
        env: Env,
        ref_id: u32,
        escrow: String,
        collector: Address,
        artist: Address,
        token: Address,
        title: String,
        work_url: String,
        work_hash: String,
        amount: i128,
        royalty_bps: u32,
    ) -> u32 {
        let admin: Address = env
            .storage()
            .instance()
            .get(&Key::Admin)
            .unwrap_or_else(|| panic_with_error!(&env, Error::NotOwner));
        admin.require_auth();
        if royalty_bps > 5_000 {
            panic_with_error!(&env, Error::BadRoyalty);
        }
        if amount <= 0 {
            panic_with_error!(&env, Error::BadAmount);
        }
        let ek = Key::EscrowCert(escrow.clone());
        if env.storage().persistent().has(&ek) {
            panic_with_error!(&env, Error::AlreadyMinted);
        }
        let cert_id: u32 = env.storage().instance().get(&Key::CertCount).unwrap_or(0) + 1;
        env.storage().instance().set(&Key::CertCount, &cert_id);
        bump_instance(&env);
        let cert = Certificate {
            id: cert_id,
            commission_id: ref_id,
            owner: collector.clone(),
            collector: collector.clone(),
            artist,
            title,
            work_url,
            work_hash,
            amount,
            token,
            royalty_bps,
            issued_at: env.ledger().timestamp(),
            registry: String::from_str(&env, ""),
        };
        save_cert(&env, &cert);
        env.storage().persistent().set(&ek, &cert_id);
        env.storage().persistent().extend_ttl(&ek, TTL_MIN, TTL_MAX);
        let ck = Key::CertEscrow(cert_id);
        env.storage().persistent().set(&ck, &escrow);
        env.storage().persistent().extend_ttl(&ck, TTL_MIN, TTL_MAX);
        env.events().publish((symbol_short!("mint"), cert_id), collector);
        cert_id
    }

    /// v4: the external escrow (Trustless Work contract id) behind a certificate, or "".
    pub fn cert_escrow(env: Env, cert_id: u32) -> String {
        env.storage().persistent().get(&Key::CertEscrow(cert_id)).unwrap_or(String::from_str(&env, ""))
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

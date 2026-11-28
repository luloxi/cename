# CENAME

**Commission art with your payment held safely on Stellar.** A collector commissions a piece from an artist. The USDC is locked in escrow; the artist receives an advance when she accepts, the rest is released when both sides confirm delivery, and the collector can recover the locked funds if the deadline passes without delivery. On approval, a **certificate of origin** is minted on-chain to the collector, with the work hash, artist, date, amount and royalty info ready for future resales.

Built for the **Sin Coordenadas / FLAT 2026 × Stellar** hackathon (Art track). The name plays with *mecenas* (patron): whoever commissions gets to *cenar* (dine on) art, and helps the artist eat too.

- **Live app (testnet):** https://cename.lulox.com.ar
- **Network:** Stellar **testnet only**. No real money is used.

## Contracts (testnet)

| What | ID |
| --- | --- |
| CENAME escrow + certificate (Soroban) | [`CCYULRO4ML6VUOCTYGPDIGJV6FDUO2X7U5LTVDMFRSH26NTIHIUKFZBV`](https://stellar.expert/explorer/testnet/contract/CCYULRO4ML6VUOCTYGPDIGJV6FDUO2X7U5LTVDMFRSH26NTIHIUKFZBV) |
| Testnet USDC (Circle) Stellar Asset Contract | [`CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`](https://stellar.expert/explorer/testnet/contract/CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA) (`USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`) |

## Verified transactions (Stellar Expert, testnet)

Happy path (commission #1, 10 USDC, 3 USDC advance, 10% royalties):

| Step | Tx |
| --- | --- |
| Contract deploy | [e92a4b75…](https://stellar.expert/explorer/testnet/tx/e92a4b75279a1c2d27d4c615623a325413e8cbb7783b9f2c3eac6645b959cdbc) |
| `create` – 10 USDC locked in escrow | [82eaf12c…](https://stellar.expert/explorer/testnet/tx/82eaf12c7bb5521a3d0a7d06b70bb15423adf15bf89957b55e3021a80977a954) |
| `accept` – artist accepts, 3 USDC advance paid | [d4933d1a…](https://stellar.expert/explorer/testnet/tx/d4933d1a87e706702cb974bbdb0d22d3a0171050b7a3385f1f578a2f4d673e8c) |
| `deliver` – work link + hash | [ce8ebf1a…](https://stellar.expert/explorer/testnet/tx/ce8ebf1a88702c01b5f85539c938446e27035570be6d73ee11cdbbe438015d3b) |
| `approve` – 7 USDC released, certificate #1 minted | [02519e74…](https://stellar.expert/explorer/testnet/tx/02519e74d11505f0ae3fb988392005be6b044de08d45b8ab5c52daa783b3233e) |
| `set_registry` – DNDA file number linked | [2f3f7ece…](https://stellar.expert/explorer/testnet/tx/2f3f7ece424ed977d2cdd312b1cbb31b19a16c76dd3e3d6edfcd0d701b8b96ba) |

Refund path (commission #2, 2 USDC, 20-second deadline):

| Step | Tx |
| --- | --- |
| `create` | [eba55717…](https://stellar.expert/explorer/testnet/tx/eba55717392c88186496190ada810ce137f17ebc9db74e7e58480d4b93d2db3c) |
| `accept` (0.5 USDC advance) | [b60b8b5c…](https://stellar.expert/explorer/testnet/tx/b60b8b5c94af4f288834d1704eedbbe91fb6bef1308daa64afeaf2befd87af5e) |
| `refund` after deadline – 1.5 USDC back to collector | [ecadc60c…](https://stellar.expert/explorer/testnet/tx/ecadc60c7877bcbc7939b42bbfdaa9017d04c87a5c1d06ff4ce94330027b23b3) |

## How it works

```
Collector ──create(total, advance, deadline, royalty)──▶ CENAME contract ◀── USDC (SAC)
                                                         │  escrow: total locked
Artist    ──accept──────────────────────────────────────▶│  advance → artist
Artist    ──deliver(work_url, work_hash)────────────────▶│
Collector ──approve─────────────────────────────────────▶│  rest → artist, mint certificate → collector
Collector ──refund (only after deadline, if not delivered)▶│  locked rest → collector
Artist    ──set_registry(cert, "DNDA EX-…")─────────────▶│  official registry linked to certificate
```

**Mutual acceptance:** the collector agrees to the terms by signing `create` (and locking the funds); the artist agrees by signing `accept`. Delivery is confirmed by the artist (`deliver`) and accepted by the collector (`approve`). Every step requires the right party's signature (`require_auth`).

### Contract: `contracts/cename` (Soroban, Rust, soroban-sdk 30)

| Function | Who signs | Effect |
| --- | --- | --- |
| `create(collector, artist, token, title, brief, total, advance, deadline_secs, royalty_bps) -> id` | collector | Transfers `total` into the contract. |
| `accept(id)` | artist | Pays the `advance` to the artist. Fails after deadline. |
| `deliver(id, work_url, work_hash)` | artist | Records the delivered work. Fails after deadline. |
| `approve(id) -> cert_id` | collector | Pays the remaining balance and mints the certificate. |
| `refund(id) -> amount` | collector | After the deadline, if not delivered, returns what is still locked. |
| `set_registry(cert_id, registry)` | artist | Links an official registry reference (e.g. Argentina's DNDA file number; any jurisdiction). |
| `transfer(from, to, cert_id)` | owner | Moves certificate ownership (resale). |
| `get`, `count`, `certificate`, `cert_count`, `owner_of`, `name`, `symbol` | – | Reads. |
| `royalty_info(cert_id, sale_price) -> (artist, amount)` | – | ERC-2981-style royalty info, so future marketplaces can honor it. |

The certificate is an NFT-style record held by the contract (`owner_of`, `transfer`, `name`, `symbol`) with: commission id, collector, artist, title, work URL, work SHA-256 hash, amount, token, royalty basis points, issue timestamp and official registry reference.

### Artist profile: a better Linktree for visual artists

The profile is the center of the app: one link that gathers the artist's portfolio (highlighted: [kathonejo.com](https://kathonejo.com)) and social networks, then her featured works, then commissions with escrowed payment and an on-chain certificate of origin, ready to register and ship. An optional **donation** button sends testnet USDC straight to the artist with a classic Stellar payment (suggested amount + free amount); the artist turns it on or off and sets the suggested amount in artist mode.

The app opens on the profile of the artist **Kathonejo** (Katherine Sánchez Carrasco): photo, bio, social links, a gallery of 12 previous works and the commission types she offers. The artist sets each type's **price, advance %, delivery time and royalty %**; the collector only picks a type and writes what they imagine in a letter, then signs. Those values are passed straight to `create`, so the contract did not change.

| Type | Price (testnet USDC) | Advance | Delivery | Royalties |
| --- | --- | --- | --- | --- |
| Boceto mágico (ink) | 2 | 50% | 5 days | 5% |
| Conejito digital (digital illustration) | 5 | 30% | 10 days | 10% |
| Retrato en conejo (watercolor) | 8 | 40% | 14 days | 10% |
| Pintura en lienzo (acrylic, mixed media) | 15 | 50% | 30 days | 15% |

**Hidden demo mode:** open the app with `?demo=1` (e.g. `https://cename.lulox.com.ar/?demo=1`) and every new commission gets a **2-minute deadline**, so the refund can be shown live in a video or pitch. It is not linked anywhere in the UI; without it, deadlines use the artist's days. Defaults live in `src/artist.ts`. **Artist mode** (`/#/artista`) edits them (delivery in days, donation toggle and suggested amount): in the demo, changes are saved in the browser; to publish for everyone, the profile owner signs a SEP-53-style message (`"Stellar Signed Message:\n" + message`) and the Worker verifies it before writing to Workers KV (`PUT /api/artist/katho`). `scripts/sign-profile.mjs` does the same from the command line.

Artwork and photo come from Kathonejo's public pages ([linktr.ee/kathonejo](https://linktr.ee/kathonejo) and [kathonejo-obras.vercel.app](https://kathonejo-obras.vercel.app)) and are served from `public/katho/`. They belong to the artist and are used with her participation in the team.

Visual language follows the pitch deck: Special Elite / Courier Prime / IBM Plex Mono, cream paper texture, pastel yellow, pink and sky blue blocks with ink borders. The commission is a letter; its follow-up is a typewriter ticket with a log; the certificate carries the artist's stamp.

### Frontend: `src/` (Vite + React + `@stellar/stellar-sdk` + Freighter)

- Spanish UI, mobile first.
- Two ways to try it: **Freighter** (switch it to Testnet), or **demo accounts**: the app creates a collector and an artist keypair in the browser, funds them with Friendbot, adds the USDC trustline and requests 20 testnet USDC from the faucet. A toggle lets one person play both roles.
- The artist can pick the work file; its SHA-256 is computed locally and stored on-chain as the work hash.
- Every step links to its transaction on Stellar Expert.

### Worker: `worker/index.ts` (Cloudflare Workers)

Serves the static app, `GET/PUT /api/artist/:slug` (signed artist settings in KV) and `POST /api/faucet`, a **testnet-only** USDC faucet that sends 20 testnet USDC to an account that already trusts USDC (the faucet account bought testnet USDC with Friendbot XLM on the testnet DEX). The faucet key is a Cloudflare secret (`FAUCET_SECRET`), never in the repo.

## Why a custom Soroban escrow instead of Trustless Work

We evaluated [Trustless Work](https://docs.trustlesswork.com). Its API requires an API key that can only be generated by signing in to their BackOffice dApp with a wallet and completing a profile, a manual step we could not automate in the hackathon window. More importantly, CENAME needs the escrow and the certificate of origin to be **one atomic step**: the final release and the certificate mint happen in the same `approve` call, and the certificate carries the royalty info. A small purpose-built contract (≈300 lines, unit-tested) keeps that guarantee and keeps the demo independent from a third-party API. Trustless Work remains a good fit for a later version with multi-milestone commissions and dispute resolution.

## Setup

Requirements: Rust with the `wasm32v1-none` target, [Stellar CLI](https://developers.stellar.org/docs/tools/cli) ≥ 23, Node 20+, pnpm.

```bash
pnpm install

# Contract
cargo test                       # unit tests (happy path + refund)
stellar contract build
stellar keys generate me --network testnet --fund
stellar contract deploy --wasm target/wasm32v1-none/release/cename.wasm --source me --network testnet
# put the new contract id in src/config.ts

# Testnet USDC for an account (trustline + buy on the testnet DEX)
SECRET=$(stellar keys show me) node scripts/get-usdc.mjs 50

# App
echo "FAUCET_SECRET=$(stellar keys show me)" > .dev.vars   # testnet key, git-ignored
pnpm build && pnpm exec wrangler dev
pnpm exec wrangler secret put FAUCET_SECRET && pnpm run deploy
```

End-to-end UI test (Playwright, real testnet transactions):

```bash
BASE=http://localhost:8787 W=390 node scripts/e2e.mjs            # full happy path
BASE=http://localhost:8787 W=1280 REFUND=1 node scripts/e2e.mjs  # refund, uses ?demo=1 (2-minute deadline)
```

## Out of scope for the MVP / coming soon

- **Coming soon:** email newsletters from the artist to her collectors and followers.
- Card on-ramp, marketplace, international shipping, ratings/messaging, full tokenization. The certificate and royalty info are designed so those can be added later.

## License

MIT

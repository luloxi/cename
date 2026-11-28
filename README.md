# CENAME

**The link for visual artists, with commissions that pay themselves on Stellar.** Every artist gets a Linktree-style profile at `cename.lulox.com.ar/@handle`: networks, featured works, commission types and an optional donation button. A collector commissions a piece; the USDC is locked in escrow and released in **four milestones of 25%** (budget, sketches, JPG, finals). If the deadline passes before the finals, the collector recovers whatever was not released yet. When the finals are approved, a **certificate of origin** is minted on-chain to the collector, with the work hash, artist, date, amount and royalty info ready for future resales.

Built for the **Sin Coordenadas / FLAT 2026 × Stellar** hackathon (Art track). The name plays with *mecenas* (patron): whoever commissions gets to *cenar* (dine on) art, and helps the artist eat too.

- **Live app (testnet):** https://cename.lulox.com.ar
- **Network:** Stellar **testnet only**. No real money is used.

## Contracts (testnet)

| What | ID |
| --- | --- |
| **CENAME v3 escrow (4 milestones + official extensions) + certificate** (Soroban), used by the app | [`CBPHVBAW4A5AA2XFEBQNJSDUX4CRBY4T5DM3V6LB2CXJVV34JSMUEGPP`](https://stellar.expert/explorer/testnet/contract/CBPHVBAW4A5AA2XFEBQNJSDUX4CRBY4T5DM3V6LB2CXJVV34JSMUEGPP) |
| CENAME v2 escrow (4 milestones, no extensions), first v4 release | [`CBJLM7FSP54F7OLRDOSLYD3PLXDGBCAQLL374IUJQ2BRVOWJIKANFMM2`](https://stellar.expert/explorer/testnet/contract/CBJLM7FSP54F7OLRDOSLYD3PLXDGBCAQLL374IUJQ2BRVOWJIKANFMM2) |
| CENAME v1 escrow (advance + balance), used up to v3 | [`CCYULRO4ML6VUOCTYGPDIGJV6FDUO2X7U5LTVDMFRSH26NTIHIUKFZBV`](https://stellar.expert/explorer/testnet/contract/CCYULRO4ML6VUOCTYGPDIGJV6FDUO2X7U5LTVDMFRSH26NTIHIUKFZBV) |
| CENAME v4: certificates for commissions escrowed on Trustless Work | [`CCOZP4KE4ZLWMWYMEORLKLO7WBQAYT3TEERQD564IXKJO4ZFZ23TQ4GC`](https://stellar.expert/explorer/testnet/contract/CCOZP4KE4ZLWMWYMEORLKLO7WBQAYT3TEERQD564IXKJO4ZFZ23TQ4GC) |
| Testnet USDC (Circle) Stellar Asset Contract | [`CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`](https://stellar.expert/explorer/testnet/contract/CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA) (`USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`) |

## Transacciones en testnet

Contract v3 (4 milestones + official extensions + certificate), used by the app: [`CBPHVBAW4A5AA2XFEBQNJSDUX4CRBY4T5DM3V6LB2CXJVV34JSMUEGPP`](https://stellar.expert/explorer/testnet/contract/CBPHVBAW4A5AA2XFEBQNJSDUX4CRBY4T5DM3V6LB2CXJVV34JSMUEGPP)

Transactions shown in the pitch deck (28 Nov 2026, Stellar testnet):

| Step | Transaction |
|---|---|
| `accept`: budget accepted, first 25% to the artist (commission #26) | [91b2a875…8f81](https://stellar.expert/explorer/testnet/tx/91b2a875c58e27788b8eff873e25e48146eb50452e82377bce999af85f518f81) |
| `accept_extension`: collector accepts the artist's official extension (commission #29) | [4b677423…a6ab](https://stellar.expert/explorer/testnet/tx/4b6774234b810bcfdf2882772c81c8bf85afd0adb027faa02d8ced89cd4aa6ab) |
| `approve`: finals approved, last 25% + certificate of origin in the same transaction (commission #31) | [45f851f1…4e29](https://stellar.expert/explorer/testnet/tx/45f851f186c10027d0cc64eb08694c6e6dfcb08b97b49db5099d2763bd0d4e29) |
| `set_registry`: DNDA file number linked to the certificate (commission #13) | [b1cb8bfb…b890](https://stellar.expert/explorer/testnet/tx/b1cb8bfb4cf22260a0b9628e27afe923be1946645f3f50777e1966836e39b890) |
| Donation: 3 USDC from Katho's profile (USDC payment) | [38e610ea…5a9b](https://stellar.expert/explorer/testnet/tx/38e610ead6157396dfcc24e5dac225ddbafd5684abae7102ef87658e2b5e5a9b) |

Full rehearsal on production (28 Nov 2026, commission #33, certificate of origin No. 0015):

| Step | Transaction |
|---|---|
| `accept`: budget accepted, first 25% to the artist (commission #33) | [caf22005…a44a](https://stellar.expert/explorer/testnet/tx/caf2200586c3d12f6da70c7c7fd033b3535fe939e8c2f07cb27f5f104dd2a44a) |
| `set_registry`: DNDA file number linked to certificate No. 0015 (commission #33) | [cebb5304…aa30](https://stellar.expert/explorer/testnet/tx/cebb5304a2cde94bf62740761ae08a4b30b351725432b23e2e09ae37c738aa30) |


## Verified transactions, contract v3

Four milestones on Katho's profile (5 USDC): `create` [775957da…](https://stellar.expert/explorer/testnet/tx/775957da6e077476398f8ee832a5480ab69a039016d0ac09284fe0c2aba568f4) · `accept` 25% [f6663302…](https://stellar.expert/explorer/testnet/tx/f666330260f5591386eeaf9d20cb56fee79ff1979174030e8686723e071dd2e2) · `submit_sketches` [1e278d96…](https://stellar.expert/explorer/testnet/tx/1e278d964e091cecf4ddc73dc1e262f007caa847aa109400dcd943f1b32be435) · `approve_sketches` 25% [6b8b196c…](https://stellar.expert/explorer/testnet/tx/6b8b196c86bbe84f09d66b15ff7ce9cf18023205006f6d94a2c6531044b8fd9b) · `deliver_jpg` 25% [3dc01fb8…](https://stellar.expert/explorer/testnet/tx/3dc01fb8cbc4b0bf3be1e9192103195b3fd77542a643a3919b35a88b6211e440) · `deliver_finals` (with DNDA number) [95e29078…](https://stellar.expert/explorer/testnet/tx/95e290781fc19971e24e7f017c26cadd8602560d60da9bd5f5b09d1b5b419582) · `approve` last 25% + certificate [1a7ca569…](https://stellar.expert/explorer/testnet/tx/1a7ca569c1dec9084b6473f37558fbcc91434c1571f1085b165d5c28e8052b24) · `set_registry` (DNDA) [35c150e5…](https://stellar.expert/explorer/testnet/tx/35c150e59fac5489ef7b67d3c8961650cacf5c68365aa6788bee143f24f7b095).

Partial refund (2 USDC, `?demo=1`): `create` [e2296a29…](https://stellar.expert/explorer/testnet/tx/e2296a2970b520f5ea6e73221379716582f4a2e38ccec261f1be3fd5a98ce930) · `accept` [f5e634ae…](https://stellar.expert/explorer/testnet/tx/f5e634ae5c75c76d0094b8b576c9d40a806ebf5cc2b02fd9ecdb8350eefe5601) · `submit_sketches` [675d0e6c…](https://stellar.expert/explorer/testnet/tx/675d0e6cf04d18659a6a077bae996d204e54c69b7a58d0eadd02587e375ff3d2) · `approve_sketches` [893d01ff…](https://stellar.expert/explorer/testnet/tx/893d01fffb6ac6376d58c464900d32c7fd7ba3c893fed97aafb589a38d542fe0) · `refund` 50% back, tranche 1 and 2 stay with the artist [71d831e1…](https://stellar.expert/explorer/testnet/tx/71d831e1fe5dd4bc38ada9d95e7bf04891c01da18f97bac6299d8eaaf46fab0e).

### Official extension

Katho's profile, `?demo=1` (2-minute deadline): `create` [9524e37f…](https://stellar.expert/explorer/testnet/tx/9524e37f9840877fd6fc8da5ec75a7bcec0254bce160c4ae64ff659e9e411e67) · `accept` (25%) [8c00ee1a…](https://stellar.expert/explorer/testnet/tx/8c00ee1a25d66b65c041937f1a71f645d1b539b5efd869beeda22ef17750d6dd) · `request_extension` (+1 day, with a reason) [ffa4bd12…](https://stellar.expert/explorer/testnet/tx/ffa4bd125bf5b4b57a0fde54d72513b8a27c918439d767ebd14e936bbfb34372) · `accept_extension` by the collector [e8756baf…](https://stellar.expert/explorer/testnet/tx/e8756baf237741a0135d8ff3e600bb62e8f9f38fd3c894af8d35be756287d35a). After the original 2 minutes, the refund was not offered: it follows the extended deadline (also covered by the `extension_moves_the_refund_deadline` unit test).

## Verified transactions, contract v2 (Stellar Expert, testnet)

Four milestones on Kathonejo's profile (5 USDC, "Conejito digital"):

| Step | Tx |
| --- | --- |
| `create` – 5 USDC locked | [74b4c89d…](https://stellar.expert/explorer/testnet/tx/74b4c89d42b9873c2a0a3a8c96ede39f9d8f8f6715049f71a8f04d1b205d60c6) |
| `accept` – budget approved, 25% to the artist | [c541bffa…](https://stellar.expert/explorer/testnet/tx/c541bffac17e229258e259470f570fc0b1c7e19238ec1d78f84cd0a3c3b99aa8) |
| `submit_sketches` | [af6ce646…](https://stellar.expert/explorer/testnet/tx/af6ce6462ac13a474e2f3eb7b8c8c93686b19404ec05b005110f47f373f1def1) |
| `approve_sketches` – 25% | [2d817568…](https://stellar.expert/explorer/testnet/tx/2d81756836638f38d4dcb59fea9c8537519e97b5902a58e0ecf47e4c06890113) |
| `deliver_jpg` – 25% on delivery | [7f53397d…](https://stellar.expert/explorer/testnet/tx/7f53397dbc8fb14dab8732ca10c2bcd7f183ae5ceff7c875cefc598567e896d0) |
| `deliver_finals` | [323614c7…](https://stellar.expert/explorer/testnet/tx/323614c76750e7565be8be272e9e89f6e168c247c9a18ce094ad6dc036c4151e) |
| `approve` – last 25% + certificate minted | [d4e4ca81…](https://stellar.expert/explorer/testnet/tx/d4e4ca8107ffd8de0df69da17965998381630b3b3cd34edfec8072e99ebd6081) |
| `set_registry` | [0fc88494…](https://stellar.expert/explorer/testnet/tx/0fc88494bffd25d3394d4c6a5d7f4d6648e448bb857df9f8911011e066926350) |

Partial refund (Katho, "Boceto mágico", 2 USDC, `?demo=1` 2-minute deadline): `create` [342839d5…](https://stellar.expert/explorer/testnet/tx/342839d5909e6ce6c220c2e31b62ca9d75b706e0ad2d1cdc77d1e169f95c5c15) · `accept` [2eef5f65…](https://stellar.expert/explorer/testnet/tx/2eef5f654a05c546dd3aa05497c7070a76da1f72238636d9ad01a64a899a89bd) · `submit_sketches` [292a7324…](https://stellar.expert/explorer/testnet/tx/292a732414f1ddd6dafd1d0a8f6b06cf9588a614dc6acf46cc17d7678b515d48) · `approve_sketches` [9f17143b…](https://stellar.expert/explorer/testnet/tx/9f17143ba530314dc31a33dcdc69d2a0421bdf702d5089c7a16e1aa4c5fb21c7) · `refund` after the deadline, 1 USDC (50%) back to the collector [5335b54c…](https://stellar.expert/explorer/testnet/tx/5335b54cc665808679efca56815faace48231861877a3f1b88dc81579af7dd9d).

A brand-new artist (created through `/crear` with a test wallet) received and collected a full commission: `create` [7fec63e8…](https://stellar.expert/explorer/testnet/tx/7fec63e8add1a71cebea5dc3523d8d800578839ec6aa2f9dc5a71242eae42f05) … `approve` [e03d4bc9…](https://stellar.expert/explorer/testnet/tx/e03d4bc91f875af9b11983af6d19d989c52183199d2e0f4dfc1a4b673acde10f).

## Verified transactions, contract v1 (up to v3)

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

| Milestone | Who signs | Function | Released |
| --- | --- | --- | --- |
| 0. Commission | collector | `create(collector, artist, token, title, brief, total, deadline_secs, royalty_bps)` | 100% locked in the contract |
| 1. Budget approved | artist | `accept(id)` | 25% → artist |
| 2. Sketches | artist, then collector | `submit_sketches(id, url, hash)` → `approve_sketches(id)` | 25% → artist |
| 3. JPG | artist | `deliver_jpg(id, url, hash)` | 25% → artist, on delivery |
| 4. Finals | artist, then collector | `deliver_finals(id, url, hash)` → `approve(id) -> cert_id` | last 25% (+ rounding) → artist, certificate → collector |
| Official extension | artist, then collector | `request_extension(id, new_deadline, reason)` → `accept_extension(id)` or `reject_extension(id)` | – (the deadline moves; refunds use it) |
| Deadline passed | collector | `refund(id)` | whatever was not released → collector (status ≤ JPG only; once finals are delivered the artist is protected) |

**The first 25% is never refunded:** once the artist accepts the budget it is released, and `refund` only returns `total − released`. Status codes: 0 created · 1 budget ok · 2 sketches sent · 3 sketches ok · 4 JPG · 5 finals sent · 6 completed · 7 refunded. The artist can resend sketches or finals while they wait for approval. Other functions: `set_registry(cert_id, registry)` (artist links an official registry such as Argentina's DNDA), `transfer(from, to, cert_id)`, reads `get`, `count`, `certificate`, `cert_count`, `owner_of`, `royalty_info` (ERC-2981 style), `name`, `symbol`. Every step requires the right party's signature (`require_auth`). Unit tests: `four_milestones`, `partial_refund_after_deadline`, `no_refund_once_finals_delivered`, `extension_moves_the_refund_deadline`.

The certificate is an NFT-style record held by the contract (`owner_of`, `transfer`, `name`, `symbol`) with: commission id, collector, artist, title, work URL, work SHA-256 hash, amount, token, royalty basis points, issue timestamp and official registry reference.

### Artist profiles: a better Linktree for visual artists (v4)

Any artist creates a profile at **`/crear`** in three light, letter-style steps: who you are (name, `@handle`, line, place, photo), your places and works (portfolio, networks, featured works uploaded to R2 or pasted as URLs) and your commissions (types with price, delivery days and royalties, plus an optional donation with a suggested amount). The profile lives at `cename.lulox.com.ar/@handle`; commissions pay out to the wallet that created it.

**Login:** Freighter (or the demo test wallet) signs a server challenge (`GET /api/auth/challenge` → SEP-53-style signature `"Stellar Signed Message:\n" + message` → `POST /api/auth/wallet`); the Worker verifies it and sets an HttpOnly session cookie. Only the profile's wallet (or its linked Google email, see below) can edit it.

**Storage:** profiles are stored in Workers KV (`profile:<slug>`, `addr:<G…>`), images in R2 (`cename-media`). A D1 database was planned, but the Cloudflare account is at the free-plan limit of 10 D1 databases; KV covers this access pattern (read by handle, one profile per wallet).

### Sign-in modal and embedded wallets (v4.2)

One small **Entrar** modal: Google, username + password, and «Usar wallet» which unfolds the wallet options; «Registrate» switches the same modal to sign-up.

| Option | Who signs | How |
| --- | --- | --- |
| **Google** | embedded wallet (Worker) | Google Identity Services returns an ID token; the Worker verifies the JWT locally against Google's JWKS (RS256, `aud` = `GOOGLE_CLIENT_ID`, `iss`, `exp`, `email_verified`). No client secret is used or needed. |
| **Username + password** | embedded wallet (Worker) | PBKDF2-SHA256 (100,000 iterations, 16-byte salt) in Workers KV, constant work for unknown users, 8 failed tries per user/IP lock for 10 minutes. |
| **Wallet** | the user | Freighter, or any wallet through **Stellar Wallets Kit** (xBull, Albedo, Lobstr, Hana, Rabet…, loaded only when picked). SEP-53 signed challenge → session cookie. |

**Why a custodial testnet wallet and not Privy / Web3Auth / Passkey Kit:** Privy and Web3Auth both need a dashboard sign-up to get an app/client id (a human step, and their Stellar support sits outside their main EVM/Solana flows); Stellar's Passkey Kit (smart wallets) needs a transaction relayer and an indexer with their own keys, also sign-ups, and deploys a smart-contract wallet per user. A server-generated **testnet-only** keypair works today, is free and needs no human step: the secret is encrypted with AES-GCM using a key derived from the Worker secret `WALLET_KEY` and never leaves the Worker. On first sign-in the Worker-side wallet is created, the app funds it with Friendbot, opens the USDC trustline and loads 200 test dollars, so a new artist never sees the word "wallet". For mainnet this must be replaced by a non-custodial option (passkeys / Privy).

**Signatures control the profile:** every `POST /api/profiles` and `PUT /api/profiles/:slug` carries a wallet signature over `CENAME profile\n<slug>\n<sha256(body)>` (SEP-53 format). Wallet users sign it in Freighter/the kit (`x-cename-sig` header); for Google/password accounts the Worker signs it with the embedded wallet. The last proof is stored in `proof:<slug>`. Transactions of embedded accounts go through `POST /api/wallet/sign`, which only signs testnet transactions whose source (and every operation source) is that account's wallet.

**Katho:** `kathonejo@gmail.com` signs in with Google and can edit `/@kathonejo` because the profile lists that `googleEmail`. That session only grants CENAME profile editing. Her payout address is still the original testnet artist account; moving payouts to her Google embedded wallet is a one-line profile change, left for after the demo.

**Crypto out of sight:** the UI talks in dollars (`US$ 5` / `$5`). Wallet address, network, contract and Stellar Expert links live in **Configuración** (`/configuracion`), which also explains that the dollars are USDC travelling over the Stellar network.

**Alerts:** artists turn on email alerts and device alerts in Configuración. After a commission is created the app calls `POST /api/notify/commission` (once per commission; the Worker reads the commission from the contract and finds the artist's profile).
- **Web push:** installable PWA (`manifest.webmanifest`, icons, `sw.js`). Pushes are sent with VAPID (ES256 JWT signed in the Worker, `VAPID_JWK` secret, `VAPID_PUBLIC` var) and carry no payload; the service worker asks `/api/notify/latest` what it was about and opens the ticket.
- **Email:** wired to Cloudflare Email Sending (`env.EMAIL.send`), off until set up. Human steps: onboard `lulox.com.ar` in Email Sending (adds SPF/DKIM/MX records on the `cf-bounce` subdomain and DMARC), add `"send_email": [{ "name": "EMAIL" }]` and `EMAIL_FROM` (e.g. `avisos@lulox.com.ar`) to `wrangler.jsonc`. On the Workers Free plan Email Sending only delivers to verified destination addresses; mailing any artist needs Workers Paid (US$5/month, 3,000 emails included). Tests never email real people.

**Account menu:** the header only shows an avatar circle (lulox.com.ar style). It opens: my profile / edit, my commissions, balance in dollars (USDC detail in Configuración), add test money, settings, switch account and sign out. With the test accounts it also switches between collector and artist.

**Profiles in the artist's voice:** profiles speak in first person ("Encargame una obra", "Sobre mí"). Every artist can rewrite those texts in artist mode (`copy` in the KV profile: commissions title, subtitle and intro, bio title, works title and note, donation title and text); empty fields fall back to first-person defaults in the UI language. Only the owner's signed save can change them. Katho's texts are written from her own bio and pages.

**Collector profiles (optional):** at `/crear` you choose artist or collector. A collector page shows name, photo, bio, links and works they own, with no commission section; collectors are left out of the artist directory. Commissioning never requires a profile.

**Prices come from the server:** the commission letter reads price, delivery and royalties from the published profile (KV, or Katho's config in `src/artist.ts`), never from local edits. For Google/password accounts the Worker refuses to sign a `create` whose total and royalty don't match one of the artist's published types (`bad_price`), and refuses any call to another contract. Freighter users sign on their own, so this check can't apply to them; a price registry inside the contract would close that gap (roadmap). Katho's prices: Boceto mágico US$5, Conejito digital US$12, Retrato en conejo US$20, Pintura en lienzo US$40 (4 × 25% = 1.25 / 3 / 5 / 10, exact in 7-decimal USDC units).

**Theme:** the switch overrides `prefers-color-scheme` everywhere (class, CSS `color-scheme`, `<meta name="color-scheme" content="light dark">` so mobile browsers don't auto-darken, PWA theme color) and is remembered. No boxes behind text: light text on dark paper, dark ink on pastel blocks.

### Landing

`/` explains CENAME in plain words (hero, 3 steps, featured artists, calls to commission or create an artist profile). Old links like `/#/encargo/12` redirect to `/@kathonejo#/encargo/12`.

**Kathonejo** (Katherine Sánchez Carrasco) lives at `/@kathonejo`:

| Type | Price (testnet USDC) | Delivery | Royalties |
| --- | --- | --- | --- |
| Boceto mágico (ink) | 5 | 5 days | 5% |
| Conejito digital (digital illustration) | 12 | 10 days | 10% |
| Retrato en conejo (watercolor) | 20 | 14 days | 10% |
| Pintura en lienzo (acrylic, mixed media) | 40 | 30 days | 15% |

All types are paid in 4 parts of 25%. **Hidden demo mode:** `?demo=1` gives every new commission a **2-minute deadline**, so the (partial) refund can be shown live. **Artist mode** (`#/artista`): the owner edits everything and saves to KV; anyone else can try changes saved only in their browser.

**Studio journal (bitácora):** on every commission the artist posts dated notes, sketches (images uploaded to R2, with their SHA-256) and free progress marks. They release no money and the collector sees them on the ticket. Milestone deliverables (sketches, JPG, finals) can also be uploaded to R2 from the delivery form; their hash goes on-chain. Stored in Workers KV (`journal:<contract>:<id>`), since D1 is at the account limit.

**Collector network:** with the same login, collectors follow artists (`/api/follows`) and get **Mis encargos** (`/mis-encargos`): every commission they made with its milestone status, the artists they follow with their latest works, and a directory to discover more.

**DNDA + tokenization:** when delivering the finals the artist can enter her DNDA (Argentina's National Copyright Office) file number; it pre-fills the on-chain `set_registry` once the certificate exists. `/manual-dnda` is a short guide based on the official argentina.gob.ar procedures, and `/tokenizacion` explains tokenization (CNV RG 1069/2025 and RG 1150/2026 sandbox, PSAV registry, trusts, verified real cases) with links to every source. It is not legal or financial advice. `/terminos` holds the terms and conditions (first 25% not refundable, later parts refundable until released, extensions, royalties, testnet only); the commission letter links to them ("by signing you accept…").

**Theme and language:** a header copied from lulox.com.ar (language flags ES/EN, theme swatches, avatar menu). Dark theme is carbon paper: the background goes dark, while the yellow, pink and sky-blue blocks keep their pastel tones with dark ink on them (AA contrast). The choice is remembered and the default follows `prefers-color-scheme`.

Artwork and photo come from Kathonejo's public pages ([linktr.ee/kathonejo](https://linktr.ee/kathonejo) and [kathonejo-obras.vercel.app](https://kathonejo-obras.vercel.app)) and are served from `public/katho/`. They belong to the artist and are used with her participation in the team.

Visual language follows the pitch deck: Special Elite / Courier Prime / IBM Plex Mono, cream paper texture, pastel yellow, pink and sky blue blocks with ink borders. The commission is a letter; its follow-up is a typewriter ticket with a log; the certificate carries the artist's stamp.

### Frontend: `src/` (Vite + React + `@stellar/stellar-sdk` + Freighter)

- Spanish and English UI (artist-entered text stays as written), light and dark themes, mobile first.
- Two ways to try it: **Freighter** (switch it to Testnet), or **demo accounts**: the app creates a collector and an artist keypair in the browser, funds them with Friendbot, adds the USDC trustline and requests 200 testnet USDC from the faucet. A toggle lets one person play both roles.
- The artist can pick the work file; its SHA-256 is computed locally and stored on-chain as the work hash.
- Every step links to its transaction on Stellar Expert.

### Worker: `worker/index.ts` (Cloudflare Workers)

Serves the static app and the API: auth (`/api/auth/*`, `/api/me`), profiles (`GET /api/profiles/:slug`, `POST /api/profiles`, `PUT /api/profiles/:slug`, `GET /api/profiles/check/:slug`, `GET /api/profiles/by-address/:G`), image upload to R2 (`POST /api/upload`, images up to 3 MB, served from `/media/*`) and `POST /api/faucet`, a **testnet-only** USDC faucet that sends 200 testnet USDC to an account that already trusts USDC. The faucet key is a Cloudflare secret (`FAUCET_SECRET`), never in the repo. A `staging` environment (`wrangler deploy --env staging`, `cename-staging.*.workers.dev`) is used to test every change before it goes live.

## Escrow providers: Trustless Work integration

Escrow sits behind a small `EscrowProvider` interface (`src/escrow/`) with two implementations, chosen by the Worker's `ESCROW_PROVIDER` variable:

- **CENAME contract** (the default when the flag is off; commissions created before the switch stay on it): the Soroban contract above. The final release and the certificate of origin happen in the same `approve` call. No platform fee.
- **[Trustless Work](https://docs.trustlesswork.com)** (`ESCROW_PROVIDER=trustless`, testnet, live in production for new commissions): every commission gets its own Trustless Work multi-release escrow that holds the USDC and pays the artist in four 25% milestones. The certificate of origin and the DNDA registry link are written to the CENAME contract v4 in a separate transaction after the last release.

```mermaid
sequenceDiagram
  participant C as Collector
  participant A as Artist
  participant W as CENAME Worker
  participant TW as Trustless Work escrow
  participant K as CENAME contract v4
  C->>TW: deploy + fund (100%), approve milestones 1 and 3
  A->>TW: accept / deliver sketches / JPG / finals (evidence = url + hash)
  C->>TW: approve sketches, approve finals
  W->>TW: release each approved milestone (25% each)
  Note over W,K: separate transaction, not atomic with the last release
  W->>K: mint certificate (only after all 4 milestones are released on-chain)
  A->>K: link DNDA registry number
```

How it maps, and what does not map one to one:

- **Calls.** The Trustless Work REST API (v1, `dev.api.trustlesswork.com`) is called only from the Worker, with the API key as a Worker secret. The Worker builds each transaction, the collector or artist signs it in their own wallet, and the Worker submits it. Each step is idempotent: operator steps are derived from on-chain milestone state, so running them twice does nothing.
- **Fees.** Trustless Work charges 0.3% and CENAME takes a 0.7% `platformFee`, 1% in total on every release. The CENAME contract charges nothing, so this is a real difference between the two providers.
- **Roles.** Trustless Work v1 has a single approver per escrow. The collector is the approver; the artist is the service provider. The budget and JPG milestones are pre-approved by the collector when the escrow is created, mirroring the CENAME contract, where those two pay out when the artist acts. The CENAME operator key is the release signer and the platform address, so it pays out what the collector approved. A CENAME-held key is the dispute resolver.
- **Certificate.** The live CENAME contract only issues a certificate inside `approve`, so contract v4 adds an admin-only `mint`, one per escrow. Payment and certificate are two transactions. If the mint failed, the money would already be with the artist; the Worker finishes any pending release or mint the next time the commission is opened.
- **Deadline and extensions.** Trustless Work escrows have no deadline. CENAME keeps the deadline and official extensions off-chain in the Worker, signed by both parties (SEP-53 message or session). The CENAME contract enforces them on-chain.
- **Refund after the deadline.** There is no refund call. The collector disputes each unpaid milestone (one transaction each) and the resolver sends it back to the collector, minus the 1% fees.

Contract v4 (certificate for external escrows): [`CCOZP4KE…`](https://stellar.expert/explorer/testnet/contract/CCOZP4KE4ZLWMWYMEORLKLO7WBQAYT3TEERQD564IXKJO4ZFZ23TQ4GC), admin set in [`c025eed8…`](https://stellar.expert/explorer/testnet/tx/c025eed8ceb1cedb6acadddf81cd6960b662dc46cf225b7a2a837b65ba7cb9f2).

Full commission on staging (escrow [`CASGJ25B…`](https://stellar.expert/explorer/testnet/contract/CASGJ25B47K2IMKKJ4SGQLGXUZGYEJ3HHWZMBE626NCA25YLQBD34B7F)):

| Step | Transaction |
| --- | --- |
| deploy (collector) | [`388767ad…`](https://stellar.expert/explorer/testnet/tx/388767ad5f1a5293da22d806c04c0382b80e268eb01c4d25326687d63ae2d03a) |
| fund | [`8186e39c…`](https://stellar.expert/explorer/testnet/tx/8186e39cc8c281e69d83facd27e72db0b5a4447487e21630beafbb6b49e16956) |
| approve budget + JPG milestones | [`ba083c78…`](https://stellar.expert/explorer/testnet/tx/ba083c7836d1d3eab39b1e3338556719401fef22183c7103565dec93a8468044) · [`bf9396f2…`](https://stellar.expert/explorer/testnet/tx/bf9396f2905d5fcd3fa1713f3611d0cbcb185909f16fb34bd2a26134c9419c16) |
| artist accepts | [`9f534261…`](https://stellar.expert/explorer/testnet/tx/9f53426159db0ab15cf570b3b9a229ff6971043a0f3fa78468e27b0df2aff2e5) |
| release 1/4 | [`c550db77…`](https://stellar.expert/explorer/testnet/tx/c550db77652d6a27e6ff6ac53c87de13112d2f44b27db6eb7e190aa5b0960555) |
| sketches delivered | [`fcaade89…`](https://stellar.expert/explorer/testnet/tx/fcaade898d5c6ef6ff50b17a354ca9fec974a7a2bb25503e5edcd2b5686f7e0e) |
| sketches approved | [`7d3a10d9…`](https://stellar.expert/explorer/testnet/tx/7d3a10d9ea11d6b00690727e5867a070bcad4112b750558cd5b99f0bd1510426) |
| release 2/4 | [`f5652fe6…`](https://stellar.expert/explorer/testnet/tx/f5652fe60d1e4fc0f3e769744decc5f36b9c26edc594259fef18ceb8545c89c5) |
| JPG delivered | [`bf619590…`](https://stellar.expert/explorer/testnet/tx/bf6195903cb69ed8d87568bb1ef4eb1c2d9aa69824b43c94ee2ecfcd2f5059fa) |
| release 3/4 | [`74f935f7…`](https://stellar.expert/explorer/testnet/tx/74f935f7a5fe215c7078e8698375c210cf6253bb3464f977a94ed163fdca4057) |
| finals delivered | [`d05c199a…`](https://stellar.expert/explorer/testnet/tx/d05c199af8d160073d3982d89d72ac1cdcaad9dacc1c451c0372b238fb50f92c) |
| finals approved | [`63bacfc4…`](https://stellar.expert/explorer/testnet/tx/63bacfc485fe9526aed052a122b93742608202cda65abf5f1af2077bd5b802f4) |
| release 4/4 | [`6c7cd97f…`](https://stellar.expert/explorer/testnet/tx/6c7cd97fc93a8998daac3e3e1fe65efad693ab3579d13244fcdf8a6332ae4f38) |
| certificate minted (CENAME v4) | [`14714190…`](https://stellar.expert/explorer/testnet/tx/1471419004e2751d2dcb834fe1c5c915d5932564af8a57fa465bdf8ea8fbab22) |
| DNDA registry linked (CENAME v4) | [`2ea3ed29…`](https://stellar.expert/explorer/testnet/tx/2ea3ed292bb49e1096529e5506cbf073d1e224cd35e449bda8f22923451c323e) |

Refund after the deadline, two milestones paid (escrow [`CA5UWJP2…`](https://stellar.expert/explorer/testnet/contract/CA5UWJP2TIJ3C2GX4EDV33LDVAXSGUL3VNITF3GGOCDZOMZPUCXWPMIV)):

| Step | Transaction |
| --- | --- |
| release 1/4 and 2/4 | [`8db751ca…`](https://stellar.expert/explorer/testnet/tx/8db751ca6bb87f1fa16735457db05a7dd5c94a2836ea978e044c9161069681d3) · [`1639f0b1…`](https://stellar.expert/explorer/testnet/tx/1639f0b1b9b0992650d6b4334f9be1f639e0465f862ebcd7cded0f69f9a6912f) |
| collector disputes JPG milestone | [`159438da…`](https://stellar.expert/explorer/testnet/tx/159438dafdccdf72933bef5e1abba34d033b851ec650ade87857724c889d12f1) |
| resolver returns it | [`347859a5…`](https://stellar.expert/explorer/testnet/tx/347859a51c1ef8496a7cce96daf5cffd6964842ac862af5d5c326f32c8fb00b6) |
| collector disputes finals milestone | [`6688cb9e…`](https://stellar.expert/explorer/testnet/tx/6688cb9e8a1478b58ba4e6f6d033078417387641afa0c927b0e411707bdbad26) |
| resolver returns it | [`322547f1…`](https://stellar.expert/explorer/testnet/tx/322547f18414af7d5804a2a6f51e5035a565afcf0f0d5c52a1ac861dd726613c) |

## Setup

Requirements: Rust with the `wasm32v1-none` target, [Stellar CLI](https://developers.stellar.org/docs/tools/cli) ≥ 23, Node 20+, pnpm.

```bash
pnpm install

# Contract
cargo test                       # unit tests (4 milestones, partial refund, finals protect the artist)
stellar contract build
stellar keys generate me --network testnet --fund
stellar contract deploy --wasm target/wasm32v1-none/release/cename.wasm --source me --network testnet
# put the new contract id in src/config.ts

# Testnet USDC for an account (trustline + buy on the testnet DEX)
SECRET=$(stellar keys show me) node scripts/get-usdc.mjs 50

# App
echo "FAUCET_SECRET=$(stellar keys show me)" > .dev.vars   # testnet key, git-ignored
pnpm build && pnpm exec wrangler dev
pnpm exec wrangler secret put FAUCET_SECRET   # testnet faucet key
pnpm exec wrangler secret put WALLET_KEY      # random 32 bytes, base64: encrypts embedded testnet wallets (keep a copy!)
pnpm exec wrangler secret put VAPID_JWK       # P-256 private JWK for web push (VAPID_PUBLIC goes in vars)
pnpm run deploy
```

End-to-end UI test (Playwright, real testnet transactions):

```bash
BASE=http://localhost:8787 W=390 node scripts/e2e.mjs            # Katho: donation + 4 milestones + certificate
BASE=http://localhost:8787 W=1280 REFUND=1 node scripts/e2e.mjs  # partial refund, uses ?demo=1 (2-minute deadline)
BASE=http://localhost:8787 W=390 THEME=light LANG_=es node scripts/e2e-v4.mjs  # new artist: create profile, get commissioned, get paid
BASE=http://localhost:8787 SLUG=<handle> node scripts/shots-v4.mjs              # deck screenshots, light/dark × es/en
BASE=http://localhost:8787 W=390 node scripts/e2e-login.mjs                     # sign-in modal, password accounts, embedded wallet, alerts
BASE=http://localhost:8787 node scripts/landing-shots.mjs                       # landing at 390/1280 + internal links
BASE=http://localhost:8787 node scripts/theme-check.mjs                         # theme switch beats the system setting, survives reload
USDC_SAC=… BASE=http://localhost:8787 node scripts/price-check.mjs              # Worker refuses to sign commissions with a price the artist didn't publish
```

## Out of scope for the MVP / coming soon

- **Coming soon:** email newsletters from the artist to her collectors and followers.
- **Roadmap:** non-custodial embedded wallets for mainnet (passkeys / Privy), custom profile colors, dispute resolution for milestones, D1 instead of KV when a database slot is free.

## Stellar Scaffold and Stellar Wallets Kit

CENAME was not started from [Scaffold Stellar](https://github.com/theahaco/scaffold-stellar). What we took: **Stellar Wallets Kit** (the wallet picker Scaffold uses), added as a lazily loaded option in the sign-in modal. Worth adding later from Scaffold: generated TypeScript contract clients (`stellar contract bindings typescript`) instead of the hand-written calls in `src/stellar.ts`; its `environments.toml` for local/testnet/mainnet contract ids; and its contract-watch dev loop. Not adopted now because they would touch every contract call a few hours before the demo.
- Card on-ramp, marketplace, international shipping, ratings/messaging, full tokenization. The certificate and royalty info are designed so those can be added later.

## Credits

CENAME was made by [Lulox](https://lulox.com.ar) and [Kathonejo](https://kathonejo.com).

- Lulox: [lulox.com.ar](https://lulox.com.ar) · [GitHub](https://github.com/luloxi) · [X](https://x.com/LuloxDev) · [Instagram](https://instagram.com/lulo.bianco) · [Telegram](https://t.me/lulox) · [LinkedIn](https://linkedin.com/in/lulox)
- Kathonejo: [kathonejo.com](https://kathonejo.com) · [Instagram](https://www.instagram.com/kathonejo) · [X](https://x.com/kathonejo) · [Farcaster](https://farcaster.xyz/kathonejo) · [objkt](https://objkt.com/users/tz1RJrNjLgJfuJvWEvBgzBXdbeCnL5SKxMyj)

## License

MIT

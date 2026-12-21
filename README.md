# CENAME

**The link for visual artists, with commissions that pay themselves on Stellar.** Every artist gets a Linktree-style profile at [cename.com.ar](https://cename.com.ar)`/@handle`: networks, featured works, commission types and an optional donation button. A collector commissions a piece, the USDC is locked in escrow and released in **four milestones of 25%** (budget, sketches, JPG, finals). If the deadline passes before the finals, the collector recovers whatever was not released yet. When the finals are approved, a **certificate of origin** is minted on-chain to the collector, with the work hash, artist, date, amount and royalty info ready for future resales.

The name plays with *mecenas* (patron): whoever commissions gets to *cenar* (dine on) art, and helps the artist eat too.

- **Live app (testnet):** [https://cename.com.ar](https://cename.com.ar)
- **Network:** Stellar **testnet only**. No real money is used.
- **Disputes process:** [https://cename.com.ar/disputas](https://cename.com.ar/disputas)

## What is live today

- **4% platform fee.** CENAME charges 4% on every release, 4.3% in total with the 0.3% Trustless Work fee. Prices and fees are recalculated on the server.
- **Collect in Argentine pesos (ARS) with Gaian.** From Settings, an artist scans an Argentine QR and cashes out testnet USDC to pesos through the Gaian sandbox. The Worker signs the Gaian requests with HMAC, the session is required and there is a per-IP limit. A "Use test QR (sandbox)" button lets anyone try it without scanning.
- **Paymaster with Stellar fee-bump transactions.** CENAME pays the network fee in XLM from its sponsor account, so users never need XLM. The Worker only sponsors CENAME transactions (\`POST /api/paymaster\`) and applies a per-IP limit.
- **Disputes process.** The rules are written in Spanish and English at [cename.com.ar/disputas](https://cename.com.ar/disputas): who decides, response times, evidence, and how the escrow is released or refunded. It is linked from the footer, the commission form and the ticket.

## Contracts (testnet)

- **Trustless Work multi-release escrow** holds the USDC of each new commission ([Trustless Work docs](https://docs.trustlesswork.com)).
- **CENAME v4**, certificates of origin for commissions escrowed on Trustless Work: [\`CCOZP4KE4ZLWMWYMEORLKLO7WBQAYT3TEERQD564IXKJO4ZFZ23TQ4GC\`](https://stellar.expert/explorer/testnet/contract/CCOZP4KE4ZLWMWYMEORLKLO7WBQAYT3TEERQD564IXKJO4ZFZ23TQ4GC)
- **Testnet USDC (Circle)** Stellar Asset Contract: [\`CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA\`](https://stellar.expert/explorer/testnet/contract/CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA) (\`USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5\`)

## Transactions on testnet

New features (20 Dec 2026, Stellar testnet):

- Gaian sandbox payment in pesos (ARS), completed end to end: [\`398c5dfe…449d0e\`](https://stellar.expert/explorer/testnet/tx/398c5dfe2bc6a18ed34dea101cb5fb884adc89048b7ffbfaed280e41c0449d0e)
- Paymaster fee-bump, the sponsor account pays the network fee and the user's XLM balance stays untouched: [\`91f07db6…b9be1\`](https://stellar.expert/explorer/testnet/tx/91f07db6b3a273bbe4b769e35c32663e521448066d00453632312ac94cfb9be1)

CENAME v4 certificate contract, admin set: [\`c025eed8…b9f2\`](https://stellar.expert/explorer/testnet/tx/c025eed8ceb1cedb6acadddf81cd6960b662dc46cf225b7a2a837b65ba7cb9f2)

Production smoke test (28 Nov 2026, commission 100001, 22 USDC, certificate 100004, escrow [\`CBLTYNH2…HAE5\`](https://stellar.expert/explorer/testnet/contract/CBLTYNH2NOCBHOFYMOL525CJKV7TLTMTXAUPTNEERSUUGLMCAJ6HHAE5)):

- deploy (collector): [\`4fde308e…1249\`](https://stellar.expert/explorer/testnet/tx/4fde308e845b43f58ad7780bf57f38c8a08f6b0b9824d6f91e90acf09ed31249)
- fund: [\`39a9d18d…3f60\`](https://stellar.expert/explorer/testnet/tx/39a9d18dc1602a4fc001a420ed696b2b539912620bd1c1dff30aaa1075f03f60)
- approve budget milestone: [\`a69afbb9…5326\`](https://stellar.expert/explorer/testnet/tx/a69afbb95a55d15095ce4651bdc1d24037f4b6033ad95346fa381facd0995326)
- approve JPG milestone: [\`7f75372c…7698\`](https://stellar.expert/explorer/testnet/tx/7f75372cd6e742ce3052e5161b2af076f42b46f4409f9ffaa07cf0fec83c7698)
- artist accepts: [\`af0d03e6…8cc5\`](https://stellar.expert/explorer/testnet/tx/af0d03e625ce6f3c8fd705a709535c133390f97caff97326c16a242516448cc5)
- release 1/4: [\`d455da28…041b\`](https://stellar.expert/explorer/testnet/tx/d455da283125be75d517e7e086a66a69a6aeaf3cc954b335c7612a346f6c041b)
- sketches delivered: [\`a3239698…4197\`](https://stellar.expert/explorer/testnet/tx/a32396988ed220d890d52f2c122b561984dade8b15e8fcc3f94e5fa1305d4197)
- sketches approved: [\`700a2ac7…0f1\`](https://stellar.expert/explorer/testnet/tx/700a2ac7ca11698e1bd8d4422acede16be47204b2f50b2b17bd67f0e92b280f1)
- release 2/4: [\`a0c7e089…5020\`](https://stellar.expert/explorer/testnet/tx/a0c7e08972a9ab7ab283559446b56c625712b1f167789925775ddd13da2e5020)
- JPG delivered: [\`b7802278…9273\`](https://stellar.expert/explorer/testnet/tx/b7802278046738068c5dc54c508ee4e852b0cc51b500025cb9ad1c703eb09273)
- release 3/4: [\`008ff654…6e73\`](https://stellar.expert/explorer/testnet/tx/008ff65451ec475a9366fe43e56e582975d1c30072aac33ceeb5af4b64d46e73)
- finals delivered: [\`2f9c6d3f…170af\`](https://stellar.expert/explorer/testnet/tx/2f9c6d3fde23fe45798e1337984139282e6171f36d1d5b79b00bfe7d5d5170af)
- finals approved: [\`5568c1a3…a8e1\`](https://stellar.expert/explorer/testnet/tx/5568c1a38d31b3939439388adbeef1c625d221265e6c879e64136b01aab8a8e1)
- release 4/4: [\`93785e82…ba5c3b\`](https://stellar.expert/explorer/testnet/tx/93785e82034952c7a889bc89e7fa7a7c6c3c89983facd979e49ffc9427ba5c3b)
- certificate minted (CENAME v4): [\`1b7062bf…e1dd1\`](https://stellar.expert/explorer/testnet/tx/1b7062bf287d4e9ef7f497a9041db0843082d735763468f2b729f198e0ae1dd1)
- DNDA registry linked (CENAME v4): [\`cdac517a…2faa\`](https://stellar.expert/explorer/testnet/tx/cdac517ad8b31fbbf08859709c4d6f35945e302d44284576abe752ce58f62faa)

Refund after the deadline, two milestones already paid (verified on staging, escrow [\`CA5UWJP2…PMIV\`](https://stellar.expert/explorer/testnet/contract/CA5UWJP2TIJ3C2GX4EDV33LDVAXSGUL3VNITF3GGOCDZOMZPUCXWPMIV)):

- release 1/4: [\`8db751ca…81d3\`](https://stellar.expert/explorer/testnet/tx/8db751ca6bb87f1fa16735457db05a7dd5c94a2836ea978e044c9161069681d3)
- release 2/4: [\`1639f0b1…912f\`](https://stellar.expert/explorer/testnet/tx/1639f0b1b9b0992650d6b4334f9be1f639e0465f862ebcd7cded0f69f9a6912f)
- collector disputes the JPG milestone: [\`159438da…12f1\`](https://stellar.expert/explorer/testnet/tx/159438dafdccdf72933bef5e1abba34d033b851ec650ade87857724c889d12f1)
- resolver returns it: [\`347859a5…00b6\`](https://stellar.expert/explorer/testnet/tx/347859a51c1ef8496a7cce96daf5cffd6964842ac862af5d5c326f32c8fb00b6)
- collector disputes the finals milestone: [\`6688cb9e…db26\`](https://stellar.expert/explorer/testnet/tx/6688cb9e8a1478b58ba4e6f6d033078417387641afa0c927b0e411707bdbad26)
- resolver returns it: [\`322547f1…613c\`](https://stellar.expert/explorer/testnet/tx/322547f18414af7d5804a2a6f51e5035a565afcf0f0d5c52a1ac861dd726613c)

## How it works

New commissions at [cename.com.ar](https://cename.com.ar) use **[Trustless Work](https://docs.trustlesswork.com)** multi-release escrow on Stellar testnet (\`ESCROW_PROVIDER=trustless\`). Each commission gets its own escrow: the collector locks the USDC, and the artist is paid in four 25% milestones (budget, sketches, JPG, finals). After the last release, [CENAME contract v4](https://stellar.expert/explorer/testnet/contract/CCOZP4KE4ZLWMWYMEORLKLO7WBQAYT3TEERQD564IXKJO4ZFZ23TQ4GC) mints the certificate of origin in a **separate** transaction. The artist can then link a DNDA registry number on that certificate.

The Trustless Work API (v1, \`dev.api.trustlesswork.com\`) is called only from the Worker, with the API key as a secret. The Worker builds each transaction, the collector or artist signs it in their own wallet, and the Worker submits it. Operator steps (releases, dispute resolves, certificate mint) are derived from on-chain state, so running them twice is harmless.

\`\`\`mermaid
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
\`\`\`

Details worth knowing:

- **Fees.** 4.3% on every release (0.3% Trustless Work + 4% CENAME).
- **Certificate.** Payment and certificate are two transactions, not atomic. If the mint is interrupted, the money is already with the artist, and the Worker finishes the mint the next time the commission is opened.
- **Deadline and extensions.** Trustless Work escrows have no deadline. CENAME keeps the deadline and official extensions off-chain in the Worker, signed by both parties (SEP-53 message or session).
- **Refund after the deadline.** There is no refund call. The collector disputes each unpaid milestone (one transaction each) and the resolver sends it back, minus the 4.3% fees. The written rules are at [cename.com.ar/disputas](https://cename.com.ar/disputas).
- **Roles.** Trustless Work v1 has a single approver, the collector. CENAME's operator is the release signer and the platform address, and a CENAME-held key is the dispute resolver.

**The first 25% is never refunded:** once the artist accepts the budget it is released, and a refund only returns what was not released yet. Once the finals are delivered, the artist is protected.

The certificate is an NFT-style record held by the CENAME v4 contract (\`owner_of\`, \`transfer\`, \`name\`, \`symbol\`) with the commission id, collector, artist, title, work URL, work SHA-256 hash, amount, token, royalty basis points, issue timestamp and official registry reference.

## Artist profiles: a better Linktree for visual artists

Any artist creates a profile at **\`/crear\`** in three light, letter-style steps: who you are (name, \`@handle\`, line, place, photo), your places and works (portfolio, networks, featured works uploaded to R2 or pasted as URLs) and your commissions (types with price, delivery days and royalties, plus an optional donation with a suggested amount). The profile lives at [cename.com.ar](https://cename.com.ar)\`/@handle\`, and commissions pay out to the wallet that created it.

**Login:** Freighter (or the demo test wallet) signs a server challenge (\`GET /api/auth/challenge\`, a SEP-53-style signature of \`"Stellar Signed Message:\n" + message\`, then \`POST /api/auth/wallet\`). The Worker verifies it and sets an HttpOnly session cookie. Only the profile's wallet (or its linked Google email, see below) can edit it.

**Storage:** profiles are stored in Workers KV (\`profile:<slug>\`, \`addr:<G…>\`), images in R2 (\`cename-media\`). The blog uses D1.

### Sign-in modal and embedded wallets

One small **Sign in** modal offers Google, username + password, and "Use wallet", which unfolds the wallet options. "Sign up" switches the same modal to sign-up.

- **Google** (embedded wallet signed by the Worker): Google Identity Services returns an ID token. The Worker verifies the JWT locally against Google's JWKS (RS256, \`aud\` = \`GOOGLE_CLIENT_ID\`, \`iss\`, \`exp\`, \`email_verified\`). No client secret is used or needed.
- **Username + password** (embedded wallet signed by the Worker): PBKDF2-SHA256 (100,000 iterations, 16-byte salt) in Workers KV, constant work for unknown users, and 8 failed tries per user/IP lock the account for 10 minutes.
- **Wallet** (the user signs): Freighter, or any wallet through **Stellar Wallets Kit** (xBull, Albedo, Lobstr, Hana, Rabet and others, loaded only when picked). SEP-53 signed challenge, then session cookie.

**Why a custodial testnet wallet and not Privy, Web3Auth or Passkey Kit:** Privy and Web3Auth both need a dashboard sign-up to get an app/client id (a human step, and their Stellar support sits outside their main EVM/Solana flows). Stellar's Passkey Kit (smart wallets) needs a transaction relayer and an indexer with their own keys, also sign-ups, and deploys a smart-contract wallet per user. A server-generated **testnet-only** keypair works today, is free and needs no human step. The secret is encrypted with AES-GCM using a key derived from the Worker secret \`WALLET_KEY\` and never leaves the Worker. On first sign-in the Worker-side wallet is created, the app funds it with Friendbot, opens the USDC trustline and loads 200 test dollars, so a new artist never sees the word "wallet". For mainnet this must be replaced by a non-custodial option (passkeys or Privy).

**Signatures control the profile:** every \`POST /api/profiles\` and \`PUT /api/profiles/:slug\` carries a wallet signature over \`CENAME profile\n<slug>\n<sha256(body)>\` (SEP-53 format). Wallet users sign it in Freighter or the kit (\`x-cename-sig\` header). For Google/password accounts the Worker signs it with the embedded wallet. The last proof is stored in \`proof:<slug>\`. Transactions of embedded accounts go through \`POST /api/wallet/sign\`, which only signs testnet transactions whose source (and every operation source) is that account's wallet.

**Katho:** \`kathonejo@gmail.com\` signs in with Google and can edit \`/@kathonejo\` because the profile lists that \`googleEmail\`. That session only grants CENAME profile editing. Her payout address is still the original testnet artist account. Moving payouts to her Google embedded wallet is a one-line profile change, left for later.

**Crypto out of sight:** the UI talks in dollars (\`US$ 5\` / \`$5\`). Wallet address, network, contract and Stellar Expert links live in **Settings** (\`/configuracion\`), which also explains that the dollars are USDC travelling over the Stellar network. Settings is also where the artist cashes out to pesos with Gaian.

**Alerts:** artists turn on email alerts and device alerts in Settings. After a commission is created the app calls \`POST /api/notify/commission\` (once per commission, the Worker reads the commission from the contract and finds the artist's profile).

- **Web push:** installable PWA (\`manifest.webmanifest\`, icons, \`sw.js\`). Pushes are sent with VAPID (ES256 JWT signed in the Worker, \`VAPID_JWK\` secret, \`VAPID_PUBLIC\` var) and carry no payload. The service worker asks \`/api/notify/latest\` what it was about and opens the ticket.
- **Email:** wired to Cloudflare Email Sending (\`env.EMAIL.send\`), off until set up. Human steps: onboard \`lulox.com.ar\` in Email Sending (adds SPF/DKIM/MX records on the \`cf-bounce\` subdomain and DMARC), add \`"send_email": [{ "name": "EMAIL" }]\` and \`EMAIL_FROM\` (e.g. \`avisos@lulox.com.ar\`) to \`wrangler.jsonc\`. On the Workers Free plan Email Sending only delivers to verified destination addresses. Mailing any artist needs Workers Paid (US$5/month, 3,000 emails included). Tests never email real people.

**Account menu:** the header only shows an avatar circle (lulox.com.ar style). It opens my profile / edit, my commissions, balance in dollars (USDC detail in Settings), add test money, settings, switch account and sign out. With the test accounts it also switches between collector and artist.

**Profiles in the artist's voice:** profiles speak in first person ("Commission a piece from me", "About me"). Every artist can rewrite those texts in artist mode (\`copy\` in the KV profile: commissions title, subtitle and intro, bio title, works title and note, donation title and text). Empty fields fall back to first-person defaults in the UI language. Only the owner's signed save can change them. Katho's texts are written from her own bio and pages.

**Collector profiles (optional):** at \`/crear\` you choose artist or collector. A collector page shows name, photo, bio, links and works they own, with no commission section. Collectors are left out of the artist directory. Commissioning never requires a profile.

**Prices come from the server:** the commission letter reads price, delivery and royalties from the published profile (KV, or Katho's config in \`src/artist.ts\`), never from local edits. For Google/password accounts the Worker refuses to sign a \`create\` whose total and royalty don't match one of the artist's published types (\`bad_price\`), and refuses any call to another contract. Freighter users sign on their own, so this check can't apply to them. A price registry inside the contract would close that gap (roadmap). Katho's prices: Boceto mágico US$5, Conejito digital US$12, Retrato en conejo US$20, Pintura en lienzo US$40 (4 × 25% = 1.25 / 3 / 5 / 10, exact in 7-decimal USDC units).

**Theme and language:** a header copied from lulox.com.ar (language flags ES/EN, theme swatches, avatar menu). The switch overrides \`prefers-color-scheme\` everywhere (class, CSS \`color-scheme\`, \`<meta name="color-scheme" content="light dark">\` so mobile browsers don't auto-darken, PWA theme color) and is remembered. Dark theme is carbon paper: the background goes dark, while the yellow, pink and sky-blue blocks keep their pastel tones with dark ink on them (AA contrast). No boxes behind text.

### Landing

\`/\` explains CENAME in plain words (hero, 3 steps, featured artists, a section on collecting commissions from abroad in pesos with the 4% fee, calls to commission or create an artist profile). Old links like \`/#/encargo/12\` redirect to \`/@kathonejo#/encargo/12\`.

**Kathonejo** (Katherine Sánchez Carrasco) lives at \`/@kathonejo\`:

- Boceto mágico (ink): 5 testnet USDC, 5 days, 5% royalties
- Conejito digital (digital illustration): 12 testnet USDC, 10 days, 10% royalties
- Retrato en conejo (watercolor): 20 testnet USDC, 14 days, 10% royalties
- Pintura en lienzo (acrylic, mixed media): 40 testnet USDC, 30 days, 15% royalties

All types are paid in 4 parts of 25%. **Hidden demo mode:** \`?demo=1\` gives every new commission a **2-minute deadline**, so the (partial) refund can be shown live. **Artist mode** (\`#/artista\`): the owner edits everything and saves to KV, and anyone else can try changes saved only in their browser.

**Studio journal:** on every commission the artist posts dated notes, sketches (images uploaded to R2, with their SHA-256) and free progress marks. They release no money and the collector sees them on the ticket. Milestone deliverables (sketches, JPG, finals) can also be uploaded to R2 from the delivery form, and their hash goes on-chain. Stored in Workers KV (\`journal:<contract>:<id>\`).

**Collector network:** with the same login, collectors follow artists (\`/api/follows\`) and get **My commissions** (\`/mis-encargos\`): every commission they made with its milestone status, the artists they follow with their latest works, and a directory to discover more.

**DNDA + tokenization:** when delivering the finals the artist can enter her DNDA (Argentina's National Copyright Office) file number. It pre-fills the on-chain \`set_registry\` once the certificate exists. \`/manual-dnda\` is a short guide based on the official argentina.gob.ar procedures, and \`/tokenizacion\` explains tokenization (CNV RG 1069/2025 and RG 1150/2026 sandbox, PSAV registry, trusts, verified real cases) with links to every source. It is not legal or financial advice. \`/terminos\` holds the terms and conditions (first 25% not refundable, later parts refundable until released, extensions, royalties, testnet only), and the commission letter links to them.

**Newsletter:** the footer has an email field and a button (\`src/NewsletterForm.tsx\`). It does a \`fetch\` to Malito's public endpoint (\`POST https://malito.lulox.com.ar/b/s/cename\`, list \`cename\`), which sends a confirmation email (double opt-in) in the page language. Malito adds a honeypot and a limit of 5 per hour per IP. No secret lives in this repo.

**Newsletter prompt:** 5 s after a visit a small modal (\`src/NewsletterModal.tsx\`) may appear, at most once every 24 h (\`localStorage\` key \`cename-nl\`), with one line, the same form, a "Don't show this again" check, and close with X, Esc or a tap outside. It stays away on \`/crear\`, the commission letter, the sign-in modal, or if a field is in use. Subscribing (modal or footer) hides it for good. If you are signed in with an email, the Worker asks Malito with \`NEWSLETTER_SITE_SECRET\` (\`GET /api/newsletter/status\`, the front never sends the email) and, if you are already on the list (pending, confirmed or unsubscribed), it does not show again.

Artwork and photo come from Kathonejo's public pages ([linktr.ee/kathonejo](https://linktr.ee/kathonejo) and [kathonejo-obras.vercel.app](https://kathonejo-obras.vercel.app)) and are served from \`public/katho/\`. They belong to the artist and are used with her participation in the team.

Visual language follows the pitch deck: Special Elite / Courier Prime / IBM Plex Mono, cream paper texture, pastel yellow, pink and sky blue blocks with ink borders. The commission is a letter, its follow-up is a typewriter ticket with a log, and the certificate carries the artist's stamp.

### Frontend: \`src/\` (Vite + React + \`@stellar/stellar-sdk\` + Freighter)

- Spanish and English UI (artist-entered text stays as written), light and dark themes, mobile first.
- Two ways to try it: **Freighter** (switch it to Testnet), or **demo accounts**. The app creates a collector and an artist keypair in the browser, funds them with Friendbot, adds the USDC trustline and requests 200 testnet USDC from the faucet. A toggle lets one person play both roles.
- The artist can pick the work file. Its SHA-256 is computed locally and stored on-chain as the work hash.
- Every step links to its transaction on Stellar Expert.

### Worker: \`worker/index.ts\` (Cloudflare Workers)

**Blog** (\`/blog\`, \`/blog/<slug>\`, editor at \`/blog/editor\`): posts live in the D1 table \`posts\` (\`worker/schema.sql\`, additive). Public endpoints (\`GET /api/blog/posts\`, \`/api/blog/posts/:slug\`) only read \`status = 'published'\`. The editor API (\`/api/blog/admin/*\`) answers only to a verified Google session of \`lucianoolivabianco@gmail.com\` or \`kathonejo@gmail.com\` (\`src/blog.ts\`), is rate limited per IP for everyone else, and keeps the working copy in \`posts.draft\` so editing a live article changes nothing until it is published. Cover and inline images are shrunk in the browser and stored in R2 under \`blog/\`. Article pages get their own title, description, canonical and OG tags from the Worker. UTM parameters in a link are ignored.

The Worker serves the static app and the API: auth (\`/api/auth/*\`, \`/api/me\`), profiles (\`GET /api/profiles/:slug\`, \`POST /api/profiles\`, \`PUT /api/profiles/:slug\`, \`GET /api/profiles/check/:slug\`, \`GET /api/profiles/by-address/:G\`), image upload to R2 (\`POST /api/upload\`, images up to 3 MB, served from \`/media/*\`), the Gaian peso cash-out (\`/api/gaian/*\`), the paymaster (\`POST /api/paymaster\`) and \`POST /api/faucet\`, a **testnet-only** USDC faucet that sends 200 testnet USDC to an account that already trusts USDC. The faucet key is a Cloudflare secret (\`FAUCET_SECRET\`), never in the repo. A \`staging\` environment (\`wrangler deploy --env staging\`, \`cename-staging.*.workers.dev\`) is used to test changes before they go live.

## Setup

Requirements: Rust with the \`wasm32v1-none\` target, [Stellar CLI](https://developers.stellar.org/docs/tools/cli) ≥ 23, Node 20+, pnpm.

\`\`\`bash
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
\`\`\`

End-to-end UI test (Playwright, real testnet transactions):

\`\`\`bash
BASE=http://localhost:8787 W=390 node scripts/e2e.mjs            # Katho: donation + 4 milestones + certificate
BASE=http://localhost:8787 W=1280 REFUND=1 node scripts/e2e.mjs  # partial refund, uses ?demo=1 (2-minute deadline)
BASE=http://localhost:8787 W=390 THEME=light LANG_=es node scripts/e2e-v4.mjs  # new artist: create profile, get commissioned, get paid
BASE=http://localhost:8787 SLUG=<handle> node scripts/shots-v4.mjs              # deck screenshots, light/dark, es/en
BASE=http://localhost:8787 W=390 node scripts/e2e-login.mjs                     # sign-in modal, password accounts, embedded wallet, alerts
BASE=http://localhost:8787 node scripts/landing-shots.mjs                       # landing at 390/1280 + internal links
BASE=http://localhost:8787 node scripts/theme-check.mjs                         # theme switch beats the system setting, survives reload
USDC_SAC=… BASE=http://localhost:8787 node scripts/price-check.mjs              # Worker refuses to sign commissions with a price the artist didn't publish
\`\`\`

## Out of scope for the MVP / coming soon

- **Coming soon:** email newsletters from the artist to her collectors and followers.
- **Roadmap:** non-custodial embedded wallets for mainnet (passkeys / Privy), custom profile colors, D1 instead of KV for profiles when a database slot is free.
- Card on-ramp, marketplace, international shipping, ratings/messaging, full tokenization. The certificate and royalty info are designed so those can be added later.

## Stellar Scaffold and Stellar Wallets Kit

CENAME was not started from [Scaffold Stellar](https://github.com/theahaco/scaffold-stellar). What we took: **Stellar Wallets Kit** (the wallet picker Scaffold uses), added as a lazily loaded option in the sign-in modal. Worth adding later from Scaffold: generated TypeScript contract clients (\`stellar contract bindings typescript\`) instead of the hand-written calls in \`src/stellar.ts\`, its \`environments.toml\` for local/testnet/mainnet contract ids, and its contract-watch dev loop.

## Credits

CENAME was made by [Lulox](https://lulox.com.ar) and [Kathonejo](https://kathonejo.com).

- Lulox: [lulox.com.ar](https://lulox.com.ar) · [GitHub](https://github.com/luloxi) · [X](https://x.com/LuloxDev) · [Instagram](https://instagram.com/lulo.bianco) · [Telegram](https://t.me/lulox) · [LinkedIn](https://linkedin.com/in/lulox)
- Kathonejo: [kathonejo.com](https://kathonejo.com) · [Instagram](https://www.instagram.com/kathonejo) · [X](https://x.com/kathonejo) · [Farcaster](https://farcaster.xyz/kathonejo) · [objkt](https://objkt.com/users/tz1RJrNjLgJfuJvWEvBgzBXdbeCnL5SKxMyj)

## License

MIT

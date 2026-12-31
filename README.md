# CENAME

CENAME is a platform for artists and illustrators in Latin America to sell art commissions to buyers abroad. The buyer pays in stages, and the finished piece comes with a certificate of origin.

- Live app: [https://cename.com.ar](https://cename.com.ar)
- Explore: [/explorar](https://cename.com.ar/explorar) (the old `/mercado` and `/marketplace` redirect there)
- Funds: [/fondos](https://cename.com.ar/fondos) ([/funds](https://cename.com.ar/funds) in English)
- Disputes process: [https://cename.com.ar/disputas](https://cename.com.ar/disputas)
- Network: Stellar testnet only. No real money is used.

The buyer locks the USDC in a Trustless Work multi-release escrow. It is released to the artist in four milestones of 25% (budget, sketches, JPG, finals). If the deadline passes before the finals, the buyer can request a refund of the unreleased milestones. When the finals are approved, the CENAME v4 contract mints a certificate of origin to the buyer.

Artists can try cashing out to Argentine pesos (ARS) through the **Gaian sandbox**. The Trustless Work flow charges a 4% CENAME fee, or 4.3% including the 0.3% Trustless Work fee. A paymaster pays network fees with Stellar fee-bump transactions, so users do not need XLM.

## How to run

Requirements: **Node.js 22.12 or later** and pnpm. Wrangler and the Stellar SDK declare this Node.js requirement. The repository pins pnpm 12.23.0, which you can install with `npm install -g pnpm@12.23.0`. You need internet access for Stellar testnet, but no Cloudflare account.

1. Clone the repository and install dependencies:

```bash
git clone https://github.com/luloxi/cename.git
cd cename
pnpm install --frozen-lockfile
```

2. Initialize the local D1 database. There are no migration files. The schema is in [`worker/schema.sql`](worker/schema.sql):

```bash
pnpm exec wrangler d1 execute cename --local --file worker/schema.sql
```

3. Create and fund a testnet faucet account:

```bash
node scripts/setup-local-faucet.mjs
```

This script creates the git-ignored `.dev.vars` from [`.dev.vars.example`](.dev.vars.example), generates a testnet Stellar account and a random `WALLET_KEY`, and funds the account with XLM from [Stellar Friendbot](https://friendbot.stellar.org). It then adds a USDC trustline for issuer `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5` and swaps up to 800 test XLM for 200 test USDC. Each user load from the app sends 200 USDC. The script does not print secret keys or overwrite an existing `.dev.vars`. If funding fails, retry with `node scripts/setup-local-faucet.mjs --retry`.

4. Build and start the app, then open [http://localhost:8787](http://localhost:8787):

```bash
pnpm build && pnpm exec wrangler dev
```

Wrangler emulates D1 and R2 locally, while blockchain transactions go to Stellar testnet. The local database starts empty, without the artists and commissions of the live app. Create a local account with a username and password to try embedded wallets.

`pnpm dev` starts only the Vite frontend.

To get another 200 test USDC later:

```bash
SECRET=$(node --env-file=.dev.vars -p 'process.env.FAUCET_SECRET') node scripts/get-usdc.mjs 200
```

### Environment variables

Wrangler reads local values from `.dev.vars`. For a Cloudflare deployment, store secrets with `pnpm exec wrangler secret put NAME`. Public defaults are in `wrangler.jsonc`. Leave the commented entries in the example file commented out to keep those defaults.

| Variable | Purpose and behavior when missing |
| --- | --- |
| `FAUCET_SECRET` | Required for funded use. Sends test USDC and pays sponsored network fees, and acts as the operator for Trustless Work. Without it, the app can still be browsed, but the faucet and sponsored fees fail and Trustless Work operations cannot complete. |
| `WALLET_KEY` | Encrypts embedded testnet wallets. Without it, Google and password sign-in fail, but users can still connect their own wallet. Changing it makes existing embedded wallets unreadable. Set it before creating password accounts. |
| `TRUSTLESS_WORK_API_KEY` | Trustless Work test API key. Without it, new commissions use CENAME's own escrow, and existing Trustless Work commissions cannot be used through the Worker. |
| `TW_RESOLVER_SECRET` | Testnet key of the CENAME resolver for Trustless Work refunds and disputes. Without it, new commissions use CENAME's own escrow, and the Worker cannot resolve Trustless Work disputes. |
| `ESCROW_PROVIDER` | Set to `trustless` in `wrangler.jsonc`. Any other value selects CENAME's own escrow for new commissions. |
| `CERT_CONTRACT_ID` | CENAME v4 certificate contract, set in `wrangler.jsonc`. If removed entirely, Trustless Work is disabled. |
| `GAIAN_KEY`, `GAIAN_SECRET` | Gaian sandbox credentials. If either is missing, cash-out is disabled. |
| `GAIAN_BASE_URL` | Optional Gaian API override. Defaults to [https://sandbox.gaian.network](https://sandbox.gaian.network). |
| `NEWSLETTER_SITE_SECRET` | Checks whether a signed-in user is subscribed to the newsletter. Without it, that check reports the user as not subscribed. The subscription form still posts to the external newsletter service. |
| `VAPID_PUBLIC`, `VAPID_JWK` | Web push key pair. If either is missing, no web push notifications are sent. The public key is set in `wrangler.jsonc`, so replace both if you generate your own pair. |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID, set in `wrangler.jsonc`. If removed entirely, Google sign-in is disabled. |
| `PINATA_JWT` | Optional Pinata JWT with upload permission. When set, the Worker pins each delivered original and the certificate metadata JSON to IPFS and writes `ipfs://<CID>` of the metadata in the certificate. Without it, originals stay in R2 only and the certificate keeps the delivery URL. |
| `STORAGE_ENV` | Prefix for original files in the shared R2 bucket, set in `wrangler.jsonc` (`prod`, `staging`, `staging-tw`). Keeps production and staging files apart. |
| `PUBLIC_BASE_URL` | Public URL used for links and metadata. Defaults to [https://cename.com.ar](https://cename.com.ar). |
| `PASSKEYS` | Set to `on` in `wrangler.jsonc` to enable OpenZeppelin passkey smart accounts (experimental; commissions from passkey accounts use CENAME's own escrow). |
| `MALITO_MAIL` | Cloudflare service binding to the `mailtox` Worker (`CenameMail` entrypoint) for transactional commission emails via Resend (`no-responder@cename.com.ar`, Reply-To `info@cename.com.ar`). Without it (or `EMAIL` + `EMAIL_FROM`), no email notifications are sent. |

**Trustless Work fallback:** new commissions use Trustless Work only when `ESCROW_PROVIDER=trustless` and all three of `TRUSTLESS_WORK_API_KEY`, `TW_RESOLVER_SECRET` and `CERT_CONTRACT_ID` are set. Otherwise, including in the local setup above, new commissions use CENAME's own escrow contract. See [`worker/trustless.ts`](worker/trustless.ts) and [`src/escrow/index.ts`](src/escrow/index.ts).

To use Trustless Work locally, add your own `TRUSTLESS_WORK_API_KEY` and a testnet `TW_RESOLVER_SECRET` to `.dev.vars` and restart Wrangler. Only the admin of the deployed CENAME v4 contract can mint certificates through it. A new `FAUCET_SECRET` is not that admin. To mint certificates in the Trustless Work flow with your own keys, deploy a separate CENAME contract, call `set_admin` with your faucet's public address, and set `CERT_CONTRACT_ID` to the new contract. CENAME's own escrow mints its certificate directly when the buyer approves the finals.

`DB` (D1), `MEDIA` (R2) and `ASSETS` (frontend) are Cloudflare bindings defined in `wrangler.jsonc`. Optional variables used only by the scripts in `scripts/` are also listed in [`.dev.vars.example`](.dev.vars.example). Pass those on the script's command line.

### Tests

```bash
pnpm test
pnpm typecheck
pnpm test:contract
```

The contract tests require Rust and Cargo 1.91 or later. The browser scripts in `scripts/` are optional and may require `pnpm exec playwright install chromium`. Some of those scripts default to the live app, so check their `BASE` value before running them.

## What's built during Full Orbit (Dec 14 – Jan 1)

### Before December 14, 2026

CENAME started on November 28, 2026. Before Full Orbit, up to [`580e37c`](https://github.com/luloxi/cename/commit/580e37c), it already had artist profiles, Google, password and wallet sign-in, embedded testnet wallets, CENAME's own escrow, four-milestone Trustless Work escrow, refunds, certificates of origin, the artist directory, a blog and newsletter subscriptions. This includes 82 commits.

### From December 14, 2026

The following 20 commits were made between December 14 and December 28, 2026. [Compare all changes with the previous version](https://github.com/luloxi/cename/compare/580e37c...main).

- **Funds (`/fondos`, `/funds`).** Available balance, totals for available, in-progress, collected and spent funds, a filterable history of sales and purchases, and a button to load test USDC.
- **Explore (`/explorar`).** Commission offers from all artists, featured offers, rows by category, search and filters. `/mercado` and `/marketplace` redirect to `/explorar`, and their old artists tab redirects to `/artistas`. Each artist's royalty is shown in the list.
- **Gaian sandbox cash-out.** Artists request an ARS quote from an Argentine QR code or a test QR, sign a testnet USDC payment and follow the order.
- **Fees and disputes.** A paymaster sponsors network fees with fee-bump transactions. The Trustless Work fee was set to 4% plus 0.3%, and a public disputes page was added.
- **Originals and IPFS.** Each delivery keeps the original file (image, PDF or ZIP) in R2 next to the 1400 px WebP preview. The Worker checks the sha256 of the original, so the certificate stores a real `sha256:` hash instead of `url:` plus a link. With `PINATA_JWT`, the original and a metadata JSON of the certificate (commission, escrow, parties, sha256, `ipfs://` of the original, stage transactions and environment) are pinned to IPFS through Pinata, and the certificate minted on-chain stores `ipfs://<CID>` of the metadata. R2 stays as the cache that serves the preview. Originals are stored under a prefix per environment, because production and staging share the R2 bucket.
- **Interface and reliability.** Updates to the landing page, English and Spanish copy, newsletter card, escrow error handling and static asset builds. The Soroban contract had only comments removed during this period.
- **December 30 additions.** Gallery/Explore redesign and `/legal` consolidation, transactional commission emails via the `MALITO_MAIL` service binding (`mailtox`/Resend), experimental OpenZeppelin passkey smart accounts (`PASSKEYS=on`, using CENAME's own escrow), ARS/USDC pricing and server-side quoting, and a public read-only MCP endpoint at `/mcp` and `/llms.txt`.

Commits from `git log --since=2026-12-14`, with dates in Argentina time (UTC-3):

- 2026-12-28, [`4f9aff0`](https://github.com/luloxi/cename/commit/4f9aff0): Newsletter subscription card with maximum email frequency in Spanish and English
- 2026-12-24, [`6f32886`](https://github.com/luloxi/cename/commit/6f32886): Marketplace at `/mercado` with commission offers, category filters, artists and royalties
- 2026-12-24, [`2c9cd62`](https://github.com/luloxi/cename/commit/2c9cd62): Align technical details on the Funds page
- 2026-12-24, [`ccd56d8`](https://github.com/luloxi/cename/commit/ccd56d8): Funds page at `/fondos` with balances, history and test funds
- 2026-12-24, [`6693fdf`](https://github.com/luloxi/cename/commit/6693fdf): Email, Instagram and X links in the footer
- 2026-12-24, [`59d82a6`](https://github.com/luloxi/cename/commit/59d82a6): Landing page presentation video and subtitle notice
- 2026-12-24, [`15224e6`](https://github.com/luloxi/cename/commit/15224e6): Raise sponsored transaction fees to meet Soroban requirements
- 2026-12-24, [`afdabd1`](https://github.com/luloxi/cename/commit/afdabd1): Build escrow transactions directly when Trustless Work cannot find the escrow
- 2026-12-24, [`e215d51`](https://github.com/luloxi/cename/commit/e215d51): Read new escrows directly from their contracts before Trustless Work indexes them
- 2026-12-24, [`c4cd97f`](https://github.com/luloxi/cename/commit/c4cd97f): Handle the current Trustless Work deployment response and show errors next to the button
- 2026-12-22, [`3b79d17`](https://github.com/luloxi/cename/commit/3b79d17): Simplify the interface for artists (#2)
- 2026-12-22, [`0dab7b9`](https://github.com/luloxi/cename/commit/0dab7b9): Improve landing video subtitles and widen the desktop layout (#1)
- 2026-12-21, [`db9ecbc`](https://github.com/luloxi/cename/commit/db9ecbc): Change asset hashes to restore correct content types in Cloudflare
- 2026-12-21, [`b76bf4d`](https://github.com/luloxi/cename/commit/b76bf4d): Use the name Varial for the Stellar wallet in user-facing text
- 2026-12-20, [`5f3daaa`](https://github.com/luloxi/cename/commit/5f3daaa): Shorten the README and remove code comments
- 2026-12-20, [`7c7eb1c`](https://github.com/luloxi/cename/commit/7c7eb1c): Use [cename.com.ar](https://cename.com.ar) as the main domain
- 2026-12-20, [`e4bd393`](https://github.com/luloxi/cename/commit/e4bd393): Restore the original landing page hero
- 2026-12-20, [`385065e`](https://github.com/luloxi/cename/commit/385065e): Rename bundle chunks to republish static assets
- 2026-12-20, [`d3bbc39`](https://github.com/luloxi/cename/commit/d3bbc39): Set the CENAME fee to 4%, add sponsored network fees and the disputes page
- 2026-12-20, [`8689f76`](https://github.com/luloxi/cename/commit/8689f76): Add Argentine peso cash-out through the Gaian sandbox

## Contracts & transactions

All on **Stellar testnet**.

- Trustless Work multi-release escrow holds the USDC of each commission ([docs](https://docs.trustlesswork.com)). Each commission gets its own escrow contract.
- CENAME v4, certificates of origin: [`CCOZP4KE4ZLWMWYMEORLKLO7WBQAYT3TEERQD564IXKJO4ZFZ23TQ4GC`](https://stellar.expert/explorer/testnet/contract/CCOZP4KE4ZLWMWYMEORLKLO7WBQAYT3TEERQD564IXKJO4ZFZ23TQ4GC)
- CENAME's own escrow, used as a fallback: [`CBPHVBAW4A5AA2XFEBQNJSDUX4CRBY4T5DM3V6LB2CXJVV34JSMUEGPP`](https://stellar.expert/explorer/testnet/contract/CBPHVBAW4A5AA2XFEBQNJSDUX4CRBY4T5DM3V6LB2CXJVV34JSMUEGPP)
- Testnet USDC (Circle): [`CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`](https://stellar.expert/explorer/testnet/contract/CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA)

Transactions during Full Orbit (December 20, 2026):

- Gaian **sandbox** payment in pesos (ARS), completed end to end in the sandbox: [398c5dfe…449d0e](https://stellar.expert/explorer/testnet/tx/398c5dfe2bc6a18ed34dea101cb5fb884adc89048b7ffbfaed280e41c0449d0e)
- Paymaster fee-bump, paid by the sponsor account: [91f07db6…b9be1](https://stellar.expert/explorer/testnet/tx/91f07db6b3a273bbe4b769e35c32663e521448066d00453632312ac94cfb9be1)

Earlier transactions, before Full Orbit (November 28, 2026):

- Full commission, from deploy to certificate mint: [deploy 4fde308e…1249](https://stellar.expert/explorer/testnet/tx/4fde308e845b43f58ad7780bf57f38c8a08f6b0b9824d6f91e90acf09ed31249), [certificate mint 1b7062bf…e1dd1](https://stellar.expert/explorer/testnet/tx/1b7062bf287d4e9ef7f497a9041db0843082d735763468f2b729f198e0ae1dd1)

## What's mocked / testnet

- **Stellar testnet only.** Payments use test USDC. There is no real money and no mainnet deployment.
- **Gaian is a sandbox.** The USDC payment is recorded on Stellar testnet. Identity verification uses synthetic test data, and no real Argentine pesos are paid.
- **No card on-ramp.** Buyers cannot buy USDC with a card. They load test USDC from the faucet in `/fondos` or use USDC already in their testnet wallet.
- **Refunds return the unreleased amount minus 4.3%, charged once.** After the deadline, if the finals have not been delivered, the buyer can dispute unreleased milestones. The CENAME Worker reads the deadline, and the CENAME resolver passes the gross amount of each unreleased milestone, and the Trustless Work contract deducts the 4.3% (4% CENAME fee plus 0.3% Trustless Work fee) once, so refunds return the unreleased amount minus 4.3%, charged only once. Milestones already released, including the first 25% paid when the artist accepts, are not refunded. See [`refundAmount`](src/escrow/mapping.ts). In CENAME's own fallback escrow, after the deadline the buyer can call `refund` directly and receives the full unreleased amount, without this deduction.
- **Refunds and disputes depend on CENAME's resolver.** In Trustless Work, CENAME controls the resolver key. The CENAME team resolves disputes under the [dispute rules](https://cename.com.ar/disputas). The operator, also controlled by CENAME, releases approved Trustless Work milestones and mints the certificate in a separate transaction.
- **Embedded wallets are custodial.** For Google and password accounts, the Worker creates and stores testnet wallet keys in D1, encrypted with `WALLET_KEY`, and signs transactions for the user. Users can connect their own wallet instead.
- **Royalties are informational.** The contract stores the suggested royalty as `royalty_bps`, and `royalty_info` only calculates an amount. Transferring a certificate does not collect a royalty. Secondary resale has not been built, and the marketplace only lists primary commissions.

## For AI agents

An English overview is available at [https://cename.com.ar/llms.txt](https://cename.com.ar/llms.txt).

CENAME has a public, read-only MCP server at [https://cename.com.ar/mcp](https://cename.com.ar/mcp). It uses Streamable HTTP and needs no authentication.

```json
{
  "mcpServers": {
    "cename": {
      "url": "https://cename.com.ar/mcp"
    }
  }
}
```

- `search_commissions`: search commission offers by text, category and price in USD.
- `get_artist`: get an artist's public profile and commission offers by handle.
- `verify_certificate`: get a certificate, its IPFS files and transactions, and compare it with Stellar testnet.
- `how_it_works`: get the commission steps, fees and dispute process.

To commission a piece, open the commission link returned by the tool and sign on CENAME. The MCP never signs transactions or moves funds.

## Roadmap

**Roadmap: non-custodial accounts.** Today, Google sign-in creates an embedded wallet managed by CENAME. Next, we are moving to passkey-based OpenZeppelin Smart Accounts on Soroban, so every user holds their own keys, while Varial and other Stellar wallets keep working. Existing accounts will be migrated: each user signs in once, creates a passkey, and their funds and certificates move to their own smart account.

## Credits

Made by [Lulox](https://lulox.com.ar) and [Kathonejo](https://kathonejo.com). MIT License.

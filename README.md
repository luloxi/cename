# CENAME

Commission a piece from an artist. You pay in stages, whatever hasn't been released yet is refundable, and the piece is born with its certificate of origin.

- Live app: [https://cename.com.ar](https://cename.com.ar)
- Disputes process: [https://cename.com.ar/disputas](https://cename.com.ar/disputas)
- Network: Stellar testnet only. No real money is used.

The collector locks the USDC in a Trustless Work multi-release escrow. It is released to the artist in four milestones of 25% (budget, sketches, JPG, finals). If the deadline passes before the finals, the collector gets back whatever was not released yet. When the finals are approved, the CENAME v4 contract mints a certificate of origin to the collector.

Artists can cash out to Argentine pesos (ARS) through Gaian. The CENAME fee is 4% (4.3% with the 0.3% Trustless Work fee). A paymaster pays network fees with Stellar fee-bump transactions, so users never need XLM.

## Contracts (Stellar testnet)

- Trustless Work multi-release escrow holds the USDC of each commission ([docs](https://docs.trustlesswork.com)).
- CENAME v4, certificates of origin: [`CCOZP4KE4ZLWMWYMEORLKLO7WBQAYT3TEERQD564IXKJO4ZFZ23TQ4GC`](https://stellar.expert/explorer/testnet/contract/CCOZP4KE4ZLWMWYMEORLKLO7WBQAYT3TEERQD564IXKJO4ZFZ23TQ4GC)
- Testnet USDC (Circle): [`CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`](https://stellar.expert/explorer/testnet/contract/CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA)

## Proof on Stellar Expert (testnet)

- Gaian payment in pesos (ARS), completed end to end: [398c5dfe…449d0e](https://stellar.expert/explorer/testnet/tx/398c5dfe2bc6a18ed34dea101cb5fb884adc89048b7ffbfaed280e41c0449d0e)
- Paymaster fee-bump, paid by the sponsor account: [91f07db6…b9be1](https://stellar.expert/explorer/testnet/tx/91f07db6b3a273bbe4b769e35c32663e521448066d00453632312ac94cfb9be1)
- Full commission, from deploy to certificate mint: [deploy 4fde308e…1249](https://stellar.expert/explorer/testnet/tx/4fde308e845b43f58ad7780bf57f38c8a08f6b0b9824d6f91e90acf09ed31249), [certificate mint 1b7062bf…e1dd1](https://stellar.expert/explorer/testnet/tx/1b7062bf287d4e9ef7f497a9041db0843082d735763468f2b729f198e0ae1dd1)

## Local development

```bash
pnpm install
echo "FAUCET_SECRET=$(stellar keys show me)" > .dev.vars   # testnet key, git-ignored
pnpm build && pnpm exec wrangler dev
pnpm test
cargo test
```

## Credits

Made by [Lulox](https://lulox.com.ar) and [Kathonejo](https://kathonejo.com). MIT License.

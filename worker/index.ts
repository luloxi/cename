// Cloudflare Worker: serves the app and a small TESTNET-ONLY USDC faucet for demo accounts.
import { Asset, Horizon, Keypair, Networks, Operation, StrKey, TransactionBuilder } from "@stellar/stellar-sdk";

interface Env { ASSETS: Fetcher; FAUCET_SECRET: string; }
const USDC = new Asset("USDC", "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5");
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json" } });

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === "/api/faucet" && req.method === "POST") {
      const { address } = (await req.json().catch(() => ({}))) as { address?: string };
      if (!address || !StrKey.isValidEd25519PublicKey(address)) return json({ error: "Dirección inválida." }, 400);
      const server = new Horizon.Server("https://horizon-testnet.stellar.org");
      let dest;
      try { dest = await server.loadAccount(address); } catch { return json({ error: "La cuenta todavía no existe en la red de prueba." }, 400); }
      const line = dest.balances.find((b: any) => b.asset_code === "USDC" && b.asset_issuer === USDC.issuer) as any;
      if (!line) return json({ error: "Tu cuenta todavía no acepta USDC." }, 400);
      if (Number(line.balance) >= 50) return json({ error: "Ya tenés USDC de prueba de sobra." }, 400);
      const kp = Keypair.fromSecret(env.FAUCET_SECRET);
      for (let i = 0; i < 4; i++) {
        try {
        const src = await server.loadAccount(kp.publicKey());
        const tx = new TransactionBuilder(src, { fee: "1000", networkPassphrase: Networks.TESTNET })
          .addOperation(Operation.payment({ destination: address, asset: USDC, amount: "20" })).setTimeout(60).build();
        tx.sign(kp);
        const r = await server.submitTransaction(tx); return json({ hash: r.hash });
        } catch { await new Promise((r) => setTimeout(r, 800 + Math.random() * 1500)); }
      }
      return json({ error: "El grifo de prueba no pudo enviar. Probá en un rato." }, 502);
    }
    return env.ASSETS.fetch(req);
  },
};

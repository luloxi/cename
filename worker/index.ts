// Cloudflare Worker: serves the app, a TESTNET-ONLY USDC faucet, and the artist profile settings (KV).
import { KATHO } from "../src/artist";
import { Asset, Horizon, Keypair, Networks, Operation, StrKey, TransactionBuilder, hash } from "@stellar/stellar-sdk";

interface Env { ASSETS: Fetcher; FAUCET_SECRET: string; KV: KVNamespace; }
const USDC = new Asset("USDC", "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5");
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json" } });

type Settings = { types: any[]; bio: string; address: string; donation: { enabled: boolean; suggestedUsdc: number } };

function validSettings(s: any): s is Settings {
  if (!s || typeof s.bio !== "string" || s.bio.length > 800 || !StrKey.isValidEd25519PublicKey(s.address) || !Array.isArray(s.types)) return false;
  if (s.types.length < 1 || s.types.length > 6) return false;
  if (!s.donation || typeof s.donation.enabled !== "boolean" || !(s.donation.suggestedUsdc > 0 && s.donation.suggestedUsdc <= 50)) return false;
  return s.types.every((t: any) => typeof t.id === "string" && typeof t.name === "string" && t.name.length <= 60 && typeof t.medium === "string" && typeof t.blurb === "string" && t.blurb.length <= 200
    && t.priceUsdc > 0 && t.priceUsdc <= 50 && t.advancePct >= 0 && t.advancePct <= 100 && Number.isInteger(t.deliveryDays) && t.deliveryDays >= 1 && t.deliveryDays <= 365 && t.royaltyPct >= 0 && t.royaltyPct <= 50);
}

// SEP-53 style signed message: ed25519 over sha256("Stellar Signed Message:\n" + message)
function verifySep53(address: string, message: string, sigB64: string) {
  const payload = hash(Buffer.concat([Buffer.from("Stellar Signed Message:\n"), Buffer.from(message)]));
  return Keypair.fromPublicKey(address).verify(payload, Buffer.from(sigB64, "base64"));
}

async function faucet(req: Request, env: Env) {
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

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === "/api/faucet" && req.method === "POST") return faucet(req, env);
    const m = url.pathname.match(/^\/api\/artist\/([a-z0-9-]+)$/);
    if (m) {
      const key = `artist:${m[1]}`;
      if (req.method === "GET") {
        const v = await env.KV.get(key);
        return new Response(v || "null", { headers: { "content-type": "application/json", "cache-control": "no-store" } });
      }
      if (req.method === "PUT") {
        const body = (await req.json().catch(() => null)) as { settings?: Settings; ts?: number; message?: string; signature?: string; signer?: string } | null;
        if (!body?.settings || !validSettings(body.settings) || !body.message || !body.signature || !body.signer || !body.ts) return json({ error: "Datos incompletos." }, 400);
        if (Math.abs(Date.now() - body.ts) > 10 * 60 * 1000) return json({ error: "La firma venció. Probá de nuevo." }, 400);
        const stored = await env.KV.get(key);
        const owner = stored ? (JSON.parse(stored) as Settings).address : m[1] === KATHO.slug ? KATHO.address : null;
        if (!owner || body.signer !== owner) return json({ error: "Solo la artista puede publicar cambios en su perfil." }, 403);
        const expected = `CENAME perfil ${m[1]} ${body.ts}\n${JSON.stringify(body.settings)}`;
        if (body.message !== expected) return json({ error: "El mensaje firmado no coincide." }, 400);
        let ok = false;
        try { ok = verifySep53(owner, body.message, body.signature); } catch {}
        if (!ok) return json({ error: "La firma no es válida." }, 403);
        await env.KV.put(key, JSON.stringify(body.settings));
        return json({ ok: true });
      }
    }
    return env.ASSETS.fetch(req);
  },
};

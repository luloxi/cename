// Publish artist settings to the Worker, signed SEP-53 style by the profile owner (testnet key).
// Usage: SECRET=S... BASE=http://localhost:8788 node scripts/sign-profile.mjs settings.json
import { Keypair } from "@stellar/stellar-sdk";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
const kp = Keypair.fromSecret(process.env.SECRET);
const settings = JSON.parse(readFileSync(process.argv[2], "utf8"));
const ts = Date.now();
const message = `CENAME perfil katho ${ts}\n${JSON.stringify(settings)}`;
const digest = createHash("sha256").update(Buffer.concat([Buffer.from("Stellar Signed Message:\n"), Buffer.from(message)])).digest();
const signature = Buffer.from(kp.sign(digest)).toString("base64");
const r = await fetch(`${process.env.BASE}/api/artist/katho`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ settings, ts, message, signature, signer: kp.publicKey() }) });
console.log(r.status, await r.text());

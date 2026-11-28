// Unit test: the price ceiling exists on testnet only. Mainnet: no ceiling on commission prices or donations.
// Usage: node scripts/test-price-limit.mjs   (bundles src/ with Vite, no extra dependencies)
import { build } from "vite";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cename-test-"));
const entry = path.join(dir, "entry.ts"), src = path.resolve("src");
fs.writeFileSync(entry, `export * from "${src}/artist"; export * from "${src}/config"; export * from "${src}/profileProblem";`);
const out = await build({ configFile: false, logLevel: "silent", build: { write: false, ssr: entry, rollupOptions: { output: { format: "esm" } } } });
const code = (Array.isArray(out) ? out[0] : out).output[0].code;
const m = await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));
const { KATHO, checkProfile, describeProblem, priceCeiling, MAX_PRICE_USDC, NETWORK, FAUCET_LOAD_USDC } = m;

const withPrice = (n) => ({ ...KATHO, types: [{ ...KATHO.types[0], priceUsdc: n }] });
const withDonation = (n) => ({ ...KATHO, donation: { enabled: true, suggestedUsdc: n } });
const TESTNET = { priceMax: priceCeiling("testnet", FAUCET_LOAD_USDC), donationMax: priceCeiling("testnet", 50) };
const MAINNET = { priceMax: priceCeiling("mainnet", FAUCET_LOAD_USDC), donationMax: priceCeiling("mainnet", 50) };

// config: the ceiling follows the network
assert.equal(NETWORK, "testnet", "builds default to testnet");
assert.equal(MAX_PRICE_USDC, FAUCET_LOAD_USDC, "testnet ceiling = one faucet load");
assert.equal(priceCeiling("testnet", 200), 200);
assert.equal(priceCeiling("mainnet", 200), null);

// testnet: ceiling applies, and the message names it
assert.equal(checkProfile(withPrice(TESTNET.priceMax), TESTNET), null);
const over = checkProfile(withPrice(TESTNET.priceMax + 1), TESTNET);
assert.deepEqual(over, { path: "types.0.priceUsdc", rule: "range", limit: TESTNET.priceMax });
assert.match(describeProblem(over, KATHO, "es"), new RegExp(`hasta US\\$ ${TESTNET.priceMax}`));
assert.match(describeProblem(over, KATHO, "en"), new RegExp(`up to \\$${TESTNET.priceMax}`));
assert.deepEqual(checkProfile(withDonation(51), TESTNET), { path: "donation.suggestedUsdc", rule: "range", limit: 50 });
assert.equal(checkProfile(withPrice(TESTNET.priceMax + 1)) !== null, NETWORK === "testnet", "default caps follow NETWORK");

// mainnet: no ceiling at all, but a price still has to be a positive number
for (const n of [201, 10_000, 1_000_000_000]) assert.equal(checkProfile(withPrice(n), MAINNET), null, `mainnet accepts ${n}`);
assert.equal(checkProfile(withDonation(1_000_000), MAINNET), null);
for (const n of [0, -5, NaN]) {
  const bad = checkProfile(withPrice(n), MAINNET);
  assert.deepEqual(bad, { path: "types.0.priceUsdc", rule: "range" }, `mainnet still rejects ${n}`);
  assert.doesNotMatch(describeProblem(bad, KATHO, "es"), /hasta|US\$ \d/, "no ceiling quoted on mainnet");
  assert.match(describeProblem(bad, KATHO, "en"), /above 0/);
}
console.log("price-limit: ok");

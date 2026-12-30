import { readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { parseEnv } from "node:util";
import { Horizon, Keypair, Asset, TransactionBuilder, Operation, Networks } from "@stellar/stellar-sdk";

const file = ".dev.vars";
const server = new Horizon.Server("https://horizon-testnet.stellar.org");
const usdc = new Asset("USDC", "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5");

try {
  let secret;
  if (process.argv.includes("--retry")) {
    secret = parseEnv(readFileSync(file, "utf8")).FAUCET_SECRET;
    if (!secret) throw new Error("No FAUCET_SECRET in .dev.vars");
  } else {
    secret = Keypair.random().secret();
    const values = { FAUCET_SECRET: secret, WALLET_KEY: randomBytes(32).toString("base64") };
    const template = readFileSync(".dev.vars.example", "utf8");
    const content = template.replace(/^(FAUCET_SECRET|WALLET_KEY)=$/gm, (_, name) => name + "=" + values[name]);
    writeFileSync(file, content, { flag: "wx", mode: 0o600 });
  }

  const kp = Keypair.fromSecret(secret);
  const address = kp.publicKey();
  console.log("Testnet faucet account:", address);

  let account;
  try {
    account = await server.loadAccount(address);
  } catch (e) {
    if (e?.response?.status !== 404) throw e;
    const response = await fetch("https://friendbot.stellar.org/?addr=" + address);
    if (!response.ok) throw new Error("Friendbot returned HTTP " + response.status);
    account = await server.loadAccount(address);
  }

  const line = account.balances.find((b) => b.asset_code === "USDC" && b.asset_issuer === usdc.issuer);
  if (!line || Number(line.balance) === 0) {
    const tx = new TransactionBuilder(account, { fee: "1000", networkPassphrase: Networks.TESTNET });
    if (!line) tx.addOperation(Operation.changeTrust({ asset: usdc }));
    tx.addOperation(Operation.pathPaymentStrictReceive({
      sendAsset: Asset.native(),
      sendMax: "800",
      destination: address,
      destAsset: usdc,
      destAmount: "200",
      path: [],
    }));
    const signed = tx.setTimeout(60).build();
    signed.sign(kp);
    await server.submitTransaction(signed);
  }
  console.log("Faucet funded. Keys saved in .dev.vars.");
} catch (e) {
  const codes = e?.response?.data?.extras?.result_codes;
  if (e?.code === "EEXIST") {
    console.error(".dev.vars already exists and was not changed. To retry funding it, run: node scripts/setup-local-faucet.mjs --retry");
  } else {
    console.error(codes ? JSON.stringify(codes) : e instanceof Error ? e.message : String(e));
    console.error("If .dev.vars was created, retry with: node scripts/setup-local-faucet.mjs --retry");
  }
  process.exitCode = 1;
}

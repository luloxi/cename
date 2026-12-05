import assert from "node:assert/strict";
import test from "node:test";
import { NEWSLETTER_URL, NEWSLETTER_WINDOW_MS, askOwnListed, emailLooksValid, messageFor, pathBlocksPrompt, readMemory, shouldOffer } from "./newsletter.ts";

const copy = {
  ok: "ok",
  invalid: "invalid",
  limit: "limit",
  error: "error",
};

test("newsletter posts to the public cename list on Malito", () => {
  assert.equal(NEWSLETTER_URL, "https://malito.lulox.com.ar/b/s/cename");
});

test("emailLooksValid accepts a normal address and rejects empty or broken ones", () => {
  assert.equal(emailLooksValid("alguien@example.com"), true);
  assert.equal(emailLooksValid("  Alguien@Example.com  "), true);
  assert.equal(emailLooksValid(""), false);
  assert.equal(emailLooksValid("no-es-un-mail"), false);
  assert.equal(emailLooksValid("a@b"), false);
});

test("messageFor maps Malito codes without leaking other errors", () => {
  assert.deepEqual(messageFor({ ok: true }, copy), { ok: true, text: "ok" });
  assert.deepEqual(messageFor({ ok: false, error: "invalid" }, copy), { ok: false, text: "invalid" });
  assert.deepEqual(messageFor({ ok: false, error: "rate_limited" }, copy), { ok: false, text: "limit" });
  assert.deepEqual(messageFor({ ok: false, error: "mail_error" }, copy), { ok: false, text: "error" });
  assert.deepEqual(messageFor(null, copy), { ok: false, text: "error" });
});


test("shouldOffer: hide, listed, blocked or seen in the last 24h keep the modal away", () => {
  const now = 1_000_000_000_000;
  assert.equal(shouldOffer({ now }), true);
  assert.equal(shouldOffer({ now, hide: true }), false);
  assert.equal(shouldOffer({ now, listed: true }), false);
  assert.equal(shouldOffer({ now, blocked: true }), false);
  assert.equal(shouldOffer({ now, seen: now - 1000 }), false);
  assert.equal(shouldOffer({ now, seen: now - NEWSLETTER_WINDOW_MS }), true);
});

test("pathBlocksPrompt covers crear and the commission letter", () => {
  assert.equal(pathBlocksPrompt("/crear"), true);
  assert.equal(pathBlocksPrompt("/create/"), true);
  assert.equal(pathBlocksPrompt("/", "#/encargar/boceto"), true);
  assert.equal(pathBlocksPrompt("/"), false);
  assert.equal(pathBlocksPrompt("/@kathonejo"), false);
});

test("askOwnListed posts the session email with the secret and only returns true on listed", async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchFn: typeof fetch = async (url, init) => {
    calls.push({ url: String(url), init: init ?? {} });
    return new Response(JSON.stringify({ listed: true }), { status: 200 });
  };
  assert.equal(await askOwnListed("shh", "alguien@example.com", fetchFn), true);
  assert.equal(calls[0]!.url, "https://malito.lulox.com.ar/b/listed");
  assert.equal(new Headers(calls[0]!.init.headers).get("authorization"), "Bearer shh");
  assert.deepEqual(JSON.parse(String(calls[0]!.init.body)), { email: "alguien@example.com", list: "cename" });
  const no: typeof fetch = async () => new Response(JSON.stringify({ listed: false }), { status: 200 });
  assert.equal(await askOwnListed("shh", "a@example.com", no), false);
});

test("readMemory ignores broken values", () => {
  assert.deepEqual(readMemory(null), {});
  assert.deepEqual(readMemory("nope"), {});
  assert.deepEqual(readMemory(JSON.stringify({ hide: true, seen: 9 })), { hide: true, seen: 9 });
});

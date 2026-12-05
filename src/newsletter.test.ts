import assert from "node:assert/strict";
import test from "node:test";
import { emailLooksValid, messageFor, NEWSLETTER_URL } from "./newsletter.ts";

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

import test from "node:test";
import assert from "node:assert/strict";
import { sendResend, type MailEnv } from "./mail.ts";

const m = { subject: "Prueba", html: "<p>hola</p>", text: "hola" };
const env = (x: Partial<MailEnv>) => ({ DB: {} as D1Database, ...x }) as MailEnv;

test("con el binding a Malito manda por ahí y pasa la clave de idempotencia", async () => {
  const calls: unknown[] = [];
  const e = env({ MALITO_MAIL: { send: async (x) => { calls.push(x); return { ok: true, id: "abc" }; } } });
  assert.equal(await sendResend(e, "delivered@resend.dev", m, "7:01:GABC"), "sent");
  assert.deepEqual(calls, [{ to: "delivered@resend.dev", subject: "Prueba", html: "<p>hola</p>", text: "hola", idempotencyKey: "7:01:GABC" }]);
});

test("si Malito rechaza o falla, queda failed y no rompe", async () => {
  assert.equal(await sendResend(env({ MALITO_MAIL: { send: async () => ({ ok: false, error: "mailbox" }) } }), "a@example.com", m, "k"), "failed");
  assert.equal(await sendResend(env({ MALITO_MAIL: { send: async () => { throw new Error("boom"); } } }), "a@example.com", m, "k"), "failed");
});

test("sin binding ni clave no envía nada (nokey), como antes", async () => {
  assert.equal(await sendResend(env({}), "a@example.com", m, "k"), "nokey");
});

test("MAIL_DRY_RUN no llama al binding", async () => {
  let called = false;
  const e = env({ MAIL_DRY_RUN: "1", MALITO_MAIL: { send: async () => { called = true; return { ok: true }; } } });
  assert.equal(await sendResend(e, "a@example.com", m, "k"), "dry");
  assert.equal(called, false);
});

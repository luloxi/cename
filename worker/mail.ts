// Correos del encargo por Resend. Salen por el service binding a Malito (mailtox, entrypoint CenameMail), que usa su cuenta de Resend.
// Si no hay binding, se usa RESEND_API_KEY si existe. Sin ninguno de los dos no se envía nada y la app sigue igual.
export type CenameMailBinding = { send: (m: { to: string; subject: string; html: string; text: string; idempotencyKey?: string }) => Promise<{ ok: boolean; id?: string; error?: string }> };
export type MailEnv = { DB: D1Database; MALITO_MAIL?: CenameMailBinding; RESEND_API_KEY?: string; MAIL_DRY_RUN?: string; PUBLIC_BASE_URL?: string };

export type MailKind = "commissioned" | "accepted" | "sketches" | "sketches_ok" | "jpg" | "finals" | "cert";
export type MailData = {
  id: number; title: string; artistName: string; collectorName: string; total?: number; certId?: number;
  link: string; certLink?: string; img?: string; lang?: "es" | "en";
};
type Tpl = { subject: string; heading: string; body: string; rows: [string, string][]; cta: string; cert?: boolean };

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const usd = (n: number | undefined, lang: "es" | "en") => n === undefined ? "" : (lang === "en" ? "$" : "US$ ") + n.toLocaleString(lang === "en" ? "en-US" : "es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pad = (n: number) => String(n).padStart(4, "0");
const FEE = 0.043;

export const PRIORITY_TEMPLATES = ["01", "02", "03", "05", "08", "09", "11", "12"] as const;

export function template(tplId: string, d: MailData): Tpl {
  const lang = d.lang || "es";
  const q = d.total !== undefined ? d.total / 4 : undefined;
  const net = (n: number | undefined) => n === undefined ? undefined : Math.round(n * (1 - FEE) * 100) / 100;
  const A = d.artistName, C = d.collectorName;
  const es: Record<string, Tpl> = {
    "01": { subject: C + " te hizo un nuevo encargo", heading: "Recibiste un nuevo encargo", body: C + " te hizo un pedido y dejó el pago resguardado.", rows: [["Pago resguardado", usd(d.total, lang)], ["Estado", "Espera tu respuesta"]], cta: "Revisar el encargo" },
    "02": { subject: "Tu pedido llegó a " + A, heading: "Confirmamos tu pago resguardado", body: "Recibimos tu pago" + (d.total !== undefined ? " de " + usd(d.total, lang) : "") + " y le enviamos tu pedido a " + A + ".", rows: [["Pago resguardado", usd(d.total, lang)], ["Estado", "Espera la respuesta de " + A]], cta: "Ver mi encargo" },
    "03": { subject: A + " aceptó tu encargo", heading: A + " aceptó tu encargo", body: "Se liberó la primera parte del pago.", rows: [["Liberado", usd(q, lang)], ["Sigue resguardado", usd(q !== undefined && d.total !== undefined ? d.total - q : undefined, lang)], ["Próxima etapa", "Boceto"]], cta: "Ver mi encargo" },
    "05": { subject: A + " te envió el boceto", heading: "El boceto está listo para revisar", body: "Si aprobás el boceto, se libera el segundo pago.", rows: [["Etapa", "2 de 4, boceto"], ["Pago de esta etapa", usd(q, lang)]], cta: "Revisar el boceto" },
    "08": { subject: C + " aprobó tu boceto: recibiste el pago", heading: "Se aprobó el boceto y recibiste el pago", body: C + " aprobó tu boceto y ya tenés disponible el segundo pago.", rows: [["Etapa aprobada", "2 de 4, boceto"], ["Pago bruto", usd(q, lang)], ["Comisión del 4,3 %", usd(q !== undefined ? Math.round(q * FEE * 100) / 100 : undefined, lang)], ["Disponible de esta etapa", usd(net(q), lang)]], cta: "Continuar con el encargo" },
    "09": { subject: A + " entregó tu obra final", heading: "Tu obra final está lista para revisar", body: "Cuando apruebes la obra final, se libera el último pago y se emite el certificado de origen.", rows: [["Etapa", "4 de 4, obra final"], ["Sigue resguardado", usd(q, lang)], ["Estado", "Espera tu revisión"]], cta: "Revisar la obra final" },
    "11": { subject: "Encargo completado: se emitió el certificado de origen", heading: "Se emitió el certificado de origen", body: "El encargo quedó completado y se emitió el certificado de origen.", rows: [["Certificado", d.certId ? "N.º " + pad(d.certId) : ""], ["Artista", A], ["Coleccionista", C]], cta: "Ver el certificado", cert: true },
    "12": { subject: "Encargo completado: recibiste el último pago", heading: "Se completó el encargo y se emitió el certificado", body: C + " aprobó la obra final. Recibiste el último pago y se emitió el certificado de origen a nombre de " + C + ".", rows: [["Certificado", d.certId ? "N.º " + pad(d.certId) : ""], ["Coleccionista", C], ["Total neto del encargo", usd(net(d.total), lang)]], cta: "Ver el certificado", cert: true },
  };
  const en: Record<string, Tpl> = {
    "01": { subject: C + " sent you a new commission", heading: "You received a new commission", body: C + " sent you a request and left the payment held safely.", rows: [["Payment held", usd(d.total, lang)], ["Status", "Waiting for your reply"]], cta: "Review the commission" },
    "02": { subject: "Your request reached " + A, heading: "Your held payment is confirmed", body: "We received your payment" + (d.total !== undefined ? " of " + usd(d.total, lang) : "") + " and sent your request to " + A + ".", rows: [["Payment held", usd(d.total, lang)], ["Status", "Waiting for " + A + " to reply"]], cta: "See my commission" },
    "03": { subject: A + " accepted your commission", heading: A + " accepted your commission", body: "The first part of the payment was released.", rows: [["Released", usd(q, lang)], ["Still held", usd(q !== undefined && d.total !== undefined ? d.total - q : undefined, lang)], ["Next stage", "Sketch"]], cta: "See my commission" },
    "05": { subject: A + " sent you the sketch", heading: "The sketch is ready to review", body: "If you approve the sketch, the second payment is released.", rows: [["Stage", "2 of 4, sketch"], ["Payment for this stage", usd(q, lang)]], cta: "Review the sketch" },
    "08": { subject: C + " approved your sketch: you received the payment", heading: "The sketch was approved and you received the payment", body: C + " approved your sketch and the second payment is now available to you.", rows: [["Approved stage", "2 of 4, sketch"], ["Gross payment", usd(q, lang)], ["4.3% fee", usd(q !== undefined ? Math.round(q * FEE * 100) / 100 : undefined, lang)], ["Available from this stage", usd(net(q), lang)]], cta: "Continue the commission" },
    "09": { subject: A + " delivered your final piece", heading: "Your final piece is ready to review", body: "When you approve the final piece, the last payment is released and the certificate of origin is issued.", rows: [["Stage", "4 of 4, final piece"], ["Still held", usd(q, lang)], ["Status", "Waiting for your review"]], cta: "Review the final piece" },
    "11": { subject: "Commission completed: the certificate of origin was issued", heading: "The certificate of origin was issued", body: "The commission is complete and the certificate of origin was issued.", rows: [["Certificate", d.certId ? "No. " + pad(d.certId) : ""], ["Artist", A], ["Collector", C]], cta: "See the certificate", cert: true },
    "12": { subject: "Commission completed: you received the last payment", heading: "The commission is complete and the certificate was issued", body: C + " approved the final piece. You received the last payment and the certificate of origin was issued in the name of " + C + ".", rows: [["Certificate", d.certId ? "No. " + pad(d.certId) : ""], ["Collector", C], ["Net total of the commission", usd(net(d.total), lang)]], cta: "See the certificate", cert: true },
  };
  const t = (lang === "en" ? en : es)[tplId];
  if (!t) throw new Error("unknown template " + tplId);
  return { ...t, rows: t.rows.filter(([, v]) => v) };
}

export function renderMail(tplId: string, d: MailData): { subject: string; html: string; text: string } {
  const t = template(tplId, d);
  const lang = d.lang || "es";
  const link = t.cert && d.certLink ? d.certLink : d.link;
  const hello = (lang === "en" ? "Hi, " : "Hola, ") + (["01", "08", "12"].includes(tplId) ? d.artistName : d.collectorName) + ":";
  const F = "font-family:'Inter Tight',Arial,'Helvetica Neue',Helvetica,sans-serif;";
  const rows = t.rows.map(([k, v]) => '<tr><td style="padding:10px 12px 10px 0;border-bottom:1px solid #D8D3C8;' + F + 'font-size:14px;line-height:20px;color:#625D55;width:44%;vertical-align:top;">' + esc(k) + '</td><td style="padding:10px 0;border-bottom:1px solid #D8D3C8;' + F + 'font-size:15px;line-height:20px;color:#191715;vertical-align:top;">' + esc(v) + "</td></tr>").join("");
  const thumb = d.img ? '<td width="88" style="padding:12px 0 12px 12px;vertical-align:middle;"><img width="88" height="88" src="' + esc(d.img) + '" alt="" style="display:block;width:88px;height:88px;border:0;object-fit:cover;"></td>' : "";
  const html = '<!DOCTYPE html><html lang="' + (lang === "en" ? "en" : "es-AR") + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>' + esc(t.subject) + '</title><style>@media only screen and (max-width:620px){.outer{padding:0!important}.pad{padding-left:22px!important;padding-right:22px!important}.title{font-size:30px!important;line-height:34px!important}}</style></head>'
    + '<body style="margin:0;padding:0;background-color:#ECE8DE;color:#191715;"><div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">' + esc(t.body) + '</div>'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ECE8DE" style="width:100%;border-collapse:collapse;background-color:#ECE8DE;"><tr><td class="outer" align="center" style="padding:32px 16px;">'
    + '<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFDF7" style="width:100%;max-width:600px;border-collapse:collapse;background-color:#FFFDF7;border-top:4px solid #98251C;">'
    + '<tr><td class="pad" style="padding:24px 40px 20px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="' + F + 'font-size:25px;line-height:28px;font-weight:800;letter-spacing:-1px;color:#191715;">CENAME</td><td align="right" style="' + F + 'font-size:12px;line-height:18px;color:#625D55;">' + (lang === "en" ? "Commission No. " : "Encargo N.º ") + pad(d.id) + "</td></tr></table></td></tr>"
    + '<tr><td class="pad" style="padding:0 40px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="border-top:1px solid #191715;font-size:0;line-height:0;height:1px;">&nbsp;</td></tr></table></td></tr>'
    + '<tr><td class="pad" style="padding:30px 40px 0;"><h1 class="title" style="margin:0 0 24px;' + F + 'font-size:36px;line-height:39px;font-weight:800;letter-spacing:-1px;color:#191715;">' + esc(t.heading) + '</h1>'
    + '<p style="margin:0 0 12px;' + F + 'font-size:16px;line-height:25px;color:#191715;">' + esc(hello) + '</p><p style="margin:0 0 26px;' + F + 'font-size:16px;line-height:25px;color:#191715;">' + esc(t.body) + "</p>"
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F6F4EE" style="width:100%;background-color:#F6F4EE;border-collapse:collapse;"><tr>' + thumb + '<td style="padding:12px 16px;vertical-align:middle;' + F + '"><p style="margin:0 0 4px;' + F + 'font-size:16px;line-height:21px;font-weight:500;color:#191715;">' + esc(d.title) + '</p><p style="margin:0;' + F + 'font-size:13px;line-height:19px;color:#625D55;">' + esc(d.artistName) + "</p></td></tr></table></td></tr>"
    + (rows ? '<tr><td class="pad" style="padding:18px 40px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;">' + rows + "</table></td></tr>" : "")
    + '<tr><td class="pad" style="padding:28px 40px 32px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#98251C" style="background-color:#98251C;"><a href="' + esc(link) + '" style="display:inline-block;padding:14px 24px;' + F + 'font-size:16px;line-height:20px;font-weight:500;color:#FFFFFF;text-decoration:none;">' + esc(t.cta) + " &rarr;</a></td></tr></table></td></tr>"
    + '<tr><td class="pad" style="padding:20px 40px 26px;border-top:1px solid #D8D3C8;"><p style="margin:0;' + F + 'font-size:12px;line-height:19px;color:#625D55;">' + (lang === "en" ? "Test money" : "Dinero de prueba") + ' · <a href="mailto:info@cename.com.ar" style="color:#191715;text-decoration:underline;">info@cename.com.ar</a></p></td></tr>'
    + "</table></td></tr></table></body></html>";
  const text = ["CENAME · " + (lang === "en" ? "Commission No. " : "Encargo N.º ") + pad(d.id), "", t.heading, "", hello, t.body, "", d.title + " · " + d.artistName, "", ...t.rows.map(([k, v]) => k + ": " + v), "", t.cta + ": " + link, "", "info@cename.com.ar"].join("\n");
  return { subject: t.subject, html, text };
}

export const TEMPLATES_FOR: Record<string, { tpl: string; to: "artist" | "collector" }[]> = {
  commissioned: [{ tpl: "01", to: "artist" }, { tpl: "02", to: "collector" }],
  accepted: [{ tpl: "03", to: "collector" }],
  sketches: [{ tpl: "05", to: "collector" }],
  sketches_ok: [{ tpl: "08", to: "artist" }],
  finals: [{ tpl: "09", to: "collector" }],
  cert: [{ tpl: "11", to: "collector" }, { tpl: "12", to: "artist" }],
};

export async function ensureMailTables(env: MailEnv) {
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS contact_emails (address TEXT PRIMARY KEY, email TEXT NOT NULL DEFAULT '', email_on INTEGER NOT NULL DEFAULT 1, lang TEXT NOT NULL DEFAULT 'es', updated_at INTEGER NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS mail_log (key TEXT PRIMARY KEY, status TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL)"),
  ]);
}

export async function getContact(env: MailEnv, address: string): Promise<{ email: string; emailOn: boolean; lang: "es" | "en" } | null> {
  try {
    const r = await env.DB.prepare("SELECT email, email_on, lang FROM contact_emails WHERE address = ?").bind(address).first<{ email: string; email_on: number; lang: string }>();
    return r ? { email: r.email, emailOn: !!r.email_on, lang: r.lang === "en" ? "en" : "es" } : null;
  } catch { return null; }
}

export async function setContact(env: MailEnv, address: string, email: string, emailOn: boolean, lang: "es" | "en", onlyIfMissing = false) {
  await ensureMailTables(env);
  const sql = onlyIfMissing
    ? "INSERT INTO contact_emails (address, email, email_on, lang, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(address) DO NOTHING"
    : "INSERT INTO contact_emails (address, email, email_on, lang, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(address) DO UPDATE SET email = excluded.email, email_on = excluded.email_on, lang = excluded.lang, updated_at = excluded.updated_at";
  await env.DB.prepare(sql).bind(address, email, emailOn ? 1 : 0, lang, Date.now()).run();
}

async function claim(env: MailEnv, key: string): Promise<boolean> {
  await ensureMailTables(env);
  const r = await env.DB.prepare("INSERT INTO mail_log (key, status, attempts, updated_at) VALUES (?, 'pending', 1, ?) ON CONFLICT(key) DO UPDATE SET attempts = attempts + 1, updated_at = excluded.updated_at WHERE mail_log.status = 'failed' AND mail_log.attempts < 4").bind(key, Date.now()).run();
  return (r.meta?.changes || 0) > 0;
}
async function mark(env: MailEnv, key: string, status: string) {
  await env.DB.prepare("UPDATE mail_log SET status = ?, updated_at = ? WHERE key = ?").bind(status, Date.now(), key).run().catch(() => {});
}

export async function sendResend(env: MailEnv, to: string, m: { subject: string; html: string; text: string }, idem: string): Promise<"sent" | "dry" | "failed" | "nokey"> {
  if (env.MAIL_DRY_RUN === "1") { console.log("mail dry-run", idem, m.subject); return "dry"; }
  if (env.MALITO_MAIL) {
    try {
      const r = await env.MALITO_MAIL.send({ to, subject: m.subject, html: m.html, text: m.text, idempotencyKey: idem });
      if (!r?.ok) console.log("mail malito", idem, String(r?.error || "failed").slice(0, 80));
      return r?.ok ? "sent" : "failed";
    } catch (e) { console.log("mail malito", idem, String(e).slice(0, 80)); return "failed"; }
  }
  if (!env.RESEND_API_KEY) return "nokey";
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + env.RESEND_API_KEY, "content-type": "application/json", "Idempotency-Key": idem.slice(0, 256) },
      body: JSON.stringify({ from: "CENAME <no-responder@cename.com.ar>", reply_to: "info@cename.com.ar", to: [to], subject: m.subject, html: m.html, text: m.text }),
    });
    return r.ok ? "sent" : "failed";
  } catch { return "failed"; }
}

export type MailJob = { kind: string; id: number; artist: string; collector: string; data: (lang: "es" | "en", role: "artist" | "collector") => Promise<MailData> | MailData; artistFallbackEmail?: string };

export async function sendEventMails(env: MailEnv, job: MailJob): Promise<void> {
  const list = TEMPLATES_FOR[job.kind] || [];
  for (const { tpl, to } of list) {
    const address = to === "artist" ? job.artist : job.collector;
    try {
      const c = await getContact(env, address);
      let email = c ? (c.emailOn ? c.email : "") : "";
      if (!c && to === "artist" && job.artistFallbackEmail) email = job.artistFallbackEmail;
      if (!email) continue;
      const key = job.id + ":" + tpl + ":" + address;
      if (!(await claim(env, key))) continue;
      const d = await job.data(c?.lang || "es", to);
      const res = await sendResend(env, email, renderMail(tpl, { ...d, lang: c?.lang || "es" }), key);
      await mark(env, key, res === "sent" ? "sent" : res === "failed" ? "failed" : res);
    } catch (e) { console.log("mail error", tpl, String(e).slice(0, 120)); }
  }
}

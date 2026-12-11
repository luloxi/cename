/** A small, safe Markdown subset for blog posts: headings, bold, italic, links, images, quotes, lists. Output is data, never HTML. */
export type Inline =
  | { t: "text"; v: string }
  | { t: "b" | "i"; c: Inline[] }
  | { t: "code"; v: string }
  | { t: "a"; href: string; c: Inline[] }
  | { t: "img"; src: string; alt: string };
export type Block =
  | { t: "h"; level: 2 | 3; c: Inline[] }
  | { t: "p"; c: Inline[] }
  | { t: "quote"; c: Inline[] }
  | { t: "ul" | "ol"; items: Inline[][] }
  | { t: "hr" }
  | { t: "img"; src: string; alt: string };

/** Only http(s), mailto, same-site paths and anchors. Anything else (javascript:, data:…) is dropped. */
export function safeHref(u: string): string | null {
  const s = u.trim();
  if (/^https?:\/\/[^\s]+$/i.test(s) || /^mailto:[^\s]+$/i.test(s)) return s;
  if (/^\/(?!\/)[^\s]*$/.test(s) || /^#[^\s]*$/.test(s)) return s;
  return null;
}
export function safeSrc(u: string): string | null {
  const s = u.trim();
  return /^https:\/\/[^\s]+$/i.test(s) || /^\/media\/[^\s]+$/.test(s) ? s : null;
}

const TOKEN = /!\[([^\]]*)\]\(([^)\s]+)\)|\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|\*([^*\s][^*]*)\*|_([^_\s][^_]*)_|`([^`]+)`/;
export function parseInline(s: string): Inline[] {
  const out: Inline[] = [];
  let rest = s;
  while (rest) {
    const m = TOKEN.exec(rest);
    if (!m) { out.push({ t: "text", v: rest }); break; }
    if (m.index > 0) out.push({ t: "text", v: rest.slice(0, m.index) });
    if (m[2] !== undefined) {
      const src = safeSrc(m[2]);
      out.push(src ? { t: "img", src, alt: m[1] } : { t: "text", v: m[1] });
    } else if (m[4] !== undefined) {
      const href = safeHref(m[4]);
      out.push(href ? { t: "a", href, c: parseInline(m[3]) } : { t: "text", v: m[3] });
    } else if (m[5] !== undefined) out.push({ t: "b", c: parseInline(m[5]) });
    else if (m[6] !== undefined) out.push({ t: "i", c: parseInline(m[6]) });
    else if (m[7] !== undefined) out.push({ t: "i", c: parseInline(m[7]) });
    else out.push({ t: "code", v: m[8] });
    rest = rest.slice(m.index + m[0].length);
  }
  return out;
}

export function parseMarkdown(src: string): Block[] {
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let para: string[] = [];
  let list: { t: "ul" | "ol"; items: Inline[][] } | null = null;
  let quote: string[] = [];
  const flush = () => {
    if (para.length) { blocks.push({ t: "p", c: parseInline(para.join(" ")) }); para = []; }
    if (list) { blocks.push(list); list = null; }
    if (quote.length) { blocks.push({ t: "quote", c: parseInline(quote.join(" ")) }); quote = []; }
  };
  for (const raw of lines) {
    const line = raw.trimEnd();
    let m: RegExpExecArray | null;
    if (!line.trim()) { flush(); continue; }
    if ((m = /^(#{1,3})\s+(.+)$/.exec(line))) { flush(); blocks.push({ t: "h", level: m[1].length >= 3 ? 3 : 2, c: parseInline(m[2].trim()) }); continue; }
    if (/^(-{3,}|\*{3,})$/.test(line.trim())) { flush(); blocks.push({ t: "hr" }); continue; }
    if ((m = /^>\s?(.*)$/.exec(line))) { if (!quote.length) flush(); quote.push(m[1]); continue; }
    if ((m = /^\s*([-*]|\d+\.)\s+(.+)$/.exec(line))) {
      const kind = /\d/.test(m[1]) ? "ol" : "ul";
      if (!list || list.t !== kind) { flush(); list = { t: kind, items: [] }; }
      list.items.push(parseInline(m[2]));
      continue;
    }
    if ((m = /^!\[([^\]]*)\]\(([^)\s]+)\)$/.exec(line.trim())) && safeSrc(m[2])) { flush(); blocks.push({ t: "img", src: safeSrc(m[2])!, alt: m[1] }); continue; }
    if (list || quote.length) flush();
    para.push(line.trim());
  }
  flush();
  return blocks;
}

/** Plain text of a post, for descriptions when the excerpt is empty. */
export function plainText(src: string, max = 160): string {
  const text = src.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[#>*_`-]/g, "").replace(/\s+/g, " ").trim();
  return text.length > max ? text.slice(0, max - 1).trimEnd() + "…" : text;
}

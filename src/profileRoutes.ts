export type ProfileTab = "profile" | "commissions" | "donate";
export type ProfileRoute = { slug: string; tab: ProfileTab; lang: "es" | "en" | null };

export function parseProfileRoute(pathname: string): ProfileRoute | null {
  let p = pathname;
  try { p = decodeURIComponent(pathname); } catch { return null; }
  const m = p.match(/^\/@([a-z0-9_]+)(?:\/(encargos|commissions|donar|donate))?\/?$/i);
  if (!m) return null;
  const section = (m[2] || "").toLowerCase();
  return {
    slug: m[1].toLowerCase(),
    tab: section === "encargos" || section === "commissions" ? "commissions" : section === "donar" || section === "donate" ? "donate" : "profile",
    lang: section ? (section === "commissions" || section === "donate" ? "en" : "es") : null,
  };
}

export function profilePath(slug: string, tab: ProfileTab, lang: string = "es"): string {
  const base = `/@${slug}`;
  if (tab === "commissions") return base + (lang === "en" ? "/commissions" : "/encargos");
  if (tab === "donate") return base + (lang === "en" ? "/donate" : "/donar");
  return base;
}

export function profileTabLabel(tab: ProfileTab, lang: string): string {
  if (tab === "commissions") return lang === "en" ? "Commissions" : "Encargos";
  if (tab === "donate") return lang === "en" ? "Donate" : "Donar";
  return lang === "en" ? "Profile" : "Perfil";
}

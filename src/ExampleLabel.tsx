import { useEffect, useState } from "react";

export function ExampleTag({ lang }: { lang: string }) {
  return <span className="example-tag">{lang === "en" ? "Example" : "Ejemplo"}</span>;
}

export function ExampleLabel({ lang, commission, certificate, addresses = [], profile, offer }: {
  lang: string;
  commission?: number;
  certificate?: number;
  addresses?: (string | undefined)[];
  profile?: string;
  offer?: string;
}) {
  const q = new URLSearchParams();
  if (commission) q.set("commission", String(commission));
  if (certificate) q.set("certificate", String(certificate));
  if (profile) q.set("profile", profile);
  if (offer) q.set("offer", offer);
  for (const a of addresses) if (a) q.append("address", a);
  const query = q.toString();
  const [shown, setShown] = useState("");
  useEffect(() => {
    let off = false;
    fetch("/api/demo?" + query, { credentials: "same-origin" })
      .then((r) => r.ok ? r.json() as Promise<{ isDemo?: boolean }> : null)
      .then((r) => { if (!off) setShown(r?.isDemo ? query : ""); })
      .catch(() => {});
    return () => { off = true; };
  }, [query]);
  return shown === query && query ? <ExampleTag lang={lang} /> : null;
}

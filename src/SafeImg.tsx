import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";

export const imageSrc = (src?: string) => (src || "").replace(/^https?:\/\/cename\.lulox\.com\.ar(?=\/|$)/i, "");

type Props = ComponentProps<"img"> & { fallback?: ReactNode };

export function SafeImg({ src, fallback = null, ...props }: Props) {
  let normalized = imageSrc(src || undefined);
  // Legacy root URL would resolve to the current page.
  if (!normalized && src) normalized = "/";
  if (!normalized) return <>{fallback}</>;
  return <Image key={normalized} {...props} src={normalized} fallback={fallback} />;
}

function Image({ fallback, onError, ref, src, ...props }: Props) {
  const [bad, setBad] = useState(false);
  const own = useRef<HTMLImageElement | null>(null);
  useEffect(() => {
    const el = own.current;
    if (el && el.complete && el.naturalWidth === 0) setBad(true);
  }, [src]);
  if (bad) return <>{fallback}</>;
  return <img {...props} src={src} ref={(el) => {
    own.current = el;
    if (typeof ref === "function") {
      const cleanup = ref(el);
      if (cleanup) return () => { own.current = null; cleanup(); };
    } else if (ref) ref.current = el;
  }} onError={(e) => { setBad(true); onError?.(e); }} />;
}

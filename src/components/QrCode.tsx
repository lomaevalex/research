import { useEffect, useState } from "react";

/** QR-код ссылки: рисуется в браузере, без внешних сервисов. */
export function QrCode({ value, size = 220 }: { value: string; size?: number }) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void import("qrcode").then(async (mod) => {
      const url = await mod.default.toDataURL(value, { width: size, margin: 1 });
      if (!cancelled) setSrc(url);
    });
    return () => {
      cancelled = true;
    };
  }, [value, size]);

  if (!src) {
    return (
      <div
        className="animate-pulse rounded-lg bg-muted"
        style={{ width: size, height: size }}
        aria-hidden
      />
    );
  }
  return <img src={src} width={size} height={size} alt="QR-код для входа игроков" className="rounded-lg" />;
}

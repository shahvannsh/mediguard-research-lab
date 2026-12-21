import { useEffect, useRef } from "react";

const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;
declare global { interface Window { turnstile?: { render(el: HTMLElement, o: object): string; reset(id?: string): void } } }
export const turnstileOn = Boolean(SITE_KEY);

/** Cloudflare Turnstile widget. Not tested with real keys. */
export function Turnstile({ onToken, resetKey }: { onToken: (t: string) => void; resetKey: number }) {
  const box = useRef<HTMLDivElement>(null), id = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!SITE_KEY) return;
    const draw = () => { if (box.current && window.turnstile && !id.current)
      id.current = window.turnstile.render(box.current, { sitekey: SITE_KEY, callback: onToken, "expired-callback": () => onToken("") }); };
    if (window.turnstile) draw();
    else if (!document.getElementById("cf-turnstile")) {
      const s = Object.assign(document.createElement("script"), { id: "cf-turnstile", src: "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit", async: true, onload: draw });
      document.head.append(s);
    } else document.getElementById("cf-turnstile")!.addEventListener("load", draw);
  }, [onToken]);
  useEffect(() => { onToken(""); window.turnstile?.reset(id.current); }, [resetKey]);
  return SITE_KEY ? <div ref={box} /> : null;
}

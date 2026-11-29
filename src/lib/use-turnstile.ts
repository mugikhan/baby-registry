import { useEffect, useRef, useState } from "react";
import { fetchSiteKey } from "./suggest-api";
import { loadTurnstile, type TurnstileApi } from "./turnstile-client";

export function useTurnstile() {
  const container = useRef<HTMLDivElement>(null);
  const api = useRef<TurnstileApi | null>(null);
  const widget = useRef<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [siteKey, turnstile] = await Promise.all([
        fetchSiteKey(),
        loadTurnstile().catch(() => null),
      ]);
      const target = container.current;
      if (cancelled || !target) return;
      if (!siteKey || !turnstile) {
        setUnavailable(true);
        return;
      }
      api.current = turnstile;
      widget.current = turnstile.render(target, {
        sitekey: siteKey,
        appearance: "interaction-only",
        callback: setToken,
        "expired-callback": () => setToken(null),
        "error-callback": () => setToken(null),
      });
    })();
    return () => {
      cancelled = true;
      if (widget.current) api.current?.remove(widget.current);
    };
  }, []);

  const reset = () => {
    setToken(null);
    if (widget.current) api.current?.reset(widget.current);
  };

  return { container, token, unavailable, reset };
}

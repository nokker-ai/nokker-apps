import { useCallback, useEffect, useRef, useState } from "react";
import { approveAllowed, approveLocked, scrolledToEnd, stepScrollTop, type Geometry } from "./reach.js";

/**
 * Verrou de « Approuver » d'une carte d'accord (règle finale : approvals/reach.ts). `ref` va sur la carte (`.bubble-body`) ; `locked` désactive les boutons qui
 * approuvent (jamais « Refuser ») ; `scrollStep` est la sortie touchable (descend d'environ 80 % du plateau, instantané si l'on préfère moins de mouvement).
 * `key` = ce que la personne lit (reach.ts requestKey). Le droit d'approuver est accordé POUR UNE clé ; au rendu d'une autre clé il n'existe plus (aucun délai).
 * Aucun IntersectionObserver : mesure géométrique synchrone, relue au défilement, au redimensionnement et au changement de contenu.
 */
export function useApproveGate(key: string): { ref: (el: HTMLElement | null) => void; locked: boolean; scrollStep: () => void } {
  const [card, setCard] = useState<HTMLElement | null>(null);
  const [inStrip, setInStrip] = useState(false);
  const [allowedKey, setAllowedKey] = useState<string | null>(null);
  const atEndFor = useRef<string | null>(null);
  const keyRef = useRef(key);
  keyRef.current = key;
  const ref = useCallback((n: HTMLElement | null) => setCard(n), []);
  const measure = useCallback((): void => {
    const strip = card?.closest<HTMLElement>(".bubble-inline") ?? null;
    if (!card || !strip) return void setInStrip(false);
    setInStrip(true);
    const c = card.getBoundingClientRect();
    const s = strip.getBoundingClientRect();
    const g: Geometry = { inStrip: true, card: { top: c.top, bottom: c.bottom }, strip: { top: s.top, bottom: s.bottom }, scrollTop: strip.scrollTop, clientHeight: strip.clientHeight, scrollHeight: strip.scrollHeight };
    const k = keyRef.current;
    setAllowedKey(approveLocked(g, k, atEndFor.current) ? null : k);
  }, [card]);
  useEffect(() => {
    const strip = card?.closest<HTMLElement>(".bubble-inline") ?? null;
    if (!card || !strip) return void setInStrip(false);
    const onScroll = (): void => {
      // Arrivé en bas en défilant : la demande actuelle est vue (et elle seule).
      if (scrolledToEnd(strip.scrollTop, strip.clientHeight, strip.scrollHeight)) atEndFor.current = keyRef.current;
      measure();
    };
    measure();
    strip.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", measure);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    ro?.observe(strip);
    ro?.observe(card);
    const mo = typeof MutationObserver !== "undefined" ? new MutationObserver(measure) : null;
    mo?.observe(card, { childList: true, subtree: true, characterData: true });
    return () => {
      strip.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", measure);
      ro?.disconnect();
      mo?.disconnect();
    };
  }, [card, measure]);
  // Autre demande ou contenu modifié : le bas déjà atteint ne vaut plus, on remesure tout de suite.
  useEffect(() => {
    if (atEndFor.current !== key) atEndFor.current = null;
    measure();
  }, [key, measure]);
  const scrollStep = useCallback((): void => {
    const strip = card?.closest<HTMLElement>(".bubble-inline") ?? null;
    if (!strip) return;
    const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    strip.scrollTo({ top: stepScrollTop(strip.scrollTop, strip.clientHeight, strip.scrollHeight), behavior: reduce ? "instant" : "smooth" });
  }, [card]);
  return { ref, locked: !approveAllowed(!inStrip, allowedKey, key), scrollStep };
}

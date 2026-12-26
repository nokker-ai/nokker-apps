import { tr } from "../i18n/index.js";

/** Clés littérales : le test du catalogue lit chaque `tr("…")`. */
const dayName = (d: number): string => [tr("Sunday"), tr("Monday"), tr("Tuesday"), tr("Wednesday"), tr("Thursday"), tr("Friday"), tr("Saturday")][d % 7]!;
const two = (n: number): string => String(n).padStart(2, "0");

// Un horaire cron écrit en clair (FR/EN, via `tr`). Seules les formes courantes sont comprises ; toute autre forme rend `null` :
// l'appelant montre alors le cron brut, jamais une phrase devinée. Formes : toutes les N minutes, toutes les N heures,
// chaque jour à HH:MM, un jour de la semaine, en semaine (1-5).
export function cronToText(cron: string): string | null {
  const f = cron.trim().split(/\s+/);
  if (f.length !== 5) return null;
  const [min, hour, dom, mon, dow] = f as [string, string, string, string, string];
  if (dom !== "*" || mon !== "*") return null;
  const everyMin = /^\*\/(\d{1,2})$/.exec(min);
  if (everyMin && hour === "*" && dow === "*") {
    const n = Number(everyMin[1]);
    return n >= 1 ? tr("every {0} minutes", n) : null;
  }
  if (/^\d{1,2}$/.test(min) && hour.match(/^\*\/(\d{1,2})$/) && dow === "*") {
    const n = Number(/^\*\/(\d{1,2})$/.exec(hour)![1]);
    return n >= 1 && Number(min) < 60 ? (Number(min) === 0 ? tr("every {0} hours", n) : tr("every {0} hours, at minute {1}", n, Number(min))) : null;
  }
  if (!/^\d{1,2}$/.test(min) || !/^\d{1,2}$/.test(hour) || Number(min) > 59 || Number(hour) > 23) return null;
  const at = `${two(Number(hour))}:${two(Number(min))}`;
  if (dow === "*") return tr("every day at {0}", at);
  if (dow === "1-5") return tr("on weekdays at {0}", at);
  if (/^[0-7]$/.test(dow)) return tr("every {0} at {1}", dayName(Number(dow)), at);
  return null;
}

/**
 * Recette « Premiers pas » (core `GET /v1/first-steps`, drapeau `first_steps`), dans un vrai Chromium headless contre le mock
 * (MOCK_FIRST_STEPS=1) : fil épinglé en tête de la liste, sans bouton supprimer ; liste d'étapes (cochées : mot « Fait », pas
 * seulement la couleur) ; install_app à confirmer puis « Déjà fait » ; « Passer » ; étape mail : le champ du mot de passe
 * d'application est un champ sécurisé du formulaire (jamais dans le fil) ; aucune navigation hors de l'app ; sans le drapeau,
 * aucune entrée. À 1280 clair FR et 390 sombre EN. Usage : `node e2e/first-steps.mjs` (E2E_SHOTS=<dossier> pour les captures).
 */
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { cspWatch, webCommand } from "./web-server.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = resolve(HERE, "..");
const MOCK = resolve(WEB, "../../packages/mock-server");
const STEP_MS = Number(process.env.E2E_STEP_MS ?? 20000);
const SHOTS = process.env.E2E_SHOTS ? resolve(process.env.E2E_SHOTS) : null;
const EMAIL = "alice@example.com";
const CODE = "123456";
// /v1/guide : le build de prod (E2E_PREVIEW=1) allume le guide, que le mock de cette recette ne sert pas (404).
const ALLOWED_4XX = [
  [404, /\/v1\/(first-steps|guide|packs|code\/sessions|household\/invitations\/received|sso\/connections|glance\/devices|house|presence|memory\/consolidation\/runs|local\/folder\/runs|local\/atelier\/scripts|payments\/budgets|payments\/mandates|payments\/method|speech|account\/models|capabilities|local\/sites)(\?|$)/],
  [401, /\/v1\/local\//],
];
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const DEVICES = [
  ["desktop-light-fr", { viewport: { width: 1280, height: 800 }, colorScheme: "light", locale: "fr-CH" }],
  ["phone-dark-en", { ...PHONE, colorScheme: "dark", locale: "en-US" }],
];

class StepError extends Error {}

const freePort = () =>
  new Promise((ok, ko) => {
    const s = createServer();
    s.once("error", ko);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });

async function waitHttp(url, ms = 40000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      if ((await fetch(url)).status < 500) return;
    } catch {
      /* pas encore */
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`${url} injoignable`);
}

async function servers(outdated, extra = {}) {
  const mockPort = await freePort();
  const webPort = await freePort();
  const cfg = mkdtempSync(join(tmpdir(), "nokker-e2e-fs-"));
  const env = { ...process.env, NOKKER_CONFIG_DIR_OVERRIDE: cfg, MOCK_PORT: String(mockPort), ...extra };
  const procs = [
    spawn("npx", ["tsx", "src/run.ts"], { cwd: MOCK, env, stdio: ["ignore", "ignore", "inherit"], detached: true }),
    spawn("npx", [...webCommand(), "--port", String(webPort), "--strictPort", "--host", "127.0.0.1"], {
      cwd: WEB,
      env: { ...process.env, NOKKER_SERVER_URL: `http://127.0.0.1:${mockPort}` },
      stdio: ["ignore", "ignore", "inherit"],
      detached: true,
    }),
  ];
  const stop = () => {
    for (const p of procs) {
      try {
        process.kill(-p.pid, "SIGTERM");
      } catch {
        /* parti */
      }
    }
    rmSync(cfg, { recursive: true, force: true });
  };
  process.on("exit", stop);
  await waitHttp(`http://127.0.0.1:${mockPort}/`);
  const base = `http://localhost:${webPort}`;
  await waitHttp(base);
  return { base, stop };
}

function watch(page, problems) {
  cspWatch(page, () => page.url().replace(/^https?:\/\/[^/]+/, ""));
  page.on("pageerror", (e) => problems.push(`erreur de page : ${e.message}`));
  page.on("response", (r) => {
    const s = r.status();
    if (s < 400) return;
    const url = r.url();
    if (s < 500 && ALLOWED_4XX.some(([code, re]) => code === s && re.test(url))) return;
    problems.push(`HTTP ${s} ${r.request().method()} ${url.replace(/^https?:\/\/[^/]+/, "")}`);
  });
}

async function until(page, what, fn, arg) {
  try {
    await page.waitForFunction(fn, arg, { timeout: STEP_MS, polling: 100 });
  } catch {
    throw new StepError(`délai dépassé : ${what}`);
  }
}

async function noOverflow(page, where) {
  const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (o > 1) throw new StepError(`${where} : débordement horizontal de ${o}px`);
}

async function shot(page, name) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: false });
}

async function login(page, base) {
  await page.goto(base);
  await page.waitForSelector("#wl-email", { timeout: STEP_MS });
  await page.fill("#wl-email", EMAIL);
  await page.click("form button[type=submit]");
  await page.waitForSelector("#wl-code", { timeout: STEP_MS });
  await page.fill("#wl-code", CODE);
  await page.keyboard.press("Enter");
}

const en = (dev) => dev.endsWith("-en");


async function steps(page, s, dev) {
  // Catalogue des connecteurs lent (réseau mobile) : le clic doit donner un retour tout de suite, jamais une zone vide.
  await page.route(/\/v1\/connectors(\?|$)/, async (r) => { await new Promise((x) => setTimeout(x, 1500)); await r.continue(); });
  await login(page, s.base);
  await page.waitForSelector("#nk-composer", { timeout: STEP_MS });
  if (page.viewportSize().width < 600) await page.locator(".drawer-fab").click();
  await until(page, "le fil épinglé « Premiers pas » en tête", () => { const r = document.querySelector(".drawer [data-thread-id]"); return !!r && !!r.closest(".session-wrap")?.querySelector("[data-pinned]"); });
  if (await page.locator(".session-wrap:has([data-pinned]) .session-del").count()) throw new StepError("le fil épinglé a un bouton supprimer");
  await page.locator(".session-wrap:has([data-pinned]) .session-row").click();
  await until(page, "la liste d'étapes", () => !!document.querySelector("[data-first-steps]"));
  const n = await page.locator("[data-first-steps] [data-step]").count();
  if (n !== 7) throw new StepError(`${n} étapes au lieu de 7`);
  const wordDone = en(dev) ? "Done" : "Fait";
  const tg = await page.locator('[data-step="telegram"]').innerText();
  if (!tg.includes(wordDone)) throw new StepError(`étape faite sans mot « ${wordDone} » : « ${tg} »`);
  await noOverflow(page, "Premiers pas");
  await shot(page, `${dev}-steps`);
  // install_app : à confirmer, puis « Déjà fait ».
  await page.locator('[data-fs-go="install_app"]').click();
  await until(page, "explication de l'écran d'accueil", () => !!document.querySelector("[data-fs-how]"));
  await page.locator('[data-fs-confirm="install_app"]').click();
  await until(page, "install_app cochée", () => document.querySelector('[data-step="install_app"]')?.getAttribute("data-status") === "done");
  // Agenda : un CHOIX (Google, Outlook / Microsoft, lien iCal ou CalDAV), jamais l'OAuth lancé directement.
  await page.locator('[data-fs-go="calendar"]').click();
  await page.waitForSelector("[data-fs-loading], [data-fs-choose=calendar]", { timeout: 1000 }).catch(() => { throw new StepError("le clic sur « Relier mon agenda » ne donne aucun retour (ni chargement ni choix)"); });
  await until(page, "le choix du fournisseur d'agenda", () => !!document.querySelector("[data-fs-choose=calendar] [data-fs-provider=google]") && !!document.querySelector("[data-fs-choose=calendar] [data-fs-provider=microsoft]") && !!document.querySelector("[data-fs-choose=calendar] [data-fs-other=calendar]"));
  if (!page.url().startsWith(s.base)) throw new StepError("l'OAuth a été lancé sans choix");
  await shot(page, `${dev}-calendar-choice`);
  // La boîte d'abord, puis l'agenda : un choix par étape, l'un se referme quand l'autre s'ouvre (QA 07.12 : le choix de l'agenda ne s'ouvrait pas).
  await page.locator('[data-fs-go="mail"]').click();
  await until(page, "le choix de la boîte mail (d'abord)", () => !!document.querySelector("[data-fs-choose=mail]"));
  await page.locator('[data-fs-go="calendar"]').click();
  await until(page, "le choix de l'agenda s'ouvre alors que celui de la boîte l'était", () => !!document.querySelector("[data-fs-choose=calendar] [data-fs-provider=google]") && !document.querySelector("[data-fs-choose=mail]"));
  await page.locator('[data-fs-go="calendar"]').click();
  await until(page, "le choix de l'agenda se referme au second clic", () => !document.querySelector("[data-fs-choose=calendar]"));
  // Mail : le choix, puis « autre boîte » : le champ du mot de passe est un champ sécurisé du formulaire, rien dans le fil.
  await page.locator('[data-fs-go="mail"]').click();
  await until(page, "le choix de la boîte mail", () => !!document.querySelector("[data-fs-choose=mail] [data-fs-other=mail]"));
  await page.locator("[data-fs-other=mail]").click();
  await until(page, "formulaire mail", () => !!document.querySelector("[data-fs-choose=mail] input[name=secret]"));
  const type = await page.locator("[data-fs-choose=mail] input[name=secret]").getAttribute("type");
  if (type !== "password") throw new StepError(`champ secret de type ${type}`);
  await noOverflow(page, "formulaire mail");
  await page.waitForTimeout(400);
  const vis = await page.locator("[data-fs-choose=mail] input[name=secret]").evaluate((el) => { const r = el.getBoundingClientRect(); const p = el.closest(".fs").getBoundingClientRect(); return r.top >= p.top - 1 && r.bottom <= p.bottom + 1; });
  if (!vis) throw new StepError("le champ du mot de passe est hors de vue dans la liste");
  await shot(page, `${dev}-mail-form`);
  // « Passer ».
  await page.locator('[data-fs-skip="household"]').click();
  await until(page, "étape passée", () => document.querySelector('[data-step="household"]')?.getAttribute("data-status") === "skipped");
  const url = page.url();
  if (!url.startsWith(s.base)) throw new StepError(`l'app a quitté son adresse : ${url}`);
  const done = await page.locator("[data-fs-count]").innerText();
  if (!/\d/.test(done)) throw new StepError(`compteur : « ${done} »`);
}

async function off(page, s) {
  await login(page, s.base);
  await page.waitForSelector("#nk-composer", { timeout: STEP_MS });
  await page.waitForTimeout(800);
  if (await page.locator("[data-pinned], [data-first-steps]").count()) throw new StepError("Premiers pas visible alors que le drapeau est éteint");
}

const JOURNEYS = [
  ["steps", steps, true, { MOCK_FIRST_STEPS: "1", MOCK_CAPABILITIES: "1", MOCK_CONNECTORS_MULTI: "1", MOCK_CONNECTORS_OAUTH: "1" }],
  ["off", off, true],
];
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const report = [];
let failed = 0;
for (const [name, fn, outdated, extra] of JOURNEYS) {
  for (const [dev, opts] of DEVICES) {
    const s = await servers(outdated, extra);
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    if (dev.includes("dark")) await page.addInitScript(() => localStorage.setItem("nokker.web.theme", JSON.stringify("dark")));
    const problems = [];
    watch(page, problems);
    const t0 = Date.now();
    try {
      await fn(page, s, dev);
      if (problems.length) throw new StepError(problems.slice(0, 3).join(" | "));
      report.push(`ok   ${name} ${dev} ${Date.now() - t0} ms`);
    } catch (e) {
      failed++;
      report.push(`FAIL ${name} ${dev}: ${e.message}`);
      await shot(page, `FAIL-${name}-${dev}`).catch(() => {});
    } finally {
      await ctx.close();
      s.stop();
    }
  }
}
await browser.close();
console.log(report.join("\n"));
console.log(`${report.length - failed}/${report.length}`);
process.exit(failed ? 1 : 0);

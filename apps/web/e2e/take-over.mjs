/**
 * Recette « Prendre la main » (core docs/BROWSER-POOL.md, bulle `browser_control`), dans un vrai Chromium headless contre le mock :
 * bulle en attente (hôte, raison, bouton « Prendre la main » dont le href est le lien de l'écran) ; le clic ouvre une FENÊTRE À PART et
 * la page d'origine ne navigue pas ; le jeton n'est jamais dans le texte, un aria-label, un titre ni la console, et rien n'est préchargé ;
 * reprise (bubble.updated) : bouton retiré, « Nina a repris » ; fil partagé (pas de lien) : « Ouvre Telegram » ; lien expiré sans mise à jour :
 * « Lien expiré ». À 1280 clair FR et 390 sombre EN. Usage : `node e2e/take-over.mjs` (E2E_SHOTS=<dossier> pour les captures).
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
  [404, /\/v1\/(first-steps|guide|packs|code\/sessions|household\/invitations\/received|sso\/connections|glance\/devices|house|presence|memory\/consolidation\/runs|local\/folder\/runs|local\/atelier\/scripts|payments\/budgets|payments\/mandates|payments\/method|speech|account\/models|capabilities|local\/sites|local\/accord)(\?|$)/],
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
  const cfg = mkdtempSync(join(tmpdir(), "nokker-e2e-bc-"));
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



const post = (page, base, path, body) => page.evaluate(async ([b, p, body]) => { const r = await fetch(b + p, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json().catch(() => null) }; }, [base, path, body]);

async function takeOver(page, s, dev) {
  const logs = [];
  const reqs = [];
  page.on("console", (m) => logs.push(m.text()));
  page.on("request", (r) => reqs.push(r.url()));
  await page.context().route("https://app.nokker.ai/browser/**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<p>écran</p>" }));
  await login(page, s.base);
  await page.waitForSelector("#nk-composer", { timeout: STEP_MS });
  await page.waitForTimeout(500);
  const tid = await page.evaluate(() => document.querySelector(".drawer .session-row.current")?.getAttribute("data-thread-id") ?? "");
  const where = tid ? { thread_id: tid } : {};
  const made = await post(page, s.base, "/v1/dev/browser-control", { ...where, reason: "captcha", url_host: "shop.example" });
  if (made.status !== 201) throw new StepError(`le mock refuse la bulle : ${made.status}`);
  const bubbleId = made.body.bubble_id;
  const card = page.locator("[data-browser-control=waiting]").first();
  await card.waitFor({ timeout: STEP_MS }).catch(() => { throw new StepError("pas de bulle « Prendre la main » en attente"); });
  const txt = await card.innerText();
  if (!/shop\.example/.test(txt)) throw new StepError(`hôte absent : « ${txt} »`);
  if (!/(Nina a besoin de toi|Nina needs you)/.test(txt)) throw new StepError(`titre absent : « ${txt} »`);
  const btn = card.locator("[data-take-over]");
  const href = await btn.getAttribute("href");
  if (!/^https:\/\/app\.nokker\.ai\/browser\/tk[a-z0-9]+$/.test(href ?? "")) throw new StepError("le bouton n'a pas le lien de l'écran");
  if ((await btn.getAttribute("target")) !== "_blank" || !/noopener/.test((await btn.getAttribute("rel")) ?? "")) throw new StepError("le lien doit s'ouvrir dans une fenêtre à part, sans opener");
  const token = href.split("/").pop();
  // Le jeton n'est jamais montré : ni texte visible, ni aria-label, ni title, hors du href du bouton.
  const leaks = await page.evaluate((tk) => [...document.querySelectorAll("*")].filter((e) => e.getAttribute("href") !== null ? false : [...e.attributes].some((a) => a.value.includes(tk)) || (e.children.length === 0 && (e.textContent ?? "").includes(tk))).length, token);
  if (leaks) throw new StepError("le jeton apparaît hors du href du bouton");
  if (reqs.some((u) => u.includes("/browser/"))) throw new StepError("l'écran a été préchargé avant le clic");
  await noOverflow(page, "bulle Prendre la main");
  await shot(page, `${dev}-waiting`);
  // Clic : fenêtre à part ; l'app garde son écran.
  const before = page.url();
  const pop = page.waitForEvent("popup", { timeout: STEP_MS });
  await btn.click();
  const popup = await pop.catch(() => { throw new StepError("le bouton n'ouvre pas de fenêtre à part"); });
  await popup.waitForLoadState().catch(() => {});
  if (page.url() !== before) throw new StepError(`l'app a navigué : ${before} -> ${page.url()}`);
  await popup.close();
  // Reprise : le bouton disparaît, « Nina a repris ».
  await post(page, s.base, `/v1/dev/browser-control/${bubbleId}/state`, { state: "resumed" });
  await until(page, "« Nina a repris »", () => !!document.querySelector("[data-bc-resumed]"));
  if (await page.locator("[data-take-over]").count()) throw new StepError("le bouton reste après la reprise");
  await shot(page, `${dev}-resumed`);
  // Fil partagé : pas de lien (seul Telegram le porte).
  await post(page, s.base, "/v1/dev/browser-control", { ...where, reason: "login", url_host: "bank.example", shared: true });
  await until(page, "fil partagé sans lien", () => !!document.querySelector("[data-bc-telegram]"));
  if ((await page.locator("[data-bc-telegram]").locator("xpath=ancestor::*[@data-browser-control][1]").locator("[data-take-over]").count()) !== 0) throw new StepError("un lien est proposé sur un fil partagé");
  // Lien expiré sans mise à jour du noyau.
  await post(page, s.base, "/v1/dev/browser-control", { ...where, reason: "2fa", url_host: "late.example", expires_in_s: 2 });
  await until(page, "« Lien expiré »", () => !!document.querySelector("[data-bc-expired]"));
  await shot(page, `${dev}-expired`);
  if (logs.some((l) => l.includes(token))) throw new StepError("le jeton est dans la console");
  // Bulle `episode` (mémoire de session, qa 13.12) : plus de « type non géré », résumé et deux actions.
  await post(page, s.base, "/v1/dev/episode", where);
  await until(page, "bulle mémoire de session", () => !!document.querySelector("article.k-episode"));
  // Sur desktop la pile ne garde que la dernière bulle ouverte : on déplie celle-ci.
  const toggle = page.locator("article.k-episode button[aria-expanded=false]").first();
  if (await toggle.count()) await toggle.click();
  await until(page, "bulle mémoire de session dépliée", () => !!document.querySelector("[data-episode]"));
  const epCard = page.locator("[data-episode]").first();
  const epTxt = await epCard.innerText();
  if (/not handled|pas géré/.test(await page.locator("body").innerText())) throw new StepError("une bulle reste « non gérée »");
  if (!/Trois étapes restent/.test(epTxt)) throw new StepError(`résumé absent : « ${epTxt} »`);
  if ((await epCard.locator(".bubble-actions button").count()) !== 2) throw new StepError("l'épisode n'a pas ses deux actions");
  await noOverflow(page, "bulle mémoire de session");
  await shot(page, `${dev}-episode`);
  // Bulle `task` (flux d'étapes Bureau) : étapes avec mot d'état, Arrête + Guide tant que ça tourne, plus rien une fois finie.
  const taskMade = JSON.parse(await page.evaluate(async ({ base, where }) => (await fetch(`${base}/v1/dev/task`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(where) })).text(), { base: s.base, where }));
  await until(page, "bulle tâche", () => !!document.querySelector("article.k-task"));
  const tkToggle = page.locator('article.k-task button[aria-label="Déployer la bulle"], article.k-task button[aria-label="Expand the bubble"]');
  await page.waitForTimeout(400);
  if (await tkToggle.count()) await tkToggle.first().click();
  await until(page, "bulle tâche dépliée", () => !!document.querySelector("[data-task]"));
  const tk = page.locator("[data-task]").first();
  const tkTxt = await tk.innerText();
  if (!/Lire la fenêtre/.test(tkTxt) || !/Cliquer : Enregistrer/.test(tkTxt)) throw new StepError(`étapes absentes : « ${tkTxt} »`);
  if ((await tk.locator("li[data-step-state] .task-state").count()) !== 3) throw new StepError("chaque étape doit porter son mot d'état");
  if ((await tk.locator(".task-controls").count()) !== 0) throw new StepError("Arrête/Guide ne doivent plus être dans la bulle (barre du fil)");
  const bar = page.locator("[data-task-bar]");
  await until(page, "barre de tâche", () => !!document.querySelector("[data-task-bar]"));
  // Sans tour en cours le Guide n'est pas proposé (le noyau répondrait 409 no_task) : on dit d'envoyer un message normal ; Arrête reste là.
  if (!(await bar.locator("[data-task-no-turn]").count())) throw new StepError("sans tour en cours, la barre doit proposer un message normal");
  if ((await bar.locator(".task-controls input").count()) !== 0) throw new StepError("le champ de consigne ne doit pas s'ouvrir sans tour en cours");
  await post(page, s.base, "/v1/dev/remote-turn", { ...where, text: "tâche en cours", hold_ms: 120000 });
  await until(page, "un tour tourne : le champ de consigne s'ouvre", () => !!document.querySelector("[data-task-bar] .task-controls input"));
  if ((await bar.locator(".task-controls button").count()) !== 2) throw new StepError("Arrête et Guide absents de la barre pendant la tâche");
  if (!(await bar.isVisible())) throw new StepError("la barre de tâche n'est pas visible");
  await bar.locator(".task-controls input").fill("plus vite");
  await bar.locator(".task-controls button[type=submit]").click();
  await until(page, "consigne envoyée", () => /Instruction sent|Consigne envoyée/.test(document.querySelector("[data-task-bar]")?.textContent ?? ""));
  await noOverflow(page, "bulle tâche");
  await shot(page, `${dev}-task`);
  await page.evaluate(async ({ base, where, id }) => { await fetch(`${base}/v1/dev/task`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...where, bubble_id: id, status: "done", revision: 2, steps: [{ label: "Lire la fenêtre", state: "done" }] }) }); }, { base: s.base, where, id: taskMade.bubble_id });
  await until(page, "tâche finie : plus de barre", () => !document.querySelector("[data-task-bar]"));
  // La task fermée RESTE dans le fil, repliée (état final · dernière étape) ; dépliée : étapes, sans Arrête/Guide.
  await until(page, "la task fermée reste dans le fil", () => !!document.querySelector('[aria-label*="Ranger le bureau"], article.k-task'));
  const keptTog = page.locator("article.k-task").filter({ hasText: "Ranger le bureau" }).locator('button[aria-label="Déployer la bulle"], button[aria-label="Expand the bubble"]');
  const keptChip = page.locator('button.bubble-chip[aria-label*="Ranger le bureau"]');
  const keptArticle = page.locator("article.k-task").filter({ hasText: "Ranger le bureau" });
  if ((await keptTog.count()) + (await keptChip.count()) + (await keptArticle.count()) === 0) throw new StepError("la task fermée a disparu du fil");
  if (await keptChip.count()) await keptChip.first().click();
  else if (await keptTog.count()) await keptTog.first().click();
  await until(page, "task fermée dépliée avec ses étapes", () => [...document.querySelectorAll("[data-task]")].some((e) => /Lire la fenêtre/.test(e.textContent ?? "")));
  if ((await page.locator("[data-task-bar]").count()) !== 0) throw new StepError("une task fermée ne doit pas réafficher la barre Arrête/Guide");
  // Après rechargement : la task fermée est relue (include_closed), toujours là, toujours sans barre.
  await page.reload();
  await until(page, "la task fermée est relue après rechargement", () => !!document.querySelector('[aria-label*="Ranger le bureau"], article.k-task'));
  if ((await page.locator("[data-task-bar]").count()) !== 0) throw new StepError("la barre Arrête/Guide réapparaît après rechargement");
  // Tâche de l'Atelier (source atelier) : notice du noyau en tête, domaines de l'essai, code en direct en TEXTE (flux task.code), étiquette « pas encore contrôlé ».
  const atelierTask = JSON.parse(await page.evaluate(async ({ base, where }) => (await fetch(`${base}/v1/dev/task`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...where, task_id: "tk_atelier01", source: "atelier", title: "Veille prix Pixel", notice: "Domaine ajouté par Nokker : galaxus.ch (tu ne l'as pas mentionné).", notice_en: "Domain added by Nokker: galaxus.ch (you did not mention it).", steps: [{ op: "atelier.write", label: "Écrire le script", label_en: "Write the script", state: "done" }, { op: "atelier.try", label: "Essai du script : Veille prix Pixel", label_en: "Try the script : Veille prix Pixel", detail: "parle à www.digitec.ch, galaxus.ch", state: "running" }], code: [{ attempt: 1, text: "# ── main.py ──\n<img src=x onerror=alert(1)>\n" }] }) })).text(), { base: s.base, where }));
  await until(page, "bulle de l'Atelier", () => !!document.querySelector("article.k-task [data-task-notice], article.k-task"));
  const atTog = page.locator("article.k-task").filter({ hasText: "Veille prix Pixel" }).locator('button[aria-label="Déployer la bulle"], button[aria-label="Expand the bubble"]');
  await page.waitForTimeout(400);
  if (await atTog.count()) await atTog.first().click({ timeout: 8000 }).catch(() => undefined);
  await until(page, "notice et code de l'Atelier", () => !!document.querySelector("[data-task-notice]") && !!document.querySelector("[data-task-code-text]"));
  const at = page.locator("[data-task]").filter({ has: page.locator("[data-task-notice]") }).first();
  const atTxt = await at.innerText();
  // La langue de l'interface choisit entre le français du noyau et sa version anglaise (label_en, notice_en).
  const wantEn = dev.includes("-en");
  if (!(wantEn ? /Domain added by Nokker/ : /Domaine ajouté par Nokker/).test(atTxt)) throw new StepError(`notice absente ou pas dans la langue de l'interface : « ${atTxt} »`);
  if (!(wantEn ? /Try the script/ : /Essai du script/).test(atTxt)) throw new StepError(`libellé d'étape pas dans la langue de l'interface : « ${atTxt} »`);
  if (!/digitec\.ch/.test(atTxt)) throw new StepError("les domaines de l'essai ne sont pas montrés avant le lancement");
  if (!(await at.locator("[data-task-code-text]").innerText()).includes("<img src=x onerror=alert(1)>")) throw new StepError("le code n'est pas affiché tel quel (texte)");
  if ((await at.locator("[data-task-code] img, [data-task-code] script, [data-task-code] a").count()) !== 0) throw new StepError("le code a créé un élément");
  if (!(await at.locator("[data-task-code-writing]").count())) throw new StepError("l'étiquette « pas encore contrôlé » manque pendant l'écriture");
  await noOverflow(page, "bulle de l'Atelier");
  await shot(page, `${dev}-atelier-task`);
  await page.evaluate(async ({ base, where, id }) => { await fetch(`${base}/v1/dev/task`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...where, task_id: "tk_atelier01", source: "atelier", title: "Veille prix Pixel", bubble_id: id, status: "running", revision: 2, guides_dropped: ["relance dans une heure <b>vite</b>"], steps: [{ op: "atelier.try", label: "Essai", state: "done" }], code: [{ attempt: 1, text: "print(1)\n", live: true, note: "en cours d'écriture, pas encore contrôlé" }, { attempt: 1, text: "", done: true, status: "accepted", draft_id: "ad_0000000000000001", note: "brouillon accepté par le contrôle, pas encore essayé" }] }) }); }, { base: s.base, where, id: atelierTask.bubble_id });
  await until(page, "statut accepted et note du noyau à la fin de la tentative", () => !!document.querySelector('[data-task-code-status="accepted"]') && /brouillon accepté par le contrôle, pas encore essayé/.test(document.querySelector("[data-task-code-note]")?.textContent ?? ""));
  if (/vérifié/i.test(await page.locator("[data-task-code]").first().innerText())) throw new StepError("« vérifié » ne doit jamais apparaître pour un brouillon accepté");
  // Consigne non prise (guides_dropped) : phrase du noyau + texte brut, jamais interprété.
  await until(page, "consigne non prise en compte", () => !!document.querySelector("[data-task-dropped]"));
  const drop = page.locator("[data-task-dropped]").first();
  if (!/Consigne non prise en compte|Instruction not taken into account/.test(await drop.innerText())) throw new StepError("phrase « consigne non prise en compte » absente");
  if (!(await drop.innerText()).includes("<b>vite</b>")) throw new StepError("le texte de la consigne n'est pas affiché tel quel");
  if ((await drop.locator("b").count()) !== 0) throw new StepError("la consigne a créé un élément <b>");

  // Carte d'installation de l'Atelier (`atelier_install`) : lisible, horaire en clair, domaines, « voir le code » en TEXTE.
  await post(page, s.base, "/v1/dev/atelier-install", where);
  await until(page, "carte d'installation", () => !!document.querySelector("article.k-approval, article.k-atelier_install, [data-atelier-card]"));
  const aTog = page.locator('article.k-approval button[aria-label="Déployer la bulle"], article.k-approval button[aria-label="Expand the bubble"]');
  await page.waitForTimeout(400);
  if (await aTog.count()) await aTog.first().click();
  await until(page, "carte d'installation visible", () => !!document.querySelector("[data-atelier-card]"));
  const ac = page.locator("[data-atelier-card]").first();
  const acTxt = await ac.innerText();
  if (!/Veille prix Pixel/.test(acTxt) || !/digitec\.ch/.test(acTxt)) throw new StepError(`carte d'installation incomplète : « ${acTxt} »`);
  if (!/chaque jour à 08:00|every day at 08:00/.test(acTxt)) throw new StepError(`horaire pas en clair : « ${acTxt} »`);
  // L'avertissement du noyau (réparation à droits constants) est lu dans la langue de l'interface : en anglais, notice_en AVANT d'approuver.
  const notice = await ac.locator("[data-atelier-notice]").innerText();
  if (!(dev.includes("-en") ? /If this script breaks/ : /Si ce script tombe en panne/).test(notice)) throw new StepError(`avertissement de la carte pas dans la langue de l'interface : « ${notice} »`);
  await noOverflow(page, "carte d'installation");
  await ac.locator("[data-view-code]").click();
  await until(page, "code affiché", () => !!document.querySelector("[data-code-files]") || !!document.querySelector("[data-atelier-card] [role=alert]"));
  if (await page.locator("[data-code-files]").count()) {
    const codeTxt = await page.locator("[data-code-files]").first().innerText();
    if (!codeTxt.includes("<img src=x onerror=alert(1)>")) throw new StepError("le code n'est pas affiché tel quel (texte)");
    if ((await page.locator("[data-code-files] img, [data-code-files] script, [data-code-files] a").count()) !== 0) throw new StepError("le code a créé un élément (img/script/lien)");
  }
  await shot(page, `${dev}-atelier-card`);
  // Scripts planifiés de l'Atelier : visibles en mode local seulement (jeton local fixe du mock), pastille « à approuver », actions.
  await post(page, s.base, "/v1/dev/atelier-scripts", {});
  await page.goto(`${s.base}/#token=local-dev-token`);
  await page.reload();
  await until(page, "vue Scripts dans la navigation", () => !!document.querySelector('[data-view="scripts"]'));
  await page.locator('[data-view="scripts"]').first().evaluate((el) => el.click());
  await until(page, "liste des scripts", () => document.querySelectorAll("[data-atelier-script]").length === 2);
  const list = page.locator("[data-atelier-scripts]");
  const lt = await list.innerText();
  if (!/Veille prix Pixel/.test(lt) || !/Veille météo/.test(lt)) throw new StepError(`scripts absents : « ${lt} »`);
  if ((await page.locator("[data-script-pending]").count()) !== 1) throw new StepError("la réparation à approuver n'est pas signalée");
  if ((await list.locator("img, script").count()) !== 0) throw new StepError("une valeur de page a créé un élément");
  await noOverflow(page, "liste des scripts");
  const first = page.locator("[data-atelier-script]").first();
  await page.locator("[data-script-open-card]").first().click();
  await until(page, "la carte d'installation en attente s'ouvre depuis le script", () => !!document.querySelector("[data-script-card] [data-atelier-card]"));
  await first.getByRole("button", { name: /^(Pause)$/ }).click();
  await until(page, "script en pause", () => document.querySelector("[data-atelier-script] [data-script-state-chip]")?.textContent?.trim() === (document.documentElement.lang.startsWith("fr") ? "en pause" : "paused"));
  await first.getByRole("button", { name: /Retirer|Remove/ }).click();
  await until(page, "confirmation du retrait", () => !!document.querySelector("[data-script-confirm]"));
  await shot(page, `${dev}-scripts`);
}

const JOURNEYS = [["take-over", takeOver, true]];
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

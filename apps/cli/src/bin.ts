#!/usr/bin/env node
import { closeOpenSession } from "./closesession.js";
import React from "react";
import { render } from "ink";
import { App } from "./ui/App.js";
import { CLI_VERSION } from "./version.js";
import { parseArgs, type ParsedArgs } from "./cli-args.js";
import { NokkerClient } from "@nokker-apps/sdk";
import { BRAND } from "@nokker-apps/brand";
import { connect, defaultUser, isLocalServer, readLocalToken } from "./auth.js";
import { runOpen, runSessions } from "./access.js";
import { cliLog } from "./log.js";
import { runPrint } from "./headless.js";
import { formatChecks, runDoctor } from "./doctor.js";
import { readLokkal, resolveServer } from "./lokkal.js";
import { runLogs } from "./logs.js";
import { runUpdate } from "./update.js";
import { runBackup } from "./backup.js";
import { runSites } from "./sites.js";
import { runImport } from "./import.js";
import { runAcp } from "./acp/run.js";
import { parseLang, requestLanguage, setLang, t } from "./i18n/index.js";
import { fileLastThreadStore } from "./lastthread.js";

// `--lang` d'abord : les erreurs d'usage sont déjà dans la bonne langue.
const argv = process.argv.slice(2);
const langArg = parseLang(argv[argv.indexOf("--lang") + 1] ?? undefined);
if (argv.includes("--lang") && langArg) setLang(langArg, true);
const args = parseArgs(argv);
// --server > NOKKER_SERVER_URL > api_url de lokkal.json > http://127.0.0.1:8742
const resolvedServer = resolveServer(args);
args.serverUrl = resolvedServer.url;

if (args.error) {
  process.stderr.write(`${args.error}\n`);
  process.exit(2);
} else if (args.help) {
  printHelp();
  process.exit(0);
} else if (args.version) {
  process.stdout.write(`${CLI_VERSION}\n`);
  process.exit(0);
} else if (args.command) {
  void runSubcommand(args).then(
    (code) => process.exit(code),
    (err) => {
      // Jamais de trace de pile pour l'utilisateur : le détail va dans cli.log.
      cliLog("error", `subcommand ${args.command}: ${String(err)}`);
      process.stderr.write(`${t("Error: {0}", err instanceof Error ? err.message : String(err))}\n`);
      process.exit(1);
    },
  );
} else if (args.print !== null) {
  // Mode non interactif (scripts/CI) : `nokker -p "question"` imprime la réponse et sort — pas d'Ink.
  void runNonInteractive(args).then((code) => process.exit(code));
} else if (!process.stdin.isTTY || !process.stdout.isTTY) {
  // Ink exige un terminal (mode brut) : sans TTY, jamais de TUI ni de trace de pile.
  process.stderr.write(`${t("interactive mode needs a terminal; use nokker -p \"…\"")}\n`);
  process.exit(2);
} else {
  const { waitUntilExit, unmount } = render(
    React.createElement(App, { baseUrl: args.serverUrl, sound: args.sound, cwd: process.cwd() }),
    // Ctrl+C est traité par l'écran (refus d'une carte, fermeture de la session de code, puis sortie) : Ink ne doit pas
    // sortir seul avant.
    { exitOnCtrlC: false },
  );

  process.on("SIGINT", () => {
    unmount();
    void closeOpenSession().finally(() => process.exit(0));
  });

  waitUntilExit().then(() => {
    process.exit(0);
  });
}

async function runSubcommand(opts: ParsedArgs): Promise<number> {
  if (opts.command === "doctor") {
    const { checks, code } = await runDoctor({ serverUrl: opts.serverUrl, serverSource: resolvedServer.source, fix: opts.fix });
    process.stdout.write(`${formatChecks(checks)}\n`);
    return code;
  }
  if (opts.command === "acp") {
    // Agent Client Protocol sur stdio (Zed, JetBrains, Neovim…) : stdout ne porte que le protocole.
    return runAcp(opts.serverUrl);
  }
  if (opts.command === "logs") {
    return runLogs({ follow: opts.follow, lines: opts.lines, since: opts.since, component: opts.component });
  }
  if (opts.command === "backup" || opts.command === "restore") {
    return runBackup({
      action: opts.command === "restore" ? "restore" : opts.backupList ? "list" : "backup",
      to: opts.to, keep: opts.keep, encrypt: opts.encrypt, yes: opts.yes, source: opts.source,
    });
  }
  if (opts.command === "open" || opts.command === "sessions") {
    // Accès web SANS jeton dans l'URL : un code d'ouverture à usage unique (60 s) ; le jeton local ne sort jamais.
    if (!isLocalServer(opts.serverUrl)) {
      process.stderr.write(`${t("Error: {0}", t("open and sessions only work against this machine's own Nokker (--server is not local)"))}\n`);
      return 1;
    }
    const local = await readLocalToken();
    if (!local) {
      process.stderr.write(`${t("Error: {0}", t("no local key found here: run this on the machine that runs Nokker (nokker doctor)"))}\n`);
      return 1;
    }
    const client = new NokkerClient({ baseUrl: opts.serverUrl, token: local, userAgent: BRAND.userAgent, surface: "cli", language: () => requestLanguage() });
    const lk = readLokkal();
    const io = { out: (s: string) => void process.stdout.write(s), err: (s: string) => void process.stderr.write(s) };
    return opts.command === "open" ? runOpen(client, lk.status === "ok" ? lk.config.web_url : null, opts.positional[0], io, { codeOnly: opts.codeOnly }) : runSessions(client, opts.positional, io);
  }
  if (opts.command === "sites" && opts.sitesAction) {
    return runSites({ action: opts.sitesAction });
  }
  if (opts.command === "import" && opts.importSource) {
    return runImport({ source: opts.importSource, project: opts.project, apply: opts.apply, yes: opts.yes });
  }
  return runUpdate({ serverUrl: opts.serverUrl, check: opts.check, version: opts.targetVersion });
}

function printHelp(): void {
  const b = BRAND.cliBin;
  const rows: Array<[string, string]> = [
    ["", t("code session in the current folder (resumes this folder's thread)")],
    ['-p "request"', t("one turn in the current folder, answer on stdout (scripts/CI); any effect without a rule is REJECTED (unattended mode)")],
    ['-p "request" --json', t("same, JSON output {reply, thread_id, cwd, pending_approvals, refused, cancelled, error, exit_code, cost}")],
    ["doctor [--fix]", t("checks: docker, compose, server, authentication, version, git")],
    ["logs [-f] [-n N] [--since 1h|30m|2d] [--component core|cli]", ""],
    ["update [--check] [--version X.Y.Z]", t("update the core with the installer of the target release (sha256 checked, cosign signature if installed), then the client; --check compares versions")],
    ["backup [--to <dir|s3://…>] [--keep N] [--encrypt]", t("full backup of the install (databases, .env, config, state, vault); encryption required for S3, passphrase asked without echo")],
    ["backup list [--to <dir|s3://…>]", t("list the backups")],
    ["restore <file|s3://…> [--yes]", t("replace the data of the install with a backup (asks for confirmation without --yes)")],
    ["open [/setup|path]", t("print a link that opens the web app of this machine: it carries a one-time code (60 s), never the local key")],
    ["open --code", t("print only a one-time code (60 s) to paste on the key page of another device, instead of a link")],
    ["sessions [revoke <id>]", t("list the browsers that hold access to this machine (when created, last used), or revoke one")],
    ["sites enable", t("turn on connected sites: fetch the sites browser image, verify its signature, start it (machine linked to a nokker.ai account)")],
    ["sites update", t("fetch and verify the sites browser image again (nokker update also does it)")],
    ["import <claude-code|cursor|openclaw|…> [--project <dir>] [--apply] [--yes]", t("take over another agent's install: the kernel lists what it reads, those paths are mounted read-only (never credentials or identity files) into a one-off container; dry run, then --apply writes after confirmation; --project (claude-code, cursor) also reads a repository. Not followed: a custom home folder of a compatible agent, an OpenClaw agents.defaults.workspace outside ~/.openclaw")],
    ["acp", t("ACP agent on stdio for an editor (Zed, JetBrains, Neovim…): session of the editor's folder")],
    ["--server <url>", t("server (default {0}, or $NOKKER_SERVER_URL)", args.serverUrl)],
    ["--lang en|fr", t("interface language (default: NOKKER_LANG, LC_ALL, LC_MESSAGES, LANG; English otherwise)")],
    ["--sound", t("terminal bell (BEL) on every bubble — off by default")],
    ["--help", t("this help")],
    ["--version", t("print the client version")],
  ];
  const lines = rows.map(([c, d]) => {
    const cmd = `  ${b}${c ? ` ${c}` : ""}`;
    return d ? (cmd.length < 38 ? `${cmd.padEnd(38)}${d}` : `${cmd}\n${" ".repeat(38)}${d}`) : cmd;
  });
  // eslint-disable-next-line no-console
  console.log(`${BRAND.productName} — ${b}

${t("Usage:")}
${lines.join("\n")}

${t("-p exit codes: 0 done, 3 an effect was refused, 4 the turn failed, 130 cancelled, 1 client error (error wins over cancelled, cancelled over refused).")}

${t("In a session, /help lists the commands (/sessions, /thread, /diff, /checkpoints, /rollback, /skills, /plan, /agents, /memory, /cost, /model, /cancel, /approvals…). Esc cancels the turn in progress. A strong card is decided locally once only; from the web or the gateway, on the phone.")}
`);
}

/** Un tour dans le dossier courant, sans terminal interactif. */
async function runNonInteractive(opts: ParsedArgs): Promise<number> {
  try {
    // `nokker -p` : client non interactif, ses fils sont des « automates » (X-Nokker-Client: cli-run) ; la CLI interactive n'envoie PAS cette étiquette.
    const client = new NokkerClient({ baseUrl: opts.serverUrl, userAgent: BRAND.userAgent, surface: "cli", clientLabel: "cli-run", language: () => requestLanguage() });
    const name = `cli-${process.platform}-batch`;
    const conn = await connect(client, opts.serverUrl, name, {
      user: defaultUser(),
      ...(process.env.NOKKER_TOTP ? { totp: process.env.NOKKER_TOTP } : {}),
      onPending: (d) => process.stderr.write(`${t("Device waiting for confirmation — code {0}. Confirm it on the host (or NOKKER_TOTP).", d.code)}\n`),
    });
    const lk = conn.mode === "local" ? readLokkal() : null;
    const wsl = { platform: process.platform, wslDistro: lk?.status === "ok" ? (lk.config.wsl_distro ?? null) : null };
    const res = await runPrint(opts.print ?? "", client, conn, process.cwd(), fileLastThreadStore(opts.serverUrl), wsl);

    if (res.notice && !opts.json) process.stderr.write(`${res.notice}\n`); // en JSON : le champ `notice`
    if (res.turn_notice && !opts.json) process.stderr.write(`${res.turn_notice}\n`); // ligne d'état du noyau ; en JSON : `turn_notice`
    if (opts.json) {
      process.stdout.write(`${JSON.stringify(res)}\n`);
    } else {
      process.stdout.write(`${res.reply}\n`);
      for (const r of res.refused) {
        process.stderr.write(`${t("Rejected (no rule): {0} {1} [{2}]", r.tool, r.target, r.effect ?? "?")}\n`);
      }
      if (res.pending_approvals.length) {
        process.stderr.write(`${t("({0} approval(s) pending on this thread — decide them from an interactive session or another client.)", res.pending_approvals.length)}\n`);
      }
      if (res.error) process.stderr.write(`${t("Turn failed ({0}): {1}", res.error.code, res.error.message)}\n`);
      else if (res.cancelled) process.stderr.write(`${t("Turn cancelled.")}\n`);
    }
    return res.exit_code;
  } catch (err) {
    cliLog("error", `-p : ${String(err)}`);
    if (opts.json) {
      process.stdout.write(`${JSON.stringify({ error: String(err), exit_code: 1, refused: [] })}\n`);
    } else {
      process.stderr.write(`${t("Error: {0}", String(err))}\n`);
    }
    return 1;
  }
}

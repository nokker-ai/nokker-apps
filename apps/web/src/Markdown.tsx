/**
 * Rendu markdown minimal — même doctrine que `apps/cli/src/ui/Markdown.tsx` (pas de dépendance
 * lourde type `marked`+`highlight.js`) : composants React construits directement (jamais de
 * `dangerouslySetInnerHTML`, donc pas de risque d'injection même si le texte vient du modèle).
 */
import React, { useEffect, useState } from "react";
import { MaskedText } from "./components/redaction.js";
import { tr } from "./i18n/index.js";
import { GuardedLink } from "./GuardedLink.js";

interface Segment {
  text: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
  /** Lien `[texte](adresse)` : http, https ou mailto seulement. */
  href?: string;
  /** Identité du lien (position de fin dans la ligne) : les morceaux d'un même lien se regroupent pour le garde. */
  linkId?: number;
  /** Le texte écrit du lien (avant mise en forme), pour savoir s'il EST l'adresse. */
  linkText?: string;
}

/** Seuls http, https et mailto deviennent un lien (jamais javascript:, data: ni une adresse relative). */
const LINK_SCHEME = /^(?:https?:\/\/|mailto:)/i;

/** Lien `[texte](adresse)` qui commence en `i`, ou `null`. Comme CommonMark : crochets ÉQUILIBRÉS dans le texte (`[[1]](…)`,
 * `[Votation [résultats]](…)`), parenthèses équilibrées dans l'adresse (Wikipédia : `…/Loi_(Suisse)`), adresse entre chevrons
 * `<…>` et titre `"…"` acceptés. */
function linkAt(s: string, i: number): { text: string; href: string; end: number } | null {
  if (s[i] !== "[") return null;
  let depth = 0;
  let j = i;
  for (; j < s.length; j++) {
    const c = s[j];
    if (c === "\\") j += 1;
    else if (c === "[") depth += 1;
    else if (c === "]" && --depth === 0) break;
  }
  if (j >= s.length || s[j + 1] !== "(") return null;
  const text = s.slice(i + 1, j);
  let k = j + 2;
  let href: string;
  if (s[k] === "<") {
    const close = s.indexOf(">", k);
    if (close < 0) return null;
    href = s.slice(k + 1, close);
    k = close + 1;
  } else {
    const from = k;
    let paren = 0;
    for (; k < s.length; k++) {
      const c = s[k]!;
      if (/\s/.test(c)) break;
      if (c === "(") paren += 1;
      else if (c === ")" && paren-- === 0) break;
    }
    href = s.slice(from, k);
  }
  const tail = /^(?:\s+"[^"]*")?\s*\)/.exec(s.slice(k));
  if (!tail || !text.trim() || /\s/.test(href) || !LINK_SCHEME.test(href)) return null;
  return { text, href, end: k + tail[0].length };
}

/** Gras, italique, code, ancrés à la position courante (drapeau `y`). */
const EMPHASIS = /\*\*([^*](?:[\s\S]*?[^*])?)\*\*|\*([^*]+)\*|`([^`]+)`/y;

function parseInline(line: string): Segment[] {
  const segments: Segment[] = [];
  let plain = "";
  const flush = (): void => {
    if (plain) segments.push({ text: plain });
    plain = "";
  };
  let i = 0;
  while (i < line.length) {
    // Un lien d'abord : son texte peut contenir des astérisques ou des soulignés qui ne sont pas du gras ; le gras ou
    // l'italique qui ENTOURE un lien est lu ensuite, et son contenu repasse ici (le lien y reste un lien).
    const link = line[i] === "[" ? linkAt(line, i) : null;
    if (link) {
      flush();
      for (const seg of parseInline(link.text)) segments.push({ ...seg, href: link.href, linkText: link.text, linkId: link.end });
      i = link.end;
      continue;
    }
    EMPHASIS.lastIndex = i;
    const m = line[i] === "*" || line[i] === "`" ? EMPHASIS.exec(line) : null;
    if (m) {
      flush();
      if (m[1] !== undefined) for (const seg of parseInline(m[1])) segments.push({ ...seg, bold: true });
      else if (m[2] !== undefined) for (const seg of parseInline(m[2])) segments.push({ ...seg, italic: true });
      else segments.push({ text: m[3]!, code: true });
      i += m[0].length;
      continue;
    }
    plain += line[i];
    i += 1;
  }
  flush();
  return segments;
}

function renderSegment(s: Segment, i: number, wrapLink: boolean): React.ReactNode {
  // P9b : les marqueurs ⟦CODE-n⟧ passent par MaskedText (démasqués s'ils viennent de cet appareil, sinon en puce).
  let node: React.ReactNode = <MaskedText text={s.text} />;
  if (s.code) node = <code>{node}</code>;
  if (wrapLink && s.href && !s.href.includes("\u27E6")) node = <a href={s.href} target="_blank" rel="noopener noreferrer">{node}</a>;
  if (s.italic) node = <em>{node}</em>;
  if (s.bold) node = <strong>{node}</strong>;
  return <React.Fragment key={i}>{node}</React.Fragment>;
}

function renderSegments(segs: Segment[]): React.ReactNode {
  const out: React.ReactNode[] = [];
  for (let i = 0; i < segs.length; ) {
    const s = segs[i]!;
    // Un lien (ses morceaux gras, italique, code regroupés) passe par le garde : texte ≠ adresse → nom du site et confirmation.
    // Un marqueur masqué (⟦…⟧) dans l'adresse : pas de lien (l'adresse démasquée ne doit pas sortir de l'appareil).
    if (s.href && s.linkId !== undefined && !s.href.includes("\u27E6")) {
      let k = i;
      while (k < segs.length && segs[k]!.linkId === s.linkId) k++;
      const parts = segs.slice(i, k);
      out.push(
        <GuardedLink key={i} href={s.href} text={s.linkText ?? parts.map((x) => x.text).join("")}>
          {parts.map((x, n) => renderSegment({ ...x, href: undefined }, n, false))}
        </GuardedLink>,
      );
      i = k;
      continue;
    }
    out.push(renderSegment(s, i, true));
    i++;
  }
  return out;
}

/** Cellules d'une ligne de tableau GFM (`| a | b |`, barres de bord facultatives). */
function tableCells(line: string): string[] {
  let l = line.trim();
  if (l.startsWith("|")) l = l.slice(1);
  if (l.endsWith("|")) l = l.slice(0, -1);
  return l.split("|").map((c) => c.trim());
}

const TABLE_RULE = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/;
const isTableRow = (line: string): boolean => line.includes("|") && line.trim() !== "";

function useNarrow(): boolean {
  const q = "(max-width: 760px)";
  const get = (): boolean => {
    try {
      return window.matchMedia(q).matches;
    } catch {
      return false;
    }
  };
  const [m, setM] = useState(get);
  useEffect(() => {
    let mq: MediaQueryList;
    try {
      mq = window.matchMedia(q);
    } catch {
      return;
    }
    const on = (): void => setM(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return m;
}

/** Bloc de code. Sur téléphone il REVIENT À LA LIGNE (un défilement horizontal y est illisible), avec « Sans retour à la ligne » pour qui
 * veut défiler et « Copier » ; sur ordinateur, comme avant : le bloc défile, sans boutons. */
function CodeBlock({ code }: { code: string }): React.ReactElement {
  const narrow = useNarrow();
  const [wrap, setWrap] = useState<boolean | null>(null); // null : le défaut (retour à la ligne sur téléphone)
  const wrapped = narrow && (wrap ?? true);
  const [copied, setCopied] = useState(false);
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* presse-papiers refusé : le texte reste sélectionnable */
    }
  };
  return (
    <div className={`md-code${wrapped ? " wrapped" : ""}`} data-code-block>
      <pre>
        <code>{code}</code>
      </pre>
      {narrow ? (
        <div className="md-code-bar">
          <button type="button" className="md-code-btn" aria-pressed={!wrapped} data-code-nowrap onClick={() => setWrap(!wrapped)}>
            {wrapped ? tr("No line wrap") : tr("Line wrap")}
          </button>
          <button type="button" className="md-code-btn" data-code-copy onClick={() => void copy()}>
            {copied ? tr("Copied") : tr("Copy")}
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function Markdown({ text }: { text: string }): React.ReactElement {
  const lines = text.split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i] ?? "";
    const fence = line.match(/^```(\w*)\s*$/);
    if (fence) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !/^```\s*$/.test(lines[i] ?? "")) {
        codeLines.push(lines[i] ?? "");
        i += 1;
      }
      i += 1;
      blocks.push(<CodeBlock key={key++} code={codeLines.join("\n")} />);
      continue;
    }
    // Tableau GFM : en-tête, ligne de tirets, puis les lignes qui contiennent une barre. Il défile dans sa boîte au
    // lieu d'élargir le message (téléphone).
    if (isTableRow(line) && TABLE_RULE.test(lines[i + 1] ?? "")) {
      const head = tableCells(line);
      const align = tableCells(lines[i + 1] ?? "").map((c) => (c.endsWith(":") ? (c.startsWith(":") ? "center" : "right") : undefined));
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && isTableRow(lines[i] ?? "")) {
        rows.push(tableCells(lines[i] ?? ""));
        i += 1;
      }
      blocks.push(
        <div key={key++} className="md-table">
          <table>
            <thead>
              <tr>
                {head.map((c, j) => (
                  <th key={j} style={align[j] ? { textAlign: align[j] } : undefined}>
                    {renderSegments(parseInline(c))}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, n) => (
                <tr key={n}>
                  {head.map((_, j) => (
                    <td key={j} style={align[j] ? { textAlign: align[j] } : undefined}>
                      {renderSegments(parseInline(r[j] ?? ""))}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    // Règle horizontale (« --- », « *** », « ___ ») : un trait, pas trois tirets.
    if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(line)) {
      blocks.push(<hr key={key++} className="md-rule" />);
      i += 1;
      continue;
    }
    const header = line.match(/^(#{1,6})\s+(.*)$/);
    if (header) {
      blocks.push(<p key={key++} style={{ fontWeight: 700 }}>{renderSegments(parseInline(header[2] ?? ""))}</p>);
      i += 1;
      continue;
    }
    const list = line.match(/^(\s*)[-*]\s+(.*)$/);
    if (list) {
      blocks.push(<div key={key++}>• {renderSegments(parseInline(list[2] ?? ""))}</div>);
      i += 1;
      continue;
    }
    if (line.trim() === "") {
      blocks.push(<div key={key++} style={{ height: 6 }} />);
      i += 1;
      continue;
    }
    blocks.push(<div key={key++}>{renderSegments(parseInline(line))}</div>);
    i += 1;
  }

  return <>{blocks}</>;
}

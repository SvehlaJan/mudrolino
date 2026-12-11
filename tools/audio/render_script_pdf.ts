#!/usr/bin/env npx tsx
/**
 * Renders generated recording scripts (`tools/audio/sessions/<locale>-script.md`)
 * into clean, print-ready A4 PDFs using Playwright Chromium.
 *
 *   npm run audio:pdf                 # renders every generated <locale>-script.md
 *   npm run audio:pdf -- --locale sk  # one locale only
 *
 * Output:
 *   tools/audio/sessions/sk-script.pdf
 *   tools/audio/sessions/cs-script.pdf
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { SUPPORTED_LOCALES } from '../../src/shared/i18n.ts';

interface ScriptItem {
  index: number;
  label: string;
  hint?: string;
}

interface ScriptTake {
  name: string;
  title: string;
  count: number;
  savePath: string;
  items: ScriptItem[];
}

interface ParsedScript {
  locale: string;
  heading: string;
  scopeNote?: string;
  instructions: string[];
  takes: ScriptTake[];
}

const toolDirectory = fileURLToPath(new URL('.', import.meta.url));
const sessionDirectory = join(toolDirectory, 'sessions');

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderInlineMarkdown(text: string): string {
  let out = escapeHtml(text);
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/_\(([^)]+)\)_/g, '<em>($1)</em>');
  return out;
}

function cleanCategoryTitle(raw: string, locale: string): string {
  // Collapse bilingual titles like "Frázy / Fráze (1/3)" into the matching locale label.
  const match = /^([^(/]+?)\s*\/\s*([^(]+?)(\s*\(\d+\/\d+\))?$/.exec(raw.trim());
  if (!match) return raw.trim();
  const chosen = locale === 'cs' ? match[2].trim() : match[1].trim();
  return `${chosen}${match[3] ?? ''}`;
}

function parseRecordingScript(locale: string, markdown: string): ParsedScript {
  const lines = markdown.split(/\r?\n/);
  let heading = `Nahrávanie — ${locale.toUpperCase()}`;
  let scopeNote: string | undefined;
  const instructions: string[] = [];
  const takes: ScriptTake[] = [];

  let section: 'header' | 'instructions' | 'checklist' | 'take' = 'header';
  let currentTake: ScriptTake | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('# ')) {
      heading = line.slice(2).trim();
      continue;
    }
    if (line.startsWith('> ') && section === 'header') {
      scopeNote = line.slice(2).trim();
      continue;
    }
    if (line === '## Ako nahrávať') {
      section = 'instructions';
      continue;
    }
    if (line === '## Zoznam blokov') {
      section = 'checklist';
      continue;
    }
    if (line.startsWith('## ')) {
      const takeMatch = /^##\s+([a-z]{2,3}-\d{2}-[^\s]+)\s+—\s+(.+?)\s+\((\d+)\)$/.exec(line);
      if (takeMatch) {
        currentTake = {
          name: takeMatch[1],
          title: cleanCategoryTitle(takeMatch[2], locale),
          count: Number(takeMatch[3]),
          savePath: `tools/audio/inbox/${takeMatch[1]}.m4a`,
          items: [],
        };
        takes.push(currentTake);
        section = 'take';
      }
      continue;
    }

    if (section === 'instructions' && line.startsWith('- ')) {
      instructions.push(line.slice(2).trim());
      continue;
    }

    if (section === 'take' && currentTake) {
      const saveMatch = /^Uložiť ako:\s*`([^`]+)`/.exec(line);
      if (saveMatch) {
        currentTake.savePath = saveMatch[1];
        continue;
      }
      const itemMatch = /^(\d+)\.\s+\*\*(.+?)\*\*(?:\s+_\((.+)\)_)?$/.exec(line);
      if (itemMatch) {
        currentTake.items.push({
          index: Number(itemMatch[1]),
          label: itemMatch[2],
          ...(itemMatch[3] ? { hint: itemMatch[3] } : {}),
        });
      }
    }
  }

  return { locale, heading, scopeNote, instructions, takes };
}

function renderHtml(script: ParsedScript): string {
  const totalClips = script.takes.reduce((sum, take) => sum + take.items.length, 0);
  const localeBadge = script.locale === 'cs' ? 'CZ' : script.locale.toUpperCase();
  const isCs = script.locale === 'cs';
  const accent = isCs ? '#2563EB' : '#E11D48';
  const accentSoft = isCs ? '#EFF6FF' : '#FFF1F2';
  const accentBorder = isCs ? '#BFDBFE' : '#FECDD3';

  const checklistRows = script.takes
    .map(
      take => `
      <div class="check-item">
        <span class="box" aria-hidden="true"></span>
        <span class="take-file">${escapeHtml(take.name)}.m4a</span>
        <span class="take-meta">${escapeHtml(take.title)}</span>
        <span class="take-count">${take.items.length}</span>
      </div>`,
    )
    .join('');

  const takeCards = script.takes
    .map(take => {
      const rows = take.items
        .map(item => {
          const hintHtml = item.hint
            ? `<span class="hint">${escapeHtml(item.hint)}</span>`
            : '';
          return `
          <tr>
            <td class="idx">${String(item.index).padStart(2, '0')}</td>
            <td class="speak">${escapeHtml(item.label)}</td>
            <td class="hint-col">${hintHtml}</td>
          </tr>`;
        })
        .join('');

      return `
      <section class="take-card">
        <header class="take-head">
          <div class="take-head-left">
            <span class="box box-lg" aria-hidden="true"></span>
            <span class="take-code">${escapeHtml(take.name)}</span>
            <span class="take-title">${escapeHtml(take.title)}</span>
          </div>
          <div class="take-head-right">
            <span class="save-as">${escapeHtml(take.savePath)}</span>
            <span class="pill">${take.items.length}</span>
          </div>
        </header>
        <table class="items-table">
          <tbody>${rows}</tbody>
        </table>
      </section>`;
    })
    .join('');

  const scopeHtml =
    script.scopeNote && !isCs
      ? `<p class="scope-note">${renderInlineMarkdown(script.scopeNote)}</p>`
      : isCs
        ? `<p class="scope-note">Rozsah: kompletná česká sada (${totalClips} klipov v ${script.takes.length} blokoch).</p>`
        : '';

  return `<!doctype html>
<html lang="${escapeHtml(script.locale)}">
<head>
  <meta charset="utf-8" />
  <title>Mudrolíno — Nahrávací skript (${localeBadge})</title>
  <style>
    @page {
      size: A4;
      margin: 12mm 13mm 14mm 13mm;
    }
    * { box-sizing: border-box; }
    body {
      font-family: 'Liberation Sans', 'DejaVu Sans', 'Noto Color Emoji', sans-serif;
      color: #1F1A17;
      margin: 0;
      font-size: 10pt;
      line-height: 1.35;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .doc-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      padding-bottom: 10px;
      border-bottom: 2px solid ${accent};
      margin-bottom: 10px;
    }
    .brand {
      font-size: 9pt;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: ${accent};
      margin: 0 0 2px;
    }
    h1 {
      margin: 0;
      font-size: 18pt;
      font-weight: 800;
      line-height: 1.15;
    }
    .summary-badge {
      background: ${accentSoft};
      border: 1px solid ${accentBorder};
      color: ${accent};
      border-radius: 10px;
      padding: 6px 12px;
      font-weight: 800;
      font-size: 10pt;
      white-space: nowrap;
      text-align: right;
    }
    .scope-note {
      margin: 0 0 10px;
      padding: 6px 10px;
      background: #F8F5F0;
      border-left: 3px solid ${accent};
      border-radius: 4px;
      font-size: 9.2pt;
      color: #4A3F39;
    }
    .tips {
      background: #FCFBF9;
      border: 1px solid #E6DFD3;
      border-radius: 10px;
      padding: 9px 12px;
      margin-bottom: 12px;
    }
    .tips h2, .checklist-wrap h2 {
      margin: 0 0 6px;
      font-size: 10pt;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #6B5D55;
    }
    .tips ul {
      margin: 0;
      padding-left: 16px;
      font-size: 9pt;
      color: #3A302B;
    }
    .tips li { margin-bottom: 3px; }
    .tips li:last-child { margin-bottom: 0; }
    code {
      font-family: 'DejaVu Sans Mono', 'Liberation Mono', monospace;
      font-size: 8.5pt;
      background: #F1ECE4;
      padding: 1px 4px;
      border-radius: 4px;
      color: #2D2622;
    }
    .checklist-wrap {
      margin-bottom: 14px;
      break-inside: avoid;
    }
    .checklist {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 4px 12px;
    }
    .check-item {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 8.8pt;
      padding: 3px 6px;
      border: 1px solid #EAE4DA;
      border-radius: 6px;
      background: #FFFFFF;
    }
    .box {
      display: inline-block;
      width: 11px;
      height: 11px;
      border: 1.5px solid #8C7D74;
      border-radius: 2.5px;
      flex: 0 0 auto;
    }
    .box-lg {
      width: 13px;
      height: 13px;
      border-color: ${accent};
    }
    .take-file {
      font-family: 'DejaVu Sans Mono', 'Liberation Mono', monospace;
      font-size: 8pt;
      font-weight: 700;
      color: #2D2622;
    }
    .take-meta {
      color: #6B5D55;
      flex: 1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .take-count {
      font-weight: 700;
      color: ${accent};
      font-variant-numeric: tabular-nums;
    }
    .take-card {
      border: 1px solid #DDD5C7;
      border-radius: 10px;
      overflow: hidden;
      margin-bottom: 9px;
      break-inside: avoid;
      page-break-inside: avoid;
      background: #FFFFFF;
    }
    .take-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      padding: 6px 11px;
      background: ${accentSoft};
      border-bottom: 1px solid ${accentBorder};
    }
    .take-head-left {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }
    .take-code {
      font-family: 'DejaVu Sans Mono', 'Liberation Mono', monospace;
      font-size: 9.5pt;
      font-weight: 700;
      color: ${accent};
    }
    .take-title {
      font-weight: 800;
      font-size: 10.5pt;
      color: #1F1A17;
    }
    .take-head-right {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
    }
    .save-as {
      font-family: 'DejaVu Sans Mono', 'Liberation Mono', monospace;
      font-size: 7.5pt;
      color: #6B5D55;
    }
    .pill {
      background: ${accent};
      color: #FFFFFF;
      font-size: 8.5pt;
      font-weight: 800;
      border-radius: 999px;
      padding: 1px 8px;
      font-variant-numeric: tabular-nums;
    }
    .items-table {
      width: 100%;
      border-collapse: collapse;
    }
    .items-table tr {
      border-top: 1px solid #F0EAE0;
    }
    .items-table tr:first-child {
      border-top: none;
    }
    .items-table tr:nth-child(even) {
      background: #FAF8F4;
    }
    .items-table td {
      padding: 3.3px 10px;
      vertical-align: baseline;
    }
    .idx {
      width: 34px;
      font-family: 'DejaVu Sans Mono', 'Liberation Mono', monospace;
      font-size: 8.8pt;
      font-weight: 700;
      color: #8C7D74;
      text-align: right;
      padding-right: 6px;
    }
    .speak {
      font-size: 11.5pt;
      font-weight: 700;
      color: #14110F;
    }
    .hint-col {
      text-align: right;
      white-space: nowrap;
      width: 1%;
    }
    .hint {
      display: inline-block;
      font-size: 8.5pt;
      font-style: italic;
      color: #6B5D55;
      background: #F3EEE6;
      padding: 1px 7px;
      border-radius: 999px;
      font-family: 'Liberation Sans', 'DejaVu Sans', 'Noto Color Emoji', sans-serif;
    }
  </style>
</head>
<body>
  <header class="doc-header">
    <div>
      <p class="brand">Mudrolíno · Hlasové nahrávky</p>
      <h1>Nahrávací skript — ${localeBadge}</h1>
    </div>
    <div class="summary-badge">
      ${totalClips} klipov · ${script.takes.length} blokov
    </div>
  </header>

  ${scopeHtml}

  <section class="tips">
    <h2>Ako nahrávať</h2>
    <ul>
      ${script.instructions.map(item => `<li>${renderInlineMarkdown(item)}</li>`).join('')}
    </ul>
  </section>

  <section class="checklist-wrap">
    <h2>Zoznam blokov</h2>
    <div class="checklist">${checklistRows}</div>
  </section>

  ${takeCards}
</body>
</html>`;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const localeIndex = args.indexOf('--locale');
  const requested = localeIndex >= 0 ? args[localeIndex + 1] : null;
  if (requested && !(SUPPORTED_LOCALES as readonly string[]).includes(requested)) {
    console.error(`Unknown locale "${requested}". Use one of: ${SUPPORTED_LOCALES.join(', ')}`);
    process.exit(2);
  }

  const locales = requested ? [requested] : [...SUPPORTED_LOCALES];
  const targets = locales
    .map(locale => ({
      locale,
      mdPath: join(sessionDirectory, `${locale}-script.md`),
      pdfPath: join(sessionDirectory, `${locale}-script.pdf`),
    }))
    .filter(target => existsSync(target.mdPath));

  if (targets.length === 0) {
    console.error(
      'No generated <locale>-script.md found in tools/audio/sessions/.\n' +
        'Run `npm run audio:sessions` first.',
    );
    process.exit(1);
  }

  const browser = await chromium.launch({ headless: true });
  try {
    for (const target of targets) {
      const markdown = readFileSync(target.mdPath, 'utf8');
      const parsed = parseRecordingScript(target.locale, markdown);
      const html = renderHtml(parsed);
      const localeLabel = target.locale === 'cs' ? 'CZ' : target.locale.toUpperCase();

      const page = await browser.newPage();
      await page.setContent(html, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      await page.pdf({
        path: target.pdfPath,
        format: 'A4',
        printBackground: true,
        displayHeaderFooter: true,
        headerTemplate: '<div></div>',
        footerTemplate: `<div style="width:100%;font-family:sans-serif;font-size:8pt;color:#8C7D74;padding:0 13mm;display:flex;justify-content:space-between;">
          <span>Mudrolíno — Nahrávací skript (${localeLabel})</span>
          <span>Strana <span class="pageNumber"></span> / <span class="totalPages"></span></span>
        </div>`,
        margin: { top: '13mm', right: '13mm', bottom: '15mm', left: '13mm' },
      });
      await page.close();

      const clipCount = parsed.takes.reduce((sum, take) => sum + take.items.length, 0);
      console.log(
        `${target.locale}: rendered ${clipCount} clip(s) across ${parsed.takes.length} take(s) -> ${target.pdfPath}`,
      );
    }
  } finally {
    await browser.close();
  }
}

void main();

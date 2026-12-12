#!/usr/bin/env node
// open-safety CLI: check | dossier | context

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { check } from './check.ts';
import { formatReport, bold, green, red } from './format.ts';
import { renderDossier } from './dossier.ts';
import { renderContext } from './context.ts';

const HELP = `open-safety — Git-native Safety-as-Code (ISO 12100 · ISO 13849-1 · EU 2023/1230)

Usage:
  open-safety check   [dir] [--json] [--verbose]   compile + run Clingo and Lean; exit 1 on errors
  open-safety dossier [dir] [--out file.md]        check, then write the CE dossier draft (Markdown)
  open-safety context [dir]                        Markdown briefing for AI coding agents

Options:
  --as-of YYYY-MM-DD   evaluate evidence validity at this date (default: today)

dir defaults to the current directory and must contain machine.yaml.
Experimental pre-release: under active development; cross-check results before relying on them.
Assistant tool, not a notified body: results verify what is encoded, they do not certify.`;

function main(argv: string[]): number {
  const [cmd, ...rest] = argv;
  const flags = new Set(rest.filter((a) => a.startsWith('--')));
  const valueOf = (flag: string) => { const i = rest.indexOf(flag); return i >= 0 ? rest[i + 1] : undefined; };
  const valueIdx = new Set(['--out', '--as-of'].map((f) => rest.indexOf(f)).filter((i) => i >= 0).map((i) => i + 1));
  const outFile = valueOf('--out');
  const asOf = valueOf('--as-of');
  const positional = rest.filter((a, i) => !a.startsWith('--') && !valueIdx.has(i));
  const dir = resolve(positional[0] ?? '.');
  const run = () => check(dir, { asOf });

  if (asOf !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(asOf)) {
    console.error(`--as-of expects a date YYYY-MM-DD (got ${asOf ?? 'nothing'})`);
    return 2;
  }
  switch (cmd) {
    case 'check': {
      const r = run();
      if (flags.has('--json')) {
        process.stdout.write(JSON.stringify({ ok: r.ok, versions: r.versions, diagnostics: r.diagnostics, safetyFunctions: r.lean?.results ?? [], asp: r.asp }, null, 2) + '\n');
      } else console.log(formatReport(r, { verbose: flags.has('--verbose') }));
      return r.ok ? 0 : 1;
    }
    case 'dossier': {
      const r = run();
      console.log(formatReport(r, { verbose: flags.has('--verbose') }));
      if (!r.model) return 1;
      const file = outFile ? resolve(outFile) : join(r.outDir, 'dossier', `${r.model.machine.machine.id}-ce-dossier-draft.md`);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, renderDossier(r));
      console.log(`\n${bold('CE dossier draft')} → ${relative(process.cwd(), file)} ${r.ok ? green('(all checks passed)') : red('(marked NOT READY: checks failed)')}`);
      return r.ok ? 0 : 1;
    }
    case 'context': {
      const r = run();
      process.stdout.write(renderContext(r));
      return 0;
    }
    case undefined:
    case 'help':
    case '--help':
    case '-h':
      console.log(HELP);
      return cmd === undefined ? 2 : 0;
    default:
      console.error(`unknown command: ${cmd}\n\n${HELP}`);
      return 2;
  }
}

process.exitCode = main(process.argv.slice(2));

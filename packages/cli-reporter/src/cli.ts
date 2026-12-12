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

dir defaults to the current directory and must contain machine.yaml.
Experimental pre-release: under active development; cross-check results before relying on them.
Assistant tool, not a notified body: results verify what is encoded, they do not certify.`;

function main(argv: string[]): number {
  const [cmd, ...rest] = argv;
  const flags = new Set(rest.filter((a) => a.startsWith('--')));
  const outIdx = rest.indexOf('--out');
  const outFile = outIdx >= 0 ? rest[outIdx + 1] : undefined;
  const positional = rest.filter((a, i) => !a.startsWith('--') && !(outIdx >= 0 && i === outIdx + 1));
  const dir = resolve(positional[0] ?? '.');

  switch (cmd) {
    case 'check': {
      const r = check(dir);
      if (flags.has('--json')) {
        process.stdout.write(JSON.stringify({ ok: r.ok, versions: r.versions, diagnostics: r.diagnostics, safetyFunctions: r.lean?.results ?? [], asp: r.asp }, null, 2) + '\n');
      } else console.log(formatReport(r, { verbose: flags.has('--verbose') }));
      return r.ok ? 0 : 1;
    }
    case 'dossier': {
      const r = check(dir);
      console.log(formatReport(r, { verbose: flags.has('--verbose') }));
      if (!r.model) return 1;
      const file = outFile ? resolve(outFile) : join(r.outDir, 'dossier', `${r.model.machine.machine.id}-ce-dossier-draft.md`);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, renderDossier(r));
      console.log(`\n${bold('CE dossier draft')} → ${relative(process.cwd(), file)} ${r.ok ? green('(all checks passed)') : red('(marked NOT READY: checks failed)')}`);
      return r.ok ? 0 : 1;
    }
    case 'context': {
      const r = check(dir);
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

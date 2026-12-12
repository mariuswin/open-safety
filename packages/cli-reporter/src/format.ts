// Human-readable terminal report for `open-safety check`.

import { relative } from 'node:path';
import type { Diagnostic } from '../../core-schema/src/index.ts';
import type { CheckResult } from './check.ts';

const tty = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code: string) => (s: string) => (tty ? `\x1b[${code}m${s}\x1b[0m` : s);
export const red = paint('31'), green = paint('32'), yellow = paint('33'), dim = paint('2'), bold = paint('1'), cyan = paint('36');

export function formatDiagnostic(d: Diagnostic): string {
  const sev = d.severity === 'error' ? red('error') : d.severity === 'warning' ? yellow('warning') : cyan('info');
  const loc = d.source ? `${d.source.file}:${d.source.line} ` : '';
  const subj = d.subject ? bold(d.subject) + (d.related ? dim(` (${d.related})`) : '') + ': ' : '';
  const origin = d.origin === 'loader' ? '' : dim(` [${d.origin}]`);
  return `${sev}[${d.code}] ${loc}${subj}${d.message}${origin}\n    ${dim('↳ ' + d.clause)}`;
}

export function formatReport(r: CheckResult, opts: { verbose?: boolean; cwd?: string } = {}): string {
  const out: string[] = [];
  const cwd = opts.cwd ?? process.cwd();
  const m = r.model;
  out.push(bold(`open-safety check · ${m ? m.machine.machine.name : relative(cwd, r.root) || '.'}`));
  if (m) {
    const packs = m.packs.map((p) => `${p.manifest.name}@${p.manifest.version}`).join(', ') || 'none';
    out.push(dim(`  model   ${m.files.length} files · ${m.hazards.length} hazards · ${m.measures.length} measures · ${m.safetyFunctions.length} safety functions · ${m.evidence.length} evidence · packs: ${packs}`));
    out.push(dim(`  tools   ${r.versions.lean} · ${r.versions.clingo} · node ${r.versions.node}`));
  }

  if (r.lean && r.lean.hazards.length) {
    const n = r.lean.theorems.filter((t) => t.proved).length;
    out.push('', bold('Hazard → PLr (Lean kernel)') + dim(`  ${n}/${r.lean.theorems.length} theorems proved`));
    out.push('  ' + r.lean.hazards.map((h) => `${h.id} ${h.params.s} ${h.params.f} ${h.params.p} → ${h.plr}${h.proved ? '' : red(' ✘')}`).join(dim(' · ')));
  }

  if (r.lean && r.lean.results.length) {
    out.push('', bold(`Safety functions — ISO 13849-1:${r.model?.machine.editions['iso13849-1']} (Lean kernel)`));
    for (const sf of r.lean.results) {
      const verdict = sf.proved ? green('✔ proved') : red('✘ not proved');
      const occ = sf.occurrence_low ? ' −1 (low occurrence)' : '';
      const how = sf.risk_declared ? '' : ', derived';
      out.push(`  ${bold(sf.id)}  PLr ${sf.plr} (${sf.risk}${how}${occ})  →  PFH ≤ ${sf.pfh_hi ?? '—'}/h  →  PL achieved ${sf.achieved ?? '—'}   ${verdict} ${dim(sf.theorem)}`);
      for (const ss of sf.subsystems) {
        const detail = ss.category
          ? `Cat ${ss.category} · MTTFd ${ss.mttfd_years ?? '?'} y (${ss.mttfd_band ?? 'n/a'}) · DCavg ${ss.dc_percent ?? '?'} % (${ss.dc_band})${ss.ccf !== null ? ` · CCF ${ss.ccf}` : ''}`
          : 'declared by supplier';
        out.push(dim(`      ${ss.role.padEnd(6)} ${ss.id.padEnd(12)} ${detail} → PFH ≤ ${ss.pfh_hi ?? '—'} → PL ${ss.pl ?? '—'}`));
      }
    }
  }

  if (r.asp && m && m.evidence.length) {
    const req = r.asp.evidenceRequired.length;
    const open = new Set(r.asp.evidenceGaps.map((g) => `${g.subject}|${g.kind}|${g.clause}`)).size;
    out.push('', bold(`Evidence (as of ${r.asOf})`) + `  ${r.asp.evidenceUsable.length}/${m.evidence.length} usable · requirements ${req - open}/${req} satisfied`);
  }

  if (r.asp && m) {
    out.push('', bold('Risk assessment — ISO 12100 (Clingo)'));
    for (const h of m.hazards) {
      const i = r.asp.risks.find((x) => x.hazard === h.id && x.when === 'initial');
      const res = r.asp.risks.find((x) => x.hazard === h.id && x.when === 'residual');
      const lvl = (x?: { level: string; score: number }) => (x ? `${x.level} (${x.score})` : '—');
      out.push(`  ${bold(h.id.padEnd(5))} ${lvl(i).padEnd(11)} → ${lvl(res).padEnd(11)} ${dim(h.title)}`);
    }
    out.push('', bold('Regulation (EU) 2023/1230 (Clingo)'));
    if (!r.asp.inScope) out.push('  not in scope / not declared');
    else {
      for (const rt of r.asp.routes) out.push(`  route   ${rt.text} ${dim('(' + rt.clause + ')')}`);
      const addressed = new Set(r.asp.ehsrAddressed.map((a) => a.ehsr));
      const n = r.asp.ehsrApplies.filter((e) => addressed.has(e)).length;
      out.push(`  Annex III: ${n}/${r.asp.ehsrApplies.length} applicable EHSR addressed`);
      if (opts.verbose) for (const e of r.asp.ehsrApplies) out.push(dim(`    ${addressed.has(e) ? '✔' : '✘'} ${e} ${r.asp.ehsrTitles[e] ?? ''}`));
    }
    if (r.asp.packChecks.length) {
      out.push('', bold('Pack checks'));
      for (const c of r.asp.packChecks) out.push(`  ${c.status === 'pass' ? green('✔') : red('✘')} ${c.id} ${c.text} ${dim('(' + c.clause + ')')}`);
    }
  }

  const shown = r.diagnostics.filter((d) => opts.verbose || d.severity !== 'info');
  if (shown.length) {
    out.push('', bold('Diagnostics'));
    for (const d of shown) out.push(formatDiagnostic(d));
  }
  const errors = r.diagnostics.filter((d) => d.severity === 'error').length;
  const warnings = r.diagnostics.filter((d) => d.severity === 'warning').length;
  out.push('', r.ok ? green(bold(`PASS`)) + ` — ${errors} errors, ${warnings} warnings` : red(bold('FAIL')) + ` — ${errors} errors, ${warnings} warnings`);
  const rel = relative(cwd, r.outDir);
  out.push(dim(`artifacts: ${rel && !rel.startsWith('..') ? rel : r.outDir}/ (generated — do not edit)`));
  return out.join('\n');
}

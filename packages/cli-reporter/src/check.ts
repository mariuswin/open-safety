// `open-safety check`: compile the human files to hidden artifacts, run Lean
// and Clingo, and collect clause-referenced diagnostics.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadProject, ENGINE_VERSION, type Diagnostic, type Model, type Source } from '../../core-schema/src/index.ts';
import { compileFacts, ISO12100_RULES } from '../../iso12100-engine/src/index.ts';
import { EU_MACHINERY_RULES } from '../../eu-machinery-reg/src/index.ts';
import { runLean, type LeanRunResult } from '../../iso13849-lean/src/index.ts';
import { runClingo, type Atom, type Term } from './clingo.ts';

const SHOW_LP = join(dirname(fileURLToPath(import.meta.url)), '..', 'asp', 'show.lp');
export const ARTIFACT_DIR = '.open-safety';

export interface Risk { hazard: string; when: 'initial' | 'residual'; score: number; level: string }
export interface PackCheck { pack: string; id: string; clause: string; text: string; status: string }

export interface AspSummary {
  inScope: boolean;
  risks: Risk[];
  needsReduction: string[];
  annexI: { entry: string; part: string }[];
  routes: { id: string; clause: string; text: string }[];
  ehsrTitles: Record<string, string>;
  ehsrApplies: string[];
  ehsrAddressed: { ehsr: string; by: string }[];
  packChecks: PackCheck[];
}

export interface CheckResult {
  ok: boolean;
  root: string;
  outDir: string;
  model: Model | null;
  diagnostics: Diagnostic[];
  lean: LeanRunResult | null;
  asp: AspSummary | null;
  versions: { engine: string; lean: string; clingo: string; node: string };
}

const paramsOf = (risk: string) => { const [s, f, p] = risk.split(' '); return { s, f, p }; };
const s = (t: Term) => (typeof t === 'object' ? JSON.stringify(t) : String(t));

function summarise(atoms: Atom[]): AspSummary {
  const by = (n: string) => atoms.filter((a) => a.name === n);
  const ehsrTitles: Record<string, string> = {};
  for (const a of by('ehsr')) ehsrTitles[s(a.args[0])] = s(a.args[1]);
  const sortE = (x: string, y: string) => x.localeCompare(y, 'en', { numeric: true });
  return {
    inScope: by('in_scope').length > 0,
    risks: by('risk').map((a) => ({ hazard: s(a.args[0]), when: s(a.args[1]) as Risk['when'], score: Number(a.args[2]), level: s(a.args[3]) })),
    needsReduction: by('needs_reduction').map((a) => s(a.args[0])).sort(),
    annexI: by('annex_i').map((a) => ({ entry: s(a.args[0]), part: s(a.args[1]) })),
    routes: by('route').map((a) => ({ id: s(a.args[0]), clause: s(a.args[1]), text: s(a.args[2]) })),
    ehsrTitles,
    ehsrApplies: by('ehsr_applies').map((a) => s(a.args[0])).sort(sortE),
    ehsrAddressed: by('ehsr_addressed').map((a) => ({ ehsr: s(a.args[0]), by: s(a.args[1]) })).sort((x, y) => sortE(x.ehsr, y.ehsr) || x.by.localeCompare(y.by)),
    packChecks: by('pack_check').map((a) => ({ pack: s(a.args[0]), id: s(a.args[1]), clause: s(a.args[2]), text: s(a.args[3]), status: s(a.args[4]) })),
  };
}

/** Find where an id is defined, for file:line diagnostics. */
export function sourceOf(model: Model, id: string | undefined): Source | undefined {
  if (!id) return undefined;
  const hit = model.hazards.find((x) => x.id === id) ?? model.measures.find((x) => x.id === id)
    ?? model.safetyFunctions.find((x) => x.id === id || x.subsystems.some((ss) => ss.id === id))
    ?? model.evidence.find((x) => x.id === id);
  if (hit) return hit.source;
  if (model.limits && (model.limits.phases.includes(id as any) || model.limits.zones.some((z) => z.id === id))) return model.limits.source;
  if (id === model.machine.machine.id) return { file: 'machine.yaml', line: 1 };
  return undefined;
}

const SEV_ORDER = { error: 0, warning: 1, info: 2 } as const;

export function sortDiagnostics(ds: Diagnostic[]): Diagnostic[] {
  return [...ds].sort((a, b) =>
    SEV_ORDER[a.severity] - SEV_ORDER[b.severity]
    || Number(!a.source) - Number(!b.source)
    || (a.source?.file ?? '').localeCompare(b.source?.file ?? '')
    || (a.source?.line ?? 0) - (b.source?.line ?? 0)
    || a.code.localeCompare(b.code)
    || (a.subject ?? '').localeCompare(b.subject ?? ''));
}

export function check(dir: string): CheckResult {
  const versions = { engine: ENGINE_VERSION, lean: 'not run', clingo: 'not run', node: process.version };
  const { model, diagnostics } = loadProject(dir);
  const root = model?.root ?? dir;
  const outDir = join(root, ARTIFACT_DIR);
  if (!model) return { ok: false, root, outDir, model, diagnostics: sortDiagnostics(diagnostics), lean: null, asp: null, versions };

  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'README.md'), '# Generated artifacts — do not edit\n\nEverything in this directory is produced by `open-safety check` from machine.yaml and the Markdown model files. Edit those instead; this directory is overwritten on every run.\n');
  writeFileSync(join(outDir, 'model.json'), JSON.stringify(model, null, 2) + '\n');

  // 1. Lean: ISO 13849-1 verification of every safety function
  const lean = runLean(model, outDir);
  versions.lean = lean.version;
  diagnostics.push(...lean.diagnostics);

  // 2. Clingo: ISO 12100 + EU 2023/1230 + declared packs, with Lean verdicts as facts
  const leanFacts = {
    safetyFunctions: model.safetyFunctions.map((sf) => {
      const r = lean.results.find((x) => x.id === sf.id);
      const t = lean.theorems.find((x) => x.name === r?.plr_theorem);
      return { id: sf.id, proved: r?.proved ?? false, plr: t?.proved ? r!.plr : undefined, achieved: r?.proved ? r.achieved : undefined, params: r ? paramsOf(r.risk) : undefined };
    }),
    hazards: lean.hazards.map((h) => ({ id: h.id, plr: h.plr, proved: h.proved })),
  };
  const factsFile = join(outDir, 'facts.lp');
  writeFileSync(factsFile, compileFacts(model, leanFacts));
  const files = [...ISO12100_RULES, ...EU_MACHINERY_RULES, ...model.packs.flatMap((p) => p.ruleFiles), SHOW_LP, factsFile];
  const cl = runClingo(files);
  versions.clingo = cl.version;
  let asp: AspSummary | null = null;
  if (!cl.ok) {
    diagnostics.push({ severity: 'error', code: 'TOOL-CLINGO', clause: 'open-safety toolchain', message: cl.error ?? 'clingo failed', origin: 'clingo' });
  } else {
    asp = summarise(cl.atoms);
    for (const a of cl.atoms) {
      let origin = 'clingo';
      let args = a.args;
      if (a.name === 'pack_diag') { origin = `pack:${s(args[0])}`; args = args.slice(1); } else if (a.name !== 'diag') continue;
      const [sev, code, clause, subject, related, message] = args.map(s);
      diagnostics.push({
        severity: sev as Diagnostic['severity'], code, clause, message,
        subject, related: related || undefined,
        source: sourceOf(model, subject) ?? sourceOf(model, related),
        origin,
      });
    }
  }

  const sorted = sortDiagnostics(diagnostics);
  const ok = !sorted.some((d) => d.severity === 'error');
  const result: CheckResult = { ok, root, outDir, model, diagnostics: sorted, lean, asp, versions };
  writeFileSync(join(outDir, 'results.json'), JSON.stringify({ ok, versions, diagnostics: sorted, lean: lean.results, asp }, null, 2) + '\n');
  return result;
}

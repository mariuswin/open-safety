// Deterministic compiler: IR hazards and safety functions -> Lean 4 input, and
// the runner that lets the Lean kernel evaluate and *prove* each verdict.
//
// Two passes. Pass 1 (cheap) evaluates the hazard -> PLr derivation. Pass 2
// states it as theorems with concrete values, one per hazard (`hz_N_PLr`)
// and per safety function (`sf_N_PLr`), plus `sf_N_meets_PLr` and
// `sf_N_covers_hazards`. All statements have a shape fixed by this compiler,
// and the proofs are `decide` / `decide +kernel` or instances of kernel
// theorems. Every theorem is audited with `#print axioms`. No per-machine
// verification code is ever written by a human or an LLM.

import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Component, Diagnostic, Model, SafetyFunction, Subsystem, Usage } from '../../core-schema/src/index.ts';

export const KERNEL_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');

const CAT: Record<string, string> = { B: '.B', '1': '.one', '2': '.two', '3': '.three', '4': '.four' };

const lstr = (s: string) => JSON.stringify(s); // JSON escapes are valid Lean string escapes for our input

/**
 * Exact Lean rational for a number from YAML. The number's shortest decimal
 * representation (what the human wrote, e.g. 2.31e-9) is converted digit by
 * digit, so no binary floating-point rounding enters the kernel.
 */
export function ratLit(x: number, what: string): string {
  if (!Number.isFinite(x) || x < 0) throw new Error(`${what} must be a non-negative number (got ${x})`);
  const m = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(String(x));
  if (!m) throw new Error(`${what}: cannot convert ${x} to a rational`);
  const frac = m[2] ?? '';
  const digits = BigInt((m[1] + frac).replace(/^0+(?=\d)/, ''));
  const exp = Number(m[3] ?? 0) - frac.length;
  return exp >= 0 ? `(${digits * 10n ** BigInt(exp)} : Rat)` : `((${digits} : Rat) / ${10n ** BigInt(-exp)})`;
}

const CCF: Record<string, string> = {
  separation: '.separation', diversity: '.diversity', design_protection: '.designProtection', well_tried: '.wellTried',
  fmea: '.fmea', competence: '.competence', emc_contamination: '.emcContamination', environment: '.environment',
};

function component(c: Component, u: Usage | undefined): string {
  const rel = c.b10d !== undefined
    ? `.b10d ${ratLit(c.b10d, 'b10d')} { daysPerYear := ${ratLit(u?.days_per_year ?? 0, 'days_per_year')}, hoursPerDay := ${ratLit(u?.hours_per_day ?? 0, 'hours_per_day')}, cycleSeconds := ${ratLit(u?.cycle_seconds ?? 0, 'cycle_seconds')} }`
    : `.mttfd ${ratLit(c.mttfd_years ?? 0, 'mttfd_years')}`;
  const dc = c.dc_percent !== undefined ? `some (${ratLit(c.dc_percent, 'dc_percent')} / 100)` : 'none';
  return `{ id := ${lstr(c.id)}, reliability := ${rel}, dc := ${dc} }`;
}

const opt = (v: string | undefined) => (v === undefined ? 'none' : `some ${v}`);

function subsystem(ss: Subsystem): string {
  if (ss.pl_declared) {
    const pfh = ss.pfh_declared !== undefined ? `(some ${ratLit(ss.pfh_declared, 'pfh_declared')})` : 'none';
    return `{ id := ${lstr(ss.id)}, role := ${lstr(ss.role)}, realisation := .declared .${ss.pl_declared} ${pfh} ${lstr(ss.reference ?? '')} }`;
  }
  const comps = (cs: Component[] | undefined) => `[${(cs ?? []).map((c) => component(c, ss.usage)).join(',\n        ')}]`;
  return [
    `{ id := ${lstr(ss.id)}, role := ${lstr(ss.role)}, realisation := .designed {`,
    `      category := ${CAT[String(ss.category)]}, channels := ${ss.channels ?? 1},`,
    `      channelA := ${comps(ss.components)},`,
    `      channelB := ${comps(ss.components_b)},`,
    `      dcDeclared := ${opt(ss.dc_avg_percent !== undefined ? `(${ratLit(ss.dc_avg_percent, 'dc_avg_percent')} / 100)` : undefined)},`,
    `      ccfMeasures := [${(ss.ccf_measures ?? []).map((m) => CCF[m]).join(', ')}], ccfDeclared := ${opt(ss.ccf_score !== undefined ? String(ss.ccf_score) : undefined)},`,
    `      wellTried := ${!!ss.well_tried}, testEquipment := ${!!ss.test_equipment},`,
    `      testRateRatio := ${opt(ss.test_rate_ratio !== undefined ? ratLit(ss.test_rate_ratio, 'test_rate_ratio') : undefined)}, testOnDemand := ${!!ss.test_on_demand},`,
    `      testChannelMttfd := ${opt(ss.test_channel_mttfd_years !== undefined ? ratLit(ss.test_channel_mttfd_years, 'test_channel_mttfd_years') : undefined)} } }`,
  ].join('\n');
}

export function leanName(index: number): string {
  return `sf_${index + 1}`;
}
export function hazardLeanName(index: number): string {
  return `hz_${index + 1}`;
}

/** PLr derivation computed by the kernel in pass 1; pass 2 states it as theorems. */
export interface RiskParamsJson { s: 'S1' | 'S2'; f: 'F1' | 'F2'; p: 'P1' | 'P2' }
export interface PLrDerivation {
  hazards: { id: string; params: RiskParamsJson; plr: string }[];
  safety_functions: { id: string; params: RiskParamsJson; declared: boolean; plr: string }[];
}

export interface TheoremInfo {
  /** fully qualified name, e.g. Machine.hz_1_PLr */
  name: string;
  kind: 'hazard_plr' | 'sf_plr' | 'meets_plr' | 'covers_hazards';
  subject: string;
  statement: string;
}

export interface LeanCompileResult {
  text: string;
  /** 1-based line of each theorem -> theorem */
  theoremLines: Map<number, TheoremInfo>;
  theorems: TheoremInfo[];
}

const paramsLit = (r: RiskParamsJson) => `⟨.${r.s}, .${r.f}, .${r.p}⟩`;

function header(model: Model): string[] {
  return [
    '-- GENERATED by open-safety. DO NOT EDIT.',
    '-- Edit the Markdown model and re-run `open-safety check`.',
    `-- machine: ${model.machine.machine.id}`,
    'import OpenSafety',
    'open OpenSafety.ISO13849',
    '',
    'namespace Machine',
    '',
    `def edition : Edition := .e${model.machine.editions['iso13849-1']}`,
    '',
  ];
}

function hazardDefs(model: Model): string[] {
  const out: string[] = [];
  model.hazards.forEach((h, i) => {
    const e = h.estimation;
    out.push(`/-- ${h.id} (${h.source.file}:${h.source.line}) -/`);
    out.push(`def ${hazardLeanName(i)} : Hazard := { id := ${lstr(h.id)}, initial := ⟨.${e.severity}, .${e.exposure}, .${e.occurrence}, .${e.avoidance}⟩ }`);
  });
  out.push('');
  return out;
}

function sfDefs(model: Model, withSubsystems: boolean): string[] {
  const out: string[] = [];
  const hz = new Map(model.hazards.map((h, i) => [h.id, hazardLeanName(i)]));
  model.safetyFunctions.forEach((sf: SafetyFunction, i) => {
    const p = sf.plr_inputs;
    out.push(`/-- ${sf.id}: ${sf.name.replace(/-\//g, '- /')} (${sf.source.file}:${sf.source.line}) -/`);
    out.push(`def ${leanName(i)} : SafetyFunction := {`);
    out.push(`  id := ${lstr(sf.id)}, name := ${lstr(sf.name)},`);
    out.push(`  risk := ${p ? `some ⟨.${p.S}, .${p.F}, .${p.P}⟩` : 'none'}, occurrenceLow := ${p?.occurrence_low ? 'true' : 'false'},`);
    out.push(`  hazards := [${sf.hazards.map((h) => hz.get(h)).join(', ')}],`);
    out.push(`  subsystems := [`);
    if (withSubsystems) out.push(sf.subsystems.map((ss) => '    ' + subsystem(ss)).join(',\n'));
    out.push('  ] }', '');
  });
  return out;
}

/** Pass 1: hazards and safety functions without subsystems; prints the PLr derivation. */
export function compileLeanPLr(model: Model): string {
  return [
    ...header(model), ...hazardDefs(model), ...sfDefs(model, false),
    `#eval OpenSafety.ISO13849.Report.emitPLr edition [${model.hazards.map((_, i) => hazardLeanName(i)).join(', ')}] [${model.safetyFunctions.map((_, i) => leanName(i)).join(', ')}]`,
    '', 'end Machine', '',
  ].join('\n');
}

/**
 * Pass 2: the full model, the report, and the theorems. Statements of the PLr
 * theorems carry the values computed in pass 1, so the file is a list of
 * concrete claims the kernel must accept.
 */
export function compileLean(model: Model, plr: PLrDerivation): LeanCompileResult {
  const out: string[] = [...header(model), ...hazardDefs(model), ...sfDefs(model, true)];
  const ed = model.machine.editions['iso13849-1'];
  out.push(`#eval OpenSafety.ISO13849.Report.emit edition [${model.safetyFunctions.map((_, i) => leanName(i)).join(', ')}]`, '');
  const theorems: TheoremInfo[] = [];
  const thm = (t: Omit<TheoremInfo, 'name'> & { local: string }, doc: string, proof: string) => {
    out.push(`/-- ${doc} -/`, `theorem ${t.local} : ${t.statement} := ${proof}`, '');
    theorems.push({ name: `Machine.${t.local}`, kind: t.kind, subject: t.subject, statement: t.statement });
  };
  out.push('/-! ### Hazard → PLr (ISO 12100 5.5.2 → ISO 13849-1 Annex A) -/', '');
  model.hazards.forEach((h, i) => {
    const d = plr.hazards.find((x) => x.id === h.id);
    if (!d) throw new Error(`Lean pass 1 returned no PLr for ${h.id}`);
    const n = hazardLeanName(i);
    thm({ local: `${n}_PLr`, kind: 'hazard_plr', subject: h.id, statement: `hazardParams ${n} = ${paramsLit(d.params)} ∧ hazardPLr ${n} = .${d.plr}` },
      `${h.id}: initial estimate → risk graph ${d.params.s} ${d.params.f} ${d.params.p} → PLr ${d.plr}`, 'by decide');
  });
  out.push('/-! ### Safety functions -/', '');
  model.safetyFunctions.forEach((sf, i) => {
    const d = plr.safety_functions.find((x) => x.id === sf.id);
    if (!d) throw new Error(`Lean pass 1 returned no PLr for ${sf.id}`);
    const n = leanName(i);
    thm({ local: `${n}_PLr`, kind: 'sf_plr', subject: sf.id, statement: `${n}.params = ${paramsLit(d.params)} ∧ sfPLr edition ${n} = .${d.plr}` },
      `${sf.id}: risk graph ${d.declared ? 'declared' : 'derived from its hazards'} → PLr ${d.plr} (ISO 13849-1:${ed})`, 'by decide +kernel');
    thm({ local: `${n}_meets_PLr`, kind: 'meets_plr', subject: sf.id, statement: `(evaluate edition ${n}).pass = true` },
      `${sf.id} meets its PLr (ISO 13849-1:${ed}); PFH bounds evaluated by the kernel.`, 'by decide +kernel');
    const reduced = ed === 2023 && !!sf.plr_inputs?.occurrence_low;
    if (!reduced) {
      thm({ local: `${n}_covers_hazards`, kind: 'covers_hazards', subject: sf.id, statement: `∀ h ∈ ${n}.hazards, (evaluate edition ${n}).plr.atLeast (hazardPLr h) = true` },
        `${sf.id}: its PLr covers the PLr of every hazard it addresses (instance of pass_covers_hazards).`,
        `pass_covers_hazards edition ${n} ${n}_meets_PLr (by decide)`);
    }
  });
  for (const t of theorems) out.push(`#print axioms ${t.name.replace(/^Machine\./, '')}`);
  out.push('', 'end Machine', '');
  const text = out.join('\n');
  const theoremLines = new Map<number, TheoremInfo>();
  text.split('\n').forEach((line, n) => {
    const m = /^theorem (\S+) :/.exec(line);
    if (m) theoremLines.set(n + 1, theorems.find((t) => t.name === `Machine.${m[1]}`)!);
  });
  return { text, theoremLines, theorems };
}

export interface LeanFinding { severity: 'error' | 'warning'; code: string; clause: string; subject: string; related: string; message: string }
export interface LeanSubsystemResult {
  id: string; role: string; category: string | null; mttfd_years: string | null; mttfd_band: string | null;
  dc_percent: string | null; dc_band: string | null; ccf: number | null;
  pfh_lo: string | null; pfh_hi: string | null; pl: string | null; findings: LeanFinding[];
}
export interface LeanSFResult {
  id: string; risk: string; risk_declared: boolean; occurrence_low: boolean; plr: string;
  pfh_lo: string | null; pfh_hi: string | null; achieved: string | null; pass: boolean;
  subsystems: LeanSubsystemResult[]; findings: LeanFinding[];
  /** set by the runner: whether the Lean kernel accepted the theorem `(evaluate edition sf).pass = true` */
  proved: boolean;
  theorem: string;
  /** theorem fixing the PLr of this safety function */
  plr_theorem: string;
  /** theorem that the PLr covers every addressed hazard (absent when the 2023 occurrence reduction is used) */
  covers_theorem: string | null;
}
export interface LeanHazardResult { id: string; params: RiskParamsJson; plr: string; theorem: string; proved: boolean }
export interface TheoremStatus extends TheoremInfo { proved: boolean; axioms: string[] }

export interface LeanRunResult {
  ok: boolean;
  results: LeanSFResult[];
  hazards: LeanHazardResult[];
  theorems: TheoremStatus[];
  diagnostics: Diagnostic[];
  version: string;
  file: string;
}

/** Axioms a kernel-checked proof may rest on. `sorryAx` (an unproved step) and `Lean.ofReduceBool` (native_decide) are rejected. */
export const ALLOWED_AXIOMS = new Set(['propext', 'Quot.sound', 'Classical.choice']);

function run(cmd: string, args: string[], cwd: string) {
  return spawnSync(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

export function leanVersion(): string {
  const r = run('lean', ['--version'], KERNEL_DIR);
  return r.status === 0 ? r.stdout.trim() : 'unavailable';
}

/** Build the kernel library (no-op when up to date). */
export function buildKernel(): { ok: boolean; output: string } {
  const r = run('lake', ['build'], KERNEL_DIR);
  if (r.error) return { ok: false, output: `cannot run lake: ${r.error.message} (are you inside \`nix develop\`?)` };
  return { ok: r.status === 0, output: (r.stdout ?? '') + (r.stderr ?? '') };
}

function errorsOf(output: string): { line: number; text: string[] }[] {
  const errs: { line: number; text: string[] }[] = [];
  let current: string[] | null = null;
  for (const line of output.split('\n')) {
    const m = /^.+?:(\d+):\d+: (error|warning|info)/.exec(line);
    if (m) {
      current = null;
      if (m[2] === 'error') errs.push({ line: Number(m[1]), text: (current = [line]) });
    } else if (current && !line.startsWith('OPEN_SAFETY_') && !line.startsWith("'")) current.push(line);
  }
  return errs;
}

/** Parse `#print axioms` output: theorem name -> axioms it depends on. */
export function parseAxioms(output: string): Map<string, string[]> {
  const res = new Map<string, string[]>();
  const re = /^'([^']+)' (?:does not depend on any axioms|depends on axioms: \[([^\]]*)\])/gm;
  for (const m of output.matchAll(re)) res.set(m[1], m[2] ? m[2].split(',').map((x) => x.trim()).filter(Boolean) : []);
  return res;
}

export function runLean(model: Model, outDir: string): LeanRunResult {
  const diagnostics: Diagnostic[] = [];
  const file = join(outDir, 'lean', 'Machine.lean');
  const plrFile = join(outDir, 'lean', 'MachinePLr.lean');
  const version = leanVersion();
  const empty = { results: [], hazards: [], theorems: [], version, file };
  const fail = (message: string): LeanRunResult => {
    diagnostics.push({ severity: 'error', code: 'TOOL-LEAN', clause: 'open-safety toolchain', message, origin: 'lean' });
    return { ok: false, ...empty, diagnostics };
  };

  const build = buildKernel();
  if (!build.ok) return fail(`Lean kernel failed to build:\n${build.output}`);
  mkdirSync(dirname(file), { recursive: true });
  if (model.safetyFunctions.length === 0 && model.hazards.length === 0) return { ok: true, ...empty, diagnostics };

  // pass 1: PLr derivation (cheap: no subsystems)
  writeFileSync(plrFile, compileLeanPLr(model));
  const r1 = run('lake', ['env', 'lean', plrFile], KERNEL_DIR);
  const out1 = (r1.stdout ?? '') + (r1.stderr ?? '');
  const plrLine = out1.split('\n').find((l) => l.startsWith('OPEN_SAFETY_PLR_JSON '));
  const err1 = errorsOf(out1);
  if (!plrLine || err1.length) return fail(`Lean PLr pass failed (${plrFile}):\n${out1}`);
  const plr = JSON.parse(plrLine.slice('OPEN_SAFETY_PLR_JSON '.length)) as PLrDerivation;

  // pass 2: full evaluation and theorems
  const { text, theoremLines, theorems } = compileLean(model, plr);
  writeFileSync(file, text);
  const r = run('lake', ['env', 'lean', file], KERNEL_DIR);
  const output = (r.stdout ?? '') + (r.stderr ?? '');
  const jsonLine = output.split('\n').find((l) => l.startsWith('OPEN_SAFETY_JSON '));
  if (!jsonLine) return fail(`Lean produced no report:\n${output}`);
  const raw = JSON.parse(jsonLine.slice('OPEN_SAFETY_JSON '.length)) as Omit<LeanSFResult, 'proved' | 'theorem' | 'plr_theorem' | 'covers_theorem'>[];

  // Which theorems did the kernel reject? An error on a theorem line rejects that
  // theorem; any other error is a toolchain fault. A theorem whose proof rests on a
  // rejected one (sorryAx) or on a non-kernel axiom is not counted as proved.
  const rejected = new Set<string>();
  const otherErrors: string[] = [];
  for (const e of errorsOf(output)) {
    const t = theoremLines.get(e.line);
    if (t) rejected.add(t.name);
    else otherErrors.push(...e.text);
  }
  if (otherErrors.length) return fail(`unexpected Lean errors in generated file ${file}:\n${otherErrors.join('\n')}`);
  const axioms = parseAxioms(output);
  const status: TheoremStatus[] = theorems.map((t) => {
    const ax = axioms.get(t.name);
    return { ...t, axioms: ax ?? [], proved: !rejected.has(t.name) && ax !== undefined && ax.every((a) => ALLOWED_AXIOMS.has(a)) };
  });
  const proved = (name: string) => status.find((t) => t.name === name)?.proved ?? false;

  const results: LeanSFResult[] = raw.map((res, i) => {
    const covers = `Machine.${leanName(i)}_covers_hazards`;
    return {
      ...res, proved: proved(`Machine.${leanName(i)}_meets_PLr`), theorem: `Machine.${leanName(i)}_meets_PLr`,
      plr_theorem: `Machine.${leanName(i)}_PLr`, covers_theorem: theorems.some((t) => t.name === covers) ? covers : null,
    };
  });
  const hazards: LeanHazardResult[] = model.hazards.map((h, i) => {
    const d = plr.hazards.find((x) => x.id === h.id)!;
    const name = `Machine.${hazardLeanName(i)}_PLr`;
    return { id: h.id, params: d.params, plr: d.plr, theorem: name, proved: proved(name) };
  });

  const tool = (message: string, subject: string, source: Diagnostic['source']) =>
    diagnostics.push({ severity: 'error', code: 'TOOL-LEAN-INCONSISTENT', clause: 'open-safety toolchain', message, subject, source, origin: 'lean' });
  for (const h of hazards) {
    if (!h.proved) tool(`the kernel rejected ${h.theorem} (PLr ${h.plr} computed in pass 1)`, h.id, model.hazards.find((x) => x.id === h.id)!.source);
  }
  for (const res of results) {
    const sf = model.safetyFunctions.find((s) => s.id === res.id)!;
    for (const f of res.findings) {
      const related = f.related || (f.subject !== res.id ? f.subject : undefined);
      diagnostics.push({ severity: f.severity, code: f.code, clause: f.clause, message: f.message, subject: res.id, related: related || undefined, source: sf.source, origin: 'lean' });
    }
    // consistency between the evaluated report and the kernel-checked theorems
    if (res.pass !== res.proved) tool(`report says pass=${res.pass} but the kernel ${res.proved ? 'proved' : 'rejected'} ${res.theorem}`, res.id, sf.source);
    if (!proved(res.plr_theorem)) tool(`the kernel rejected ${res.plr_theorem}`, res.id, sf.source);
    if (res.proved && res.covers_theorem && !proved(res.covers_theorem)) tool(`the kernel rejected ${res.covers_theorem}`, res.id, sf.source);
  }
  const ok = results.every((x) => x.proved) && !diagnostics.some((d) => d.code === 'TOOL-LEAN-INCONSISTENT');
  return { ok, results, hazards, theorems: status, diagnostics, version, file };
}

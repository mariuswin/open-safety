import { createHash } from 'node:crypto';
// Load a machine project (machine.yaml + Markdown model files) into the IR.
// The loader checks shape (JSON Schema) and referential integrity only.
// It makes NO normative judgement: that is the job of Clingo and Lean.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import type { Diagnostic, Evidence, Hazard, Limits, MachineFile, Measure, Model, PackData, PackScalar, ResolvedPack, SafetyFunction, Source } from './types.ts';
import { parseYamlWithLines, lineFor, YamlError } from './yaml.ts';
import { extractBlocks } from './markdown.ts';
import { validate, validateSchema, BLOCK_KINDS } from './validate.ts';
import { loadPack } from './packs.ts';

/** Machine types known without any pack. Packs add more via `machine_types`. */
export const CORE_MACHINE_TYPES = ['generic'];

const MODEL_CLAUSE = 'open-safety model schema v0';

export interface LoadResult {
  model: Model | null;
  diagnostics: Diagnostic[];
}

/** Existence and SHA-256 of an evidence file (path relative to the project root). */
export function fileIntegrity(root: string, ref: string): { exists: boolean; sha256: string | null } {
  const p = resolve(root, ref);
  if (!(p === root || p.startsWith(root + '/')) || !existsSync(p) || !statSync(p).isFile()) return { exists: false, sha256: null };
  return { exists: true, sha256: createHash('sha256').update(readFileSync(p)).digest('hex') };
}

export function loadProject(dir: string): LoadResult {
  const root = resolve(dir);
  const diagnostics: Diagnostic[] = [];
  const err = (code: string, message: string, source?: Source, subject?: string) =>
    diagnostics.push({ severity: 'error', code, clause: MODEL_CLAUSE, message, source, subject, origin: 'loader' });

  const machinePath = join(root, 'machine.yaml');
  if (!existsSync(machinePath)) {
    err('MODEL-NO-MACHINE', `no machine.yaml in ${root}`);
    return { model: null, diagnostics };
  }
  let machine: MachineFile;
  let machineLines = new Map<string, number>();
  try {
    const parsed = parseYamlWithLines(readFileSync(machinePath, 'utf8'));
    machine = parsed.value as unknown as MachineFile;
    machineLines = parsed.lines;
  } catch (e) {
    const line = e instanceof YamlError ? e.line : 1;
    err('MODEL-YAML', String(e instanceof Error ? e.message : e), { file: 'machine.yaml', line });
    return { model: null, diagnostics };
  }
  for (const e of validate(machine, 'machineFile')) {
    err('MODEL-SCHEMA', `machine.yaml ${e.path || '/'}: ${e.message}`, { file: 'machine.yaml', line: lineFor(machineLines, e.path) ?? 1 });
  }
  if (diagnostics.length) return { model: null, diagnostics };

  // ---- packs
  const packs: ResolvedPack[] = [];
  for (const ref of machine.packs ?? []) {
    const r = loadPack(ref, root);
    diagnostics.push(...r.diagnostics);
    if (r.pack) packs.push(r.pack);
  }
  const knownTypes = new Set([...CORE_MACHINE_TYPES, ...packs.flatMap((p) => p.manifest.machine_types ?? [])]);
  if (!knownTypes.has(machine.machine.type)) {
    err('MODEL-MACHINE-TYPE', `machine type "${machine.machine.type}" is not provided by the core vocabulary or any declared pack (known: ${[...knownTypes].join(', ')}). Declare the pack that provides it under "packs:".`, { file: 'machine.yaml', line: 1 });
  }

  // ---- model files
  const files: string[] = [];
  for (const inc of machine.include) {
    const p = resolve(root, inc);
    if (!(p === root || p.startsWith(root + '/'))) { err('MODEL-INCLUDE', `include "${inc}" points outside the machine project`, { file: 'machine.yaml', line: 1 }); continue; }
    if (!existsSync(p)) { err('MODEL-INCLUDE', `include "${inc}" does not exist`, { file: 'machine.yaml', line: 1 }); continue; }
    if (statSync(p).isDirectory()) {
      for (const f of readdirSync(p).filter((f) => f.endsWith('.md')).sort()) files.push(relative(root, join(p, f)));
    } else files.push(relative(root, p));
  }

  let limits: Limits | null = null;
  const hazards: Hazard[] = [];
  const measures: Measure[] = [];
  const safetyFunctions: SafetyFunction[] = [];
  const evidence: Evidence[] = [];
  const packData: PackData[] = [];

  for (const file of files) {
    const { blocks, errors } = extractBlocks(readFileSync(join(root, file), 'utf8'), file);
    for (const e of errors) err('MODEL-YAML', e.message, { file: e.file, line: e.line });
    for (const b of blocks) {
      const source: Source = { file: b.file, line: b.line, heading: b.heading, prose: b.prose };
      const def = BLOCK_KINDS[b.kind];
      if (!def) { err('MODEL-BLOCK-KIND', `unknown block kind "os:${b.kind}" (known: ${Object.keys(BLOCK_KINDS).map((k) => 'os:' + k).join(', ')})`, source); continue; }
      const schemaErrors = validate(b.value, def);
      const id = (b.value as any)?.id;
      for (const e of schemaErrors) {
        err('MODEL-SCHEMA', `os:${b.kind}${id ? ' ' + id : ''} ${e.path || '/'}: ${e.message}`, { ...source, line: lineFor(b.lines, e.path) ?? b.line }, id);
      }
      if (schemaErrors.length) continue;
      const item = { ...(b.value as object), source } as any;
      switch (b.kind) {
        case 'limits':
          if (limits) err('MODEL-LIMITS-DUP', `more than one os:limits block (first at ${limits.source.file}:${limits.source.line})`, source);
          else limits = item;
          break;
        case 'hazard': hazards.push(item); break;
        case 'measure': measures.push(item); break;
        case 'safety-function': safetyFunctions.push(item); break;
        case 'pack-data': {
          const { id: pid, pack, kind, source: _s, ...values } = item;
          const p = packs.find((x) => x.manifest.name === pack);
          const def = p?.manifest.data?.[kind];
          if (!p) { err('MODEL-PACK-DATA', `os:pack-data ${pid}: pack "${pack}" is not declared in machine.yaml`, source, pid); break; }
          if (!def) { err('MODEL-PACK-DATA', `os:pack-data ${pid}: pack "${pack}" declares no data kind "${kind}" (known: ${Object.keys(p.manifest.data ?? {}).join(', ') || 'none'})`, source, pid); break; }
          const schema = { additionalProperties: false, ...def.schema };
          for (const e of validateSchema(values, schema)) {
            err('MODEL-SCHEMA', `os:pack-data ${pid} (${pack}/${kind}) ${e.path || '/'}: ${e.message}`, { ...source, line: lineFor(b.lines, e.path) ?? b.line }, pid);
          }
          packData.push({ id: pid, pack, kind, values: values as Record<string, PackScalar | PackScalar[]>, source });
          break;
        }
        case 'evidence': {
          // YAML `source` is the issuer; `source` in the IR is the file:line location
          const { source: issuer, ...rest } = b.value as any;
          evidence.push({ ...rest, issuer, integrity: fileIntegrity(root, rest.ref), source });
          break;
        }
      }
    }
  }

  if (!limits) err('MODEL-NO-LIMITS', 'no os:limits block found; the limits of the machine (ISO 12100:2010, 5.3) are mandatory');

  // ---- identifiers and references
  const ids = new Map<string, Source>();
  const claim = (id: string, source: Source) => {
    const prev = ids.get(id);
    if (prev) err('MODEL-DUP-ID', `duplicate id "${id}" (also defined at ${prev.file}:${prev.line})`, source, id);
    else ids.set(id, source);
  };
  const lim = limits as Limits | null;
  lim?.zones.forEach((z) => claim(z.id, lim.source));
  hazards.forEach((h) => claim(h.id, h.source));
  measures.forEach((m) => claim(m.id, m.source));
  safetyFunctions.forEach((s) => { claim(s.id, s.source); s.subsystems.forEach((ss) => claim(ss.id, s.source)); });
  evidence.forEach((e) => claim(e.id, e.source));
  packData.forEach((x) => claim(x.id, x.source));

  const zoneIds = new Set(lim?.zones.map((z) => z.id) ?? []);
  const hazardIds = new Set(hazards.map((h) => h.id));
  const sfIds = new Set(safetyFunctions.map((s) => s.id));
  const phases = new Set<string>(lim?.phases ?? []);

  for (const h of hazards) {
    for (const z of h.zones) if (!zoneIds.has(z)) err('MODEL-REF', `hazard ${h.id}: zone "${z}" is not declared in os:limits zones`, h.source, h.id);
    for (const p of h.phases) if (lim && !phases.has(p)) err('MODEL-REF', `hazard ${h.id}: life-cycle phase "${p}" is not declared in os:limits phases`, h.source, h.id);
  }
  for (const m of measures) {
    for (const h of m.mitigates) if (!hazardIds.has(h)) err('MODEL-REF', `measure ${m.id}: mitigates unknown hazard "${h}"`, m.source, m.id);
    if (m.safety_function && !sfIds.has(m.safety_function)) err('MODEL-REF', `measure ${m.id}: unknown safety function "${m.safety_function}"`, m.source, m.id);
  }
  for (const s of safetyFunctions) {
    for (const h of s.hazards) if (!hazardIds.has(h)) err('MODEL-REF', `safety function ${s.id}: unknown hazard "${h}"`, s.source, s.id);
    for (const ss of s.subsystems) {
      const where = `safety function ${s.id} subsystem ${ss.id}`;
      if (ss.pl_declared) {
        if (!ss.reference) err('MODEL-SUBSYSTEM', `${where}: pl_declared requires a "reference" (data sheet / certificate)`, s.source, s.id);
        for (const k of ['category', 'channels', 'components', 'components_b', 'dc_avg_percent', 'ccf_score', 'ccf_measures', 'usage', 'test_rate_ratio', 'test_on_demand', 'test_channel_mttfd_years'] as const) {
          if (ss[k] !== undefined) err('MODEL-SUBSYSTEM', `${where}: "${k}" must not be combined with pl_declared`, s.source, s.id);
        }
        continue;
      }
      for (const k of ['category', 'channels', 'components'] as const) {
        if (ss[k] === undefined) err('MODEL-SUBSYSTEM', `${where}: either pl_declared or a designed subsystem with "${k}" is required`, s.source, s.id);
      }
      if (ss.pfh_declared !== undefined) err('MODEL-SUBSYSTEM', `${where}: pfh_declared belongs to a declared subsystem (pl_declared)`, s.source, s.id);
      if (ss.components_b && ss.channels !== 2) err('MODEL-SUBSYSTEM', `${where}: components_b requires channels: 2`, s.source, s.id);
      if (ss.ccf_score !== undefined && ss.ccf_measures) err('MODEL-SUBSYSTEM', `${where}: give either ccf_score or ccf_measures, not both`, s.source, s.id);
      for (const c of [...(ss.components ?? []), ...(ss.components_b ?? [])]) {
        const n = (c.mttfd_years !== undefined ? 1 : 0) + (c.b10d !== undefined ? 1 : 0);
        if (n !== 1) err('MODEL-SUBSYSTEM', `${where} component ${c.id}: give exactly one of mttfd_years or b10d`, s.source, s.id);
        if (c.b10d !== undefined && !ss.usage) err('MODEL-SUBSYSTEM', `${where} component ${c.id}: b10d requires the subsystem "usage" profile`, s.source, s.id);
      }
    }
  }

  const allIds = new Set(ids.keys());
  for (const e of evidence) {
    for (const x of e.supports ?? []) if (!allIds.has(x)) err('MODEL-REF', `evidence ${e.id}: supports unknown id "${x}"`, e.source, e.id);
    const p = resolve(root, e.ref);
    if (!(p === root || p.startsWith(root + '/'))) err('MODEL-REF', `evidence ${e.id}: ref "${e.ref}" points outside the machine project`, e.source, e.id);
  }

  const model: Model = { root, machine, limits: lim, hazards, measures, safetyFunctions, evidence, packData, packs, files };
  return { model: diagnostics.some((d) => d.severity === 'error') ? null : model, diagnostics };
}

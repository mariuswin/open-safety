// Sector pack resolution (Terraform-provider style): machine.yaml declares
// the packs it needs; only declared packs contribute rules and vocabulary.
// See docs/pack-contract.md for the contract enforced here.

import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Diagnostic, PackRef, ResolvedPack, PackManifest } from './types.ts';
import { parseYaml, YamlError } from './yaml.ts';
import { validate } from './validate.ts';

export const ENGINE_VERSION = '0.1.0';

/** Directives a pack's rule files must not contain: no code execution, no reaching outside the pack. */
const FORBIDDEN_DIRECTIVES = ['#script', '#include', '#external', '#theory', '#const', '#show'];
/** Packs report through pack_diag/7 and pack_check/5 only; they must not derive core output predicates. */
const FORBIDDEN_HEADS = /^\s*(diag|iso_diag|eu_diag|ehsr_addressed|ehsr_applies|route|annex_i|in_scope|risk|needs_reduction|sf_verified|sf_failed|sf_plr|sf_pl|hazard_plr|evidence_valid|evidence_usable|evidence_intact|evidence_expired|evidence_required|evidence_candidate|evidence_satisfied|evidence_gap|unusable_reason)\s*\(/;

type Ver = [number, number, number];

function parseVer(s: string): Ver | null {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(s.trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

function cmp(a: Ver, b: Ver): number {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

/** Space-separated comparators: >=1.2.0 <2.0.0, =1.0.0, ^0.1.0 (same major, or same minor for 0.x). */
export function satisfies(version: string, range: string): boolean {
  const v = parseVer(version);
  if (!v) return false;
  for (const tok of range.trim().split(/\s+/).filter(Boolean)) {
    const m = /^(>=|<=|>|<|=|\^)?(\d+\.\d+\.\d+)$/.exec(tok);
    if (!m) return false;
    const r = parseVer(m[2])!;
    const c = cmp(v, r);
    switch (m[1] ?? '=') {
      case '>=': if (c < 0) return false; break;
      case '<=': if (c > 0) return false; break;
      case '>': if (c <= 0) return false; break;
      case '<': if (c >= 0) return false; break;
      case '=': if (c !== 0) return false; break;
      case '^': {
        if (c < 0) return false;
        if (r[0] > 0 ? v[0] !== r[0] : v[0] !== 0 || v[1] !== r[1]) return false;
      }
    }
  }
  return true;
}

const SCALAR_TYPES = new Set(['integer', 'string', 'boolean']);

/** A pack data kind must be an object schema whose fields are ASP-representable scalars or arrays of them. */
function checkDataKind(kind: string, def: unknown): string[] {
  const out: string[] = [];
  if (!/^[a-z][a-z0-9_]*$/.test(kind)) out.push('kind must be a slug');
  const d = def as { description?: unknown; schema?: Record<string, any> };
  if (typeof d?.description !== 'string') out.push('needs a description');
  const sc = d?.schema;
  if (!sc || sc.type !== 'object' || typeof sc.properties !== 'object') { out.push('schema must be {type: object, properties: {...}}'); return out; }
  for (const [k, p] of Object.entries(sc.properties as Record<string, any>)) {
    if (['id', 'pack', 'kind'].includes(k)) { out.push(`field "${k}" is reserved`); continue; }
    if (p?.$ref) continue; // core $defs (id, text, slug) are strings
    const t = p?.type === 'array' ? p.items?.type ?? (p.items?.$ref ? 'string' : undefined) : p?.type ?? (p?.enum ? 'string' : undefined);
    if (!SCALAR_TYPES.has(t)) out.push(`field "${k}": type must be integer, string, boolean or an array of those (ASP has no reals; scale to integer units such as mm or ms)`);
  }
  return out;
}

export function loadPack(ref: PackRef, machineRoot: string): { pack: ResolvedPack | null; diagnostics: Diagnostic[] } {
  const diagnostics: Diagnostic[] = [];
  const src = { file: 'machine.yaml', line: 1 };
  const err = (code: string, message: string) =>
    diagnostics.push({ severity: 'error', code, clause: 'open-safety pack contract v0 (docs/pack-contract.md)', message, subject: ref.name, source: src, origin: 'loader' });

  const dir = resolve(machineRoot, ref.source.replace(/^path:/, ''));
  const manifestPath = join(dir, 'pack.yaml');
  if (!existsSync(manifestPath)) {
    err('PACK-NOT-FOUND', `pack "${ref.name}": no pack.yaml at ${manifestPath}`);
    return { pack: null, diagnostics };
  }
  let manifest: PackManifest;
  try {
    manifest = parseYaml(readFileSync(manifestPath, 'utf8')) as unknown as PackManifest;
  } catch (e) {
    err('PACK-MANIFEST', `pack "${ref.name}": ${e instanceof YamlError ? e.message : String(e)}`);
    return { pack: null, diagnostics };
  }
  const schemaErrors = validate(manifest, 'packManifest');
  if (schemaErrors.length) {
    for (const e of schemaErrors) err('PACK-MANIFEST', `pack "${ref.name}" pack.yaml ${e.path || '/'}: ${e.message}`);
    return { pack: null, diagnostics };
  }
  if (manifest.name !== ref.name) err('PACK-NAME', `machine.yaml declares pack "${ref.name}" but pack.yaml is named "${manifest.name}"`);
  if (ref.version && !satisfies(manifest.version, ref.version)) err('PACK-VERSION', `pack "${ref.name}" is version ${manifest.version}, machine.yaml requires ${ref.version}`);
  if (!satisfies(ENGINE_VERSION, manifest.engine)) err('PACK-ENGINE', `pack "${ref.name}" requires engine ${manifest.engine}, this is ${ENGINE_VERSION}`);

  for (const [kind, def] of Object.entries(manifest.data ?? {})) {
    for (const m of checkDataKind(kind, def)) err('PACK-MANIFEST', `pack "${ref.name}" pack.yaml /data/${kind}: ${m}`);
  }

  const ruleFiles: string[] = [];
  for (const rel of manifest.rules) {
    const p = join(dir, rel);
    if (!existsSync(p)) { err('PACK-RULES', `pack "${ref.name}": rule file ${rel} not found`); continue; }
    const text = readFileSync(p, 'utf8');
    text.split('\n').forEach((line, i) => {
      const code = line.replace(/%.*$/, '');
      for (const d of FORBIDDEN_DIRECTIVES) {
        if (code.includes(d)) err('PACK-FORBIDDEN', `pack "${ref.name}" ${rel}:${i + 1}: directive ${d} is not allowed in pack rules`);
      }
      if (FORBIDDEN_HEADS.test(code) || /^\s*in_scope\b/.test(code)) {
        err('PACK-FORBIDDEN', `pack "${ref.name}" ${rel}:${i + 1}: packs must not derive core output predicates; report through pack_check/5, pack_diag/7 and pack_requires_evidence/4`);
      }
    });
    ruleFiles.push(p);
  }
  if (diagnostics.length) return { pack: null, diagnostics };
  return { pack: { manifest, dir, ruleFiles }, diagnostics };
}

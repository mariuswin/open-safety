// Minimal JSON Schema validator for the keyword subset used in
// schema/open-safety.schema.json. Zero dependencies, deterministic messages.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

type Schema = { [k: string]: any };

export const SCHEMA_PATH = fileURLToPath(new URL('../schema/open-safety.schema.json', import.meta.url));
export const SCHEMA: Schema = JSON.parse(readFileSync(SCHEMA_PATH, 'utf8'));

export interface SchemaError {
  path: string;
  message: string;
}

function typeOf(v: unknown): string {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  if (typeof v === 'number') return Number.isInteger(v) ? 'integer' : 'number';
  return typeof v;
}

function typeMatches(v: unknown, t: string): boolean {
  const actual = typeOf(v);
  if (t === 'number') return actual === 'number' || actual === 'integer';
  return actual === t;
}

function resolve(s: Schema): Schema {
  let cur = s;
  while (cur.$ref) {
    const m = /^#\/\$defs\/(.+)$/.exec(cur.$ref);
    if (!m || !SCHEMA.$defs[m[1]]) throw new Error(`unresolvable $ref ${cur.$ref}`);
    // keywords next to $ref (e.g. description) are annotations only here
    cur = SCHEMA.$defs[m[1]];
  }
  return cur;
}

function fmt(v: unknown): string {
  return JSON.stringify(v);
}

function check(value: unknown, schemaIn: Schema, path: string, errors: SchemaError[]): void {
  const schema = resolve(schemaIn);
  if ('const' in schema && value !== schema.const) {
    errors.push({ path, message: `must be ${fmt(schema.const)}` });
    return;
  }
  if (schema.enum && !schema.enum.includes(value)) {
    errors.push({ path, message: `must be one of ${schema.enum.map(fmt).join(', ')} (got ${fmt(value)})` });
    return;
  }
  if (schema.type) {
    const types: string[] = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some((t) => typeMatches(value, t))) {
      errors.push({ path, message: `must be of type ${types.join(' | ')} (got ${typeOf(value)})` });
      return;
    }
  }
  if (typeof value === 'string' && schema.pattern && !new RegExp(schema.pattern).test(value)) {
    errors.push({ path, message: `must match ${schema.pattern} (got ${fmt(value)})` });
  }
  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) errors.push({ path, message: `must be >= ${schema.minimum}` });
    if (schema.maximum !== undefined && value > schema.maximum) errors.push({ path, message: `must be <= ${schema.maximum}` });
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) errors.push({ path, message: `must have at least ${schema.minItems} item(s)` });
    if (schema.items) value.forEach((item, i) => check(item, schema.items, `${path}/${i}`, errors));
  }
  if (typeOf(value) === 'object') {
    const obj = value as Record<string, unknown>;
    for (const r of schema.required ?? []) {
      if (!(r in obj) || obj[r] === null) errors.push({ path: path || '/', message: `missing required field "${r}"` });
    }
    const props: Schema = schema.properties ?? {};
    for (const [k, v] of Object.entries(obj)) {
      if (k in props) {
        if (v !== null || (props[k] && resolve(props[k]).type === 'null')) check(v, props[k], `${path}/${k}`, errors);
      } else if (schema.additionalProperties === false) {
        errors.push({ path: `${path}/${k}`, message: `unknown field "${k}" (allowed: ${Object.keys(props).join(', ')})` });
      }
    }
  }
}

/** Validate `value` against `#/$defs/<def>`. */
export function validate(value: unknown, def: string): SchemaError[] {
  if (!SCHEMA.$defs[def]) throw new Error(`unknown schema definition ${def}`);
  const errors: SchemaError[] = [];
  check(value, { $ref: `#/$defs/${def}` }, '', errors);
  return errors;
}

/** Validate `value` against an inline schema (pack data schemas); `$ref`s resolve against the core `$defs`. */
export function validateSchema(value: unknown, schema: Record<string, unknown>): SchemaError[] {
  const errors: SchemaError[] = [];
  check(value, schema, '', errors);
  return errors;
}

export const BLOCK_KINDS: Record<string, string> = {
  limits: 'limits',
  hazard: 'hazard',
  measure: 'measure',
  'safety-function': 'safetyFunction',
  evidence: 'evidence',
  'pack-data': 'packData',
};

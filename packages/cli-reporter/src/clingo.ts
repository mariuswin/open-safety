// Run clingo and parse its JSON output into plain JS values.

import { spawnSync } from 'node:child_process';

export type Term = string | number | { name: string; args: Term[] };

/** Parse one clingo symbol, e.g. diag(error,"X","Y",h1,"","msg"). Strings and constants both become JS strings. */
export function parseTerm(src: string): Term {
  let i = 0;
  const ws = () => { while (src[i] === ' ') i++; };
  function term(): Term {
    ws();
    if (src[i] === '"') {
      let s = '';
      i++;
      while (src[i] !== '"') {
        if (i >= src.length) throw new Error(`unterminated string in ${src}`);
        if (src[i] === '\\') {
          const n = src[i + 1];
          s += n === 'n' ? '\n' : n;
          i += 2;
        } else s += src[i++];
      }
      i++;
      return s;
    }
    if (src[i] === '(') {
      // tuple
      i++;
      const args: Term[] = [];
      ws();
      if (src[i] !== ')') for (;;) { args.push(term()); ws(); if (src[i] === ',') { i++; continue; } break; }
      i++;
      return { name: '', args };
    }
    const m = /^-?[A-Za-z0-9_']+/.exec(src.slice(i));
    if (!m) throw new Error(`cannot parse clingo symbol at ${i}: ${src}`);
    i += m[0].length;
    const name = m[0];
    if (/^-?\d+$/.test(name)) return Number(name);
    ws();
    if (src[i] !== '(') return name;
    i++;
    const args: Term[] = [];
    ws();
    if (src[i] !== ')') for (;;) { args.push(term()); ws(); if (src[i] === ',') { i++; continue; } break; }
    if (src[i] !== ')') throw new Error(`expected ) at ${i}: ${src}`);
    i++;
    return { name, args };
  }
  const t = term();
  return t;
}

export interface Atom { name: string; args: Term[] }

export interface ClingoResult {
  ok: boolean;
  satisfiable: boolean;
  atoms: Atom[];
  error?: string;
  version: string;
}

export function clingoVersion(): string {
  const r = spawnSync('clingo', ['--version'], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.split('\n')[0].trim() : 'unavailable';
}

export function runClingo(files: string[]): ClingoResult {
  const version = clingoVersion();
  const r = spawnSync('clingo', ['--outf=2', '--models=1', ...files], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.error) return { ok: false, satisfiable: false, atoms: [], version, error: `cannot run clingo: ${r.error.message} (are you inside \`nix develop\`?)` };
  // exit codes: 10 SAT, 20 UNSAT, 30 SAT+exhausted; 1/65/... errors
  if (![10, 20, 30].includes(r.status ?? -1)) return { ok: false, satisfiable: false, atoms: [], version, error: `clingo failed (exit ${r.status}):\n${r.stderr}${r.stdout}` };
  const out = JSON.parse(r.stdout);
  const sat = out.Result === 'SATISFIABLE' || out.Result === 'OPTIMUM FOUND';
  if (!sat) return { ok: false, satisfiable: false, atoms: [], version, error: 'the rule program has no answer set (contradictory facts/rules)' };
  const values: string[] = out.Call?.[0]?.Witnesses?.[0]?.Value ?? [];
  const atoms = values.map((v) => {
    const t = parseTerm(v);
    return typeof t === 'object' ? { name: t.name, args: t.args } : { name: String(t), args: [] };
  });
  return { ok: true, satisfiable: true, atoms, version };
}

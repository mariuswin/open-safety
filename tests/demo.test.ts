import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { check } from '../packages/cli-reporter/src/check.ts';
import { CLI, demoCopy } from './helpers.ts';

test('demo machine passes end to end', () => {
  const r = check(demoCopy());
  const errors = r.diagnostics.filter((d) => d.severity === 'error');
  assert.deepEqual(errors, []);
  assert.ok(r.ok);

  // Lean: both safety functions evaluated and proved
  const sf1 = r.lean!.results.find((x) => x.id === 'SF-01')!;
  assert.equal(sf1.plr, 'd');
  assert.equal(sf1.achieved, 'd');
  assert.equal(sf1.pfh_hi, '1.50e-7');
  assert.equal(sf1.proved, true);
  assert.equal(r.lean!.results.length, 2);
  assert.ok(r.lean!.results.every((x) => x.proved));
  // hazard -> PLr: one proved theorem per hazard, and every machine theorem passes the axiom audit
  assert.deepEqual(r.lean!.hazards.map((h) => `${h.id}:${h.plr}`), ['H-01:d', 'H-02:d', 'H-03:e', 'H-04:d', 'H-05:d', 'H-06:c']);
  assert.equal(r.lean!.theorems.length, 12);
  assert.ok(r.lean!.theorems.every((t) => t.proved && !t.axioms.includes('sorryAx')));

  // Clingo: ISO 12100 estimation and EU applicability
  const h3 = r.asp!.risks.filter((x) => x.hazard === 'H-03');
  assert.deepEqual(h3.map((x) => `${x.when}:${x.level}`).sort(), ['initial:high', 'residual:low']);
  assert.ok(r.asp!.inScope);
  assert.deepEqual(r.asp!.routes.map((x) => x.id), ['module_a']);
  for (const e of ['1.2.1', '1.2.4.3', '1.4.2.2']) {
    assert.ok(r.asp!.ehsrApplies.includes(e), `${e} applicable`);
    assert.ok(r.asp!.ehsrAddressed.some((a) => a.ehsr === e), `${e} addressed`);
  }
  assert.ok(r.asp!.packChecks.every((c) => c.status === 'pass'));
});

test('CLI dossier writes a CE dossier draft and exits 0', () => {
  const dir = demoCopy();
  const out = join(dir, 'dossier.md');
  const p = spawnSync(process.execPath, [CLI, 'dossier', dir, '--out', out], { encoding: 'utf8' });
  assert.equal(p.status, 0, p.stdout + p.stderr);
  assert.ok(existsSync(out));
  const md = readFileSync(out, 'utf8');
  assert.match(md, /# CE technical documentation — DRAFT/);
  assert.match(md, /not a certificate/);
  assert.match(md, /PASS — theorem `Machine.sf_1_meets_PLr` proved/);
  assert.match(md, /\| H-03 \| serious \/ frequent \/ high \/ impossible \| S2 F2 P2 \| e \| `Machine.hz_3_PLr` ✔ proved \|/);
  assert.match(md, /PLr covers every hazard \| `Machine.sf_1_covers_hazards` ✔ proved/);
  assert.match(md, /internal production control \(module A\)/);
  assert.match(md, /\| 1\.2\.4\.3 \| Emergency stop \| SF-02 \|/);
  // deterministic: a second run produces the identical file
  spawnSync(process.execPath, [CLI, 'dossier', dir, '--out', out], { encoding: 'utf8' });
  assert.equal(readFileSync(out, 'utf8'), md);
});

test('CLI check --json is machine readable', () => {
  const p = spawnSync(process.execPath, [CLI, 'check', demoCopy(), '--json'], { encoding: 'utf8' });
  assert.equal(p.status, 0, p.stderr);
  const j = JSON.parse(p.stdout);
  assert.equal(j.ok, true);
  assert.equal(j.safetyFunctions.length, 2);
});

test('CLI context briefs agents with locations and rules', () => {
  const p = spawnSync(process.execPath, [CLI, 'context', demoCopy()], { encoding: 'utf8' });
  assert.equal(p.status, 0, p.stderr);
  assert.match(p.stdout, /NEVER edit generated artifacts/);
  assert.match(p.stdout, /safety\/04-safety-functions\.md — SF-01@\d+/);
});

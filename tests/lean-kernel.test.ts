// The Lean kernel library builds (which re-checks every theorem and data check in
// packages/iso13849-lean/OpenSafety) and the compiler output is stable.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildKernel, compileLean, KERNEL_DIR } from '../packages/iso13849-lean/src/index.ts';
import { loadProject } from '../packages/core-schema/src/index.ts';
import { demoCopy } from './helpers.ts';

test('kernel library builds with all proofs', () => {
  const r = buildKernel();
  assert.ok(r.ok, r.output);
  assert.doesNotMatch(r.output, /sorry/);
});

test('kernel sources contain no sorry / axioms / native_decide', () => {
  for (const f of ['Basic', 'PLr', 'Achieved', 'Report']) {
    const src = readFileSync(join(KERNEL_DIR, 'OpenSafety', 'ISO13849', `${f}.lean`), 'utf8');
    assert.doesNotMatch(src, /\bsorry\b|\baxiom\b|native_decide/, f);
  }
});

test('compiler emits one fixed-shape theorem per safety function', () => {
  const { model } = loadProject(demoCopy());
  const { text, theoremLines } = compileLean(model!);
  assert.equal(theoremLines.size, 2);
  assert.match(text, /theorem sf_1_meets_PLr : \(evaluate sf_1\)\.pass = true := by decide/);
  assert.match(text, /\.b10d 2000000 \{ daysPerYear := 220, hoursPerDay := 8, cycleSeconds := 960 \}/);
  assert.match(text, /dcPermille := 900/);
});

// The Lean kernel library builds (which re-checks every theorem and data check in
// packages/iso13849-lean/OpenSafety) and the compiler output is stable.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildKernel, compileLean, KERNEL_DIR, ratLit } from '../packages/iso13849-lean/src/index.ts';
import { loadProject } from '../packages/core-schema/src/index.ts';
import { demoCopy } from './helpers.ts';

test('kernel library builds with all proofs', () => {
  const r = buildKernel();
  assert.ok(r.ok, r.output);
  assert.doesNotMatch(r.output, /sorry/);
});

test('kernel sources contain no sorry / axioms / native_decide', () => {
  for (const f of ['Basic', 'PLr', 'Markov', 'PFH', 'Achieved', 'Report']) {
    const src = readFileSync(join(KERNEL_DIR, 'OpenSafety', 'ISO13849', `${f}.lean`), 'utf8');
    assert.doesNotMatch(src, /\bsorry\b|\baxiom\b|native_decide/, f);
  }
});

test('compiler emits one fixed-shape theorem per safety function', () => {
  const { model } = loadProject(demoCopy());
  const { text, theoremLines } = compileLean(model!);
  assert.equal(theoremLines.size, 2);
  assert.match(text, /theorem sf_1_meets_PLr : \(evaluate edition sf_1\)\.pass = true := by decide \+kernel/);
  assert.match(text, /def edition : Edition := \.e2023/);
  assert.match(text, /\.b10d \(2000000 : Rat\) \{ daysPerYear := \(220 : Rat\), hoursPerDay := \(8 : Rat\), cycleSeconds := \(960 : Rat\) \}/);
  assert.match(text, /pfh := |\.declared \.e \(some \(\(231 : Rat\) \/ 100000000000\)\)/);
});

test('numbers become exact rationals from their decimal form', () => {
  assert.equal(ratLit(2.31e-9, 'x'), '((231 : Rat) / 100000000000)');
  assert.equal(ratLit(0.9, 'x'), '((9 : Rat) / 10)');
  assert.equal(ratLit(99.5, 'x'), '((995 : Rat) / 10)');
  assert.equal(ratLit(1300000, 'x'), '(1300000 : Rat)');
  assert.equal(ratLit(1e21, 'x'), '(1000000000000000000000 : Rat)');
  assert.throws(() => ratLit(-1, 'x'));
});

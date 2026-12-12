// The Lean kernel library builds (which re-checks every theorem and data check in
// packages/iso13849-lean/OpenSafety) and the compiler output is stable.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildKernel, compileLean, compileLeanPLr, KERNEL_DIR, parseAxioms, ratLit } from '../packages/iso13849-lean/src/index.ts';
import { loadProject } from '../packages/core-schema/src/index.ts';
import { demoCopy } from './helpers.ts';

test('kernel library builds with all proofs', () => {
  const r = buildKernel();
  assert.ok(r.ok, r.output);
  assert.doesNotMatch(r.output, /sorry/);
});

test('kernel sources contain no sorry / axioms / native_decide', () => {
  for (const f of ['Basic', 'PLr', 'Hazard', 'Markov', 'PFH', 'Achieved', 'Report', 'Spec']) {
    const src = readFileSync(join(KERNEL_DIR, 'OpenSafety', 'ISO13849', `${f}.lean`), 'utf8');
    assert.doesNotMatch(src, /\bsorry\b|\baxiom\b|native_decide/, f);
  }
});

test('compiler emits fixed-shape theorems per hazard and safety function', () => {
  const { model } = loadProject(demoCopy());
  const pass1 = compileLeanPLr(model!);
  assert.match(pass1, /#eval OpenSafety\.ISO13849\.Report\.emitPLr edition \[hz_1, hz_2, hz_3, hz_4, hz_5, hz_6\] \[sf_1, sf_2\]/);
  assert.doesNotMatch(pass1, /theorem/);
  const P = { s: 'S2', f: 'F2', p: 'P1' } as const;
  const plr = { hazards: model!.hazards.map((h) => ({ id: h.id, params: P, plr: 'd' })), safety_functions: model!.safetyFunctions.map((sf) => ({ id: sf.id, params: P, declared: true, plr: 'd' })) };
  const { text, theoremLines, theorems } = compileLean(model!, plr);
  assert.equal(theorems.length, 6 + 2 * 3);
  assert.equal(theoremLines.size, theorems.length);
  assert.match(text, /def hz_1 : Hazard := \{ id := "H-01", initial := ⟨\.serious, \.frequent, \.medium, \.possible⟩ \}/);
  assert.match(text, /risk := some ⟨\.S2, \.F2, \.P1⟩, occurrenceLow := false,\n  hazards := \[hz_1, hz_2\],/);
  assert.match(text, /theorem hz_1_PLr : hazardParams hz_1 = ⟨\.S2, \.F2, \.P1⟩ ∧ hazardPLr hz_1 = \.d := by decide/);
  assert.match(text, /theorem sf_1_meets_PLr : \(evaluate edition sf_1\)\.pass = true := by decide \+kernel/);
  assert.match(text, /theorem sf_1_covers_hazards : .* := pass_covers_hazards edition sf_1 sf_1_meets_PLr \(by decide\)/);
  assert.match(text, /#print axioms sf_2_covers_hazards/);
  assert.match(text, /def edition : Edition := \.e2023/);
  assert.match(text, /\.b10d \(2000000 : Rat\) \{ daysPerYear := \(220 : Rat\), hoursPerDay := \(8 : Rat\), cycleSeconds := \(960 : Rat\) \}/);
  assert.match(text, /\.declared \.e \(some \(\(231 : Rat\) \/ 100000000000\)\)/);
});

test('axiom audit parses #print axioms output', () => {
  const ax = parseAxioms("'Machine.a' does not depend on any axioms\n'Machine.b' depends on axioms: [propext, sorryAx]\n");
  assert.deepEqual(ax.get('Machine.a'), []);
  assert.deepEqual(ax.get('Machine.b'), ['propext', 'sorryAx']);
});

test('numbers become exact rationals from their decimal form', () => {
  assert.equal(ratLit(2.31e-9, 'x'), '((231 : Rat) / 100000000000)');
  assert.equal(ratLit(0.9, 'x'), '((9 : Rat) / 10)');
  assert.equal(ratLit(99.5, 'x'), '((995 : Rat) / 10)');
  assert.equal(ratLit(1300000, 'x'), '(1300000 : Rat)');
  assert.equal(ratLit(1e21, 'x'), '(1000000000000000000000 : Rat)');
  assert.throws(() => ratLit(-1, 'x'));
});

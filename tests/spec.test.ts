// The kernel's tables and formulas are checked against an independent
// specification (OpenSafety/ISO13849/Spec.lean, written from the normative
// clauses and docs/pfh-model.md) and against Annex K anchor points
// (OpenSafetyTests/AnnexK.lean). These tests make sure the proofs exist, rest
// only on the standard axioms, and actually catch a wrong implementation.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ALLOWED_AXIOMS, KERNEL_DIR, parseAxioms } from '../packages/iso13849-lean/src/index.ts';

const SPEC_THEOREMS = [
  'plOfPFH_complete', 'plOfPFH_sound', 'plOfPFH_none', 'plOfPFH_e_lower', 'plOfPFH_antitone', 'maxPFH_is_bandHi',
  'bands_contiguous', 'bands_nonempty', 'dcBand_spec', 'dc_key_lower', 'dc_key_in_band', 'mttfdBand_sound',
  'mttfdCap_spec', 'maxPL_spec', 'capped_le_max', 'b10d_mttfd', 'b10d_t10d', 'nop_spec', 'symmetrise_spec',
  'symmetrise_equal', 'mission_spec', 'beta_spec', 'demand_spec', 'cat2_test_spec', 'dc_keys_spec', 'margin_spec',
  'catB1_spec', 'cat34Model_spec', 'cat2Model_spec', 'cat23_dc_high_as_medium',
].map((t) => `OpenSafety.ISO13849.Spec.${t}`);
const HAZARD_THEOREMS = ['requiredPL_mono', 'joinAll_covers', 'joinAll_PLr_covers', 'hazardPLr_serious_atLeast_c', 'pass_covers_hazards', 'pass_sound']
  .map((t) => `OpenSafety.ISO13849.${t}`);

const lake = (args: string[], cwd = KERNEL_DIR) => spawnSync('lake', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

test('Annex K anchor theorems: 24 points, each proved by the kernel', () => {
  const r = lake(['build', 'OpenSafetyTests']);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const src = readFileSync(join(KERNEL_DIR, 'OpenSafetyTests', 'AnnexK.lean'), 'utf8');
  assert.equal([...src.matchAll(/^theorem anchor_\w+ : Matches .* := by decide \+kernel$/gm)].length, 24);
  assert.doesNotMatch(src, /\bsorry\b|\baxiom\b|native_decide/);
});

test('spec refinement theorems exist and rest only on the standard axioms', () => {
  const dir = mkdtempSync(join(tmpdir(), 'open-safety-spec-'));
  const file = join(dir, 'Axioms.lean');
  const names = [...SPEC_THEOREMS, ...HAZARD_THEOREMS, 'OpenSafetyTests.AnnexK.kernel_PL_conservative', 'OpenSafetyTests.AnnexK.anchor_3L_3'];
  writeFileSync(file, ['import OpenSafety', 'import OpenSafetyTests', ...names.map((n) => `#print axioms ${n}`)].join('\n'));
  const r = lake(['env', 'lean', file]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const ax = parseAxioms(r.stdout);
  for (const n of names) {
    assert.ok(ax.has(n), `missing theorem ${n}`);
    assert.deepEqual(ax.get(n)!.filter((a) => !ALLOWED_AXIOMS.has(a)), [], n);
  }
});

test('a wrong threshold or model rate in the implementation breaks the spec proofs', () => {
  // copy the kernel package (with its build cache) and introduce two typos
  const dir = mkdtempSync(join(tmpdir(), 'open-safety-mut-'));
  cpSync(KERNEL_DIR, dir, { recursive: true, filter: (s) => !s.includes('OpenSafetyTests') });
  const pfh = join(dir, 'OpenSafety', 'ISO13849', 'PFH.lean');
  let src = readFileSync(pfh, 'utf8');
  const band = '  else if pfh < 1 / 1000000 then some .d';
  const rate = '    ⟨1, 2, l, false⟩, ⟨2, 0, d, true⟩ ]';
  assert.ok(src.includes(band) && src.includes(rate));
  src = src.replace(band, '  else if pfh < 2 / 1000000 then some .d').replace(rate, '    ⟨1, 2, 2 * l, false⟩, ⟨2, 0, d, true⟩ ]');
  writeFileSync(pfh, src);
  const r = lake(['build', 'OpenSafety.ISO13849.Spec'], dir);
  const out = r.stdout + r.stderr;
  assert.notEqual(r.status, 0);
  assert.match(out, /error: OpenSafety\/ISO13849\/Spec\.lean:\d+:\d+:/);
  // the band typo is caught by the band theorems, the rate typo by the model theorem
  const lines = [...out.matchAll(/error: OpenSafety\/ISO13849\/Spec\.lean:(\d+):\d+:/g)].map((m) => Number(m[1]));
  const spec = readFileSync(join(KERNEL_DIR, 'OpenSafety', 'ISO13849', 'Spec.lean'), 'utf8').split('\n');
  const owner = (line: number) => { for (let i = line - 1; i >= 0; i--) { const m = /^theorem (\w+)/.exec(spec[i]); if (m) return m[1]; } return '?'; };
  const broken = new Set(lines.map(owner));
  assert.ok([...broken].some((t) => t.startsWith('plOfPFH_')), `band typo not caught: ${[...broken]}`);
  assert.ok(broken.has('cat34Model_spec'), `rate typo not caught: ${[...broken]}`);
});

// Validation of the kernel's PFH models against published reference values.
//
// The values below are a handful of anchor points of ISO 13849-1 Annex K as
// published in the IFA's public "PLC disc" (https://maschinen.ifa.dguv.de/plc).
// They are TEST FIXTURES ONLY: the kernel computes PFH from Markov models and
// never reads these numbers. The full grid (208 points) was checked once during
// development; see docs/pfh-model.md.
//
// Acceptance: the kernel-proved upper bound is never below the reference value
// (conservative) and at most the documented deviation above it.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { KERNEL_DIR, buildKernel } from '../packages/iso13849-lean/src/index.ts';

type Col = { cat: string; dc: string; maxDev: number };
const COLS: Record<string, Col> = {
  B: { cat: '.B', dc: '.none', maxDev: 0.01 },
  '1': { cat: '.one', dc: '.none', maxDev: 0.01 },
  '2L': { cat: '.two', dc: '.low', maxDev: 0.06 },
  '2M': { cat: '.two', dc: '.medium', maxDev: 0.06 },
  '3L': { cat: '.three', dc: '.low', maxDev: 0.30 }, // known conservative gap, see docs/pfh-model.md
  '3M': { cat: '.three', dc: '.medium', maxDev: 0.07 },
  '4H': { cat: '.four', dc: '.high', maxDev: 0.04 },
};

// [column, MTTFd years, reference PFH per hour]
const ANCHORS: [string, number, number][] = [
  ['B', 3, 3.80e-5], ['B', 10, 1.14e-5],
  ['1', 30, 3.80e-6], ['1', 100, 1.14e-6],
  ['2L', 3, 2.58e-5], ['2L', 10, 7.18e-6], ['2L', 30, 2.06e-6], ['2L', 100, 5.28e-7],
  ['2M', 3, 1.99e-5], ['2M', 10, 5.14e-6], ['2M', 30, 1.21e-6], ['2M', 100, 2.29e-7],
  ['3L', 3, 1.26e-5], ['3L', 10, 3.21e-6], ['3L', 30, 6.94e-7], ['3L', 100, 1.01e-7],
  ['3M', 3, 6.09e-6], ['3M', 10, 1.36e-6], ['3M', 30, 2.65e-7], ['3M', 100, 4.29e-8],
  ['4H', 30, 9.54e-8], ['4H', 100, 2.47e-8], ['4H', 200, 1.19e-8], ['4H', 2500, 9.06e-10],
];

test('kernel PFH is conservative and close to the published Annex K values', () => {
  assert.ok(buildKernel().ok);
  const dir = mkdtempSync(join(tmpdir(), 'open-safety-annexk-'));
  const file = join(dir, 'AnnexK.lean');
  writeFileSync(file, [
    'import OpenSafety', 'open OpenSafety.ISO13849',
    'def r (c : Category) (m : Rat) (d : DCBand) : String := Report.sci (pfhBounds c m d).2 true',
    `#eval IO.println (String.intercalate "\\n" [${ANCHORS.map(([c, m]) => `r ${COLS[c].cat} ${m} ${COLS[c].dc}`).join(', ')}])`,
  ].join('\n'));
  const p = spawnSync('lake', ['env', 'lean', file], { cwd: KERNEL_DIR, encoding: 'utf8' });
  assert.equal(p.status, 0, p.stdout + p.stderr);
  const values = p.stdout.trim().split('\n').map(Number);
  assert.equal(values.length, ANCHORS.length);
  ANCHORS.forEach(([c, m, ref], i) => {
    const ratio = values[i] / ref;
    assert.ok(ratio >= 1, `${c} MTTFd ${m}: kernel ${values[i]} is below the reference ${ref} (not conservative)`);
    assert.ok(ratio <= 1 + COLS[c].maxDev, `${c} MTTFd ${m}: kernel ${values[i]} deviates ${((ratio - 1) * 100).toFixed(1)} % from ${ref}`);
  });
});

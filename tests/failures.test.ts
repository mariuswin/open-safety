// Mutation tests: break the demo model in one specific way and assert that the
// right reasoner reports the right clause-referenced diagnostic at the right place.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, cpSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { check } from '../packages/cli-reporter/src/check.ts';
import { CLI, EXAMPLE_PACK, demoCopy, edit, replaceOnce } from './helpers.ts';

const SF = 'safety/04-safety-functions.md';
const HZ = 'safety/02-hazards.md';
const MS = 'safety/03-measures.md';

function codes(r: ReturnType<typeof check>) {
  return r.diagnostics.filter((d) => d.severity === 'error').map((d) => d.code);
}

test('Lean: weaker output subsystem -> PL below PLr, theorem not provable', () => {
  const dir = demoCopy();
  // SF01-OUT: category 3 two-channel -> category 1 single channel
  edit(dir, SF, replaceOnce('    device: contactor\n    description: K1 and K2 in series, mirror contacts read back by the relay (EDM)\n    category: 3\n    channels: 2',
    '    device: contactor\n    description: single contactor\n    category: 1\n    channels: 1'));
  const r = check(dir);
  assert.equal(r.ok, false);
  const sf1 = r.lean!.results.find((x) => x.id === 'SF-01')!;
  assert.equal(sf1.achieved, 'c');
  assert.equal(sf1.proved, false);
  const d = r.diagnostics.find((x) => x.code === 'ISO13849-PL-BELOW-PLR')!;
  assert.equal(d.subject, 'SF-01');
  assert.equal(d.origin, 'lean');
  assert.match(d.clause, /ISO 13849-1/);
  assert.equal(d.source?.file, SF);
  // the failed verification propagates into the EU applicability result
  const ehsr = r.diagnostics.filter((x) => x.code === 'EU2023/1230-EHSR').map((x) => x.subject).sort();
  assert.deepEqual(ehsr, ['1.2.1', '1.4.2.2']);
});

test('Lean: category 3 with one channel violates the architecture', () => {
  const dir = demoCopy();
  edit(dir, SF, replaceOnce('    category: 3\n    channels: 2', '    category: 3\n    channels: 1'));
  const r = check(dir);
  assert.ok(codes(r).includes('ISO13849-ARCH-CHANNELS'));
  assert.equal(r.lean!.results.find((x) => x.id === 'SF-01')!.proved, false);
});

test('Lean: low CCF score for category 3 (declared score)', () => {
  const dir = demoCopy();
  edit(dir, SF, replaceOnce('    ccf_score: 75', '    ccf_score: 50'));
  const r = check(dir);
  const d = r.diagnostics.find((x) => x.code === 'ISO13849-CCF')!;
  assert.ok(d);
  assert.equal(d.related, 'SF01-OUT');
  assert.match(d.clause, /ISO 13849-1:2023, Annex F/);
});

test('Lean: CCF score computed from measures (Annex F points)', () => {
  const dir = demoCopy();
  edit(dir, SF, replaceOnce('ccf_measures: [separation, design_protection, well_tried, competence, emc_contamination]', 'ccf_measures: [separation, design_protection, well_tried, competence]'));
  const r = check(dir);
  const d = r.diagnostics.find((x) => x.code === 'ISO13849-CCF')!;
  assert.equal(d.related, 'SF01-IN');
  assert.match(d.message, /model has 40/);
});

test('Lean: DCavg is computed from component DC values (Annex E)', () => {
  const r = check(demoCopy());
  const ss = r.lean!.results.find((x) => x.id === 'SF-01')!.subsystems.find((x) => x.id === 'SF01-IN')!;
  assert.equal(ss.dc_percent, '67.4');
  assert.equal(ss.dc_band, 'low');
  assert.equal(ss.pfh_hi, '1.03e-7');
  assert.equal(ss.pl, 'd');
});

test('Lean: unequal channels are symmetrised (Annex D)', () => {
  const dir = demoCopy();
  edit(dir, SF, replaceOnce('      - id: K1e\n        b10d: 1300000\n', '      - id: K1e\n        b10d: 1300000\n    components_b:\n      - id: K2e\n        mttfd_years: 20\n'));
  const r = check(dir);
  const ss = r.lean!.results.find((x) => x.id === 'SF-02')!.subsystems.find((x) => x.id === 'SF02-OUT')!;
  // channels capped to 100 y and 20 y: 2/3 (100 + 20 - 1/(1/100 + 1/20)) = 68.9 y
  assert.equal(ss.mttfd_years, '68.8');
});

test('Lean: T10d shorter than the mission time is a warning', () => {
  const dir = demoCopy();
  edit(dir, SF, replaceOnce('        b10d: 2000000', '        b10d: 100000'));
  const r = check(dir);
  const d = r.diagnostics.find((x) => x.code === 'ISO13849-T10D')!;
  assert.equal(d.severity, 'warning');
  assert.match(d.message, /B1/);
  assert.match(d.clause, /Annex C/);
});

test('Lean: category 2 needs test rate and test channel data', () => {
  const dir = demoCopy();
  edit(dir, SF, replaceOnce('    supplier_doc: e-stop maker EU DoC 2024-077\n    category: 3\n    channels: 2', '    supplier_doc: e-stop maker EU DoC 2024-077\n    category: 2\n    channels: 1'));
  const r = check(dir);
  const c = codes(r);
  for (const code of ['ISO13849-ARCH-TEST', 'ISO13849-CAT2-TESTRATE', 'ISO13849-CAT2-TE']) assert.ok(c.includes(code), code);
  assert.match(r.diagnostics.find((x) => x.code === 'ISO13849-ARCH-TEST')!.clause, /2023, 6\.1\.3\.2\.4/);
});

test('Lean: declared PFH must lie in the declared PL band', () => {
  const dir = demoCopy();
  edit(dir, SF, replaceOnce('    pfh_declared: 2.31e-9', '    pfh_declared: 5e-7'));
  assert.ok(codes(check(dir)).includes('ISO13849-DECLARED-PFH'));
});

test('editions: occurrence reduction lowers PLr in 2023 only', () => {
  const dir = demoCopy();
  edit(dir, SF, replaceOnce('  rationale: serious irreversible injury', '  occurrence_low: guard opened only for bit changes with the motor stopped\n  rationale: serious irreversible injury'));
  const r23 = check(dir);
  assert.equal(r23.lean!.results.find((x) => x.id === 'SF-01')!.plr, 'c');
  edit(dir, 'machine.yaml', replaceOnce('iso13849-1: 2023', 'iso13849-1: 2015'));
  const r15 = check(dir);
  const d = r15.diagnostics.find((x) => x.code === 'ISO13849-A-OCCURRENCE')!;
  assert.equal(d.clause, 'ISO 13849-1:2015, Annex A');
  assert.equal(r15.lean!.results.find((x) => x.id === 'SF-01')!.plr, 'd');
});

test('editions: clause numbering follows the selected edition', () => {
  const dir = demoCopy();
  edit(dir, SF, replaceOnce('    category: 3\n    channels: 2', '    category: 3\n    channels: 1'));
  assert.match(check(dir).diagnostics.find((x) => x.code === 'ISO13849-ARCH-CHANNELS')!.clause, /^ISO 13849-1:2023, 6\.1\.3\.2\.5$/);
  edit(dir, 'machine.yaml', replaceOnce('iso13849-1: 2023', 'iso13849-1: 2015'));
  assert.match(check(dir).diagnostics.find((x) => x.code === 'ISO13849-ARCH-CHANNELS')!.clause, /^ISO 13849-1:2015, 6\.2\.6$/);
});

test('Clingo/ISO 12100: risk reduced by information only -> 3-step-method violation', () => {
  const dir = demoCopy();
  edit(dir, MS, replaceOnce('mitigates: [H-03]', 'mitigates: [H-06]'));
  const r = check(dir);
  const d = r.diagnostics.find((x) => x.code === 'ISO12100-6.1-ORDER')!;
  assert.equal(d.subject, 'H-03');
  assert.equal(d.clause, 'ISO 12100:2010, 6.1');
  assert.equal(d.source?.file, HZ);
});

test('Clingo/ISO 13849 Annex A: S1 for a serious-injury hazard is rejected', () => {
  const dir = demoCopy();
  edit(dir, SF, replaceOnce('  S: S2\n  F: F2\n  P: P1\n  rationale: serious', '  S: S1\n  F: F2\n  P: P1\n  rationale: serious'));
  const r = check(dir);
  const d = r.diagnostics.filter((x) => x.code === 'ISO13849-A-PARAM');
  assert.ok(d.length >= 1);
  assert.equal(d[0].subject, 'SF-01');
});

test('Clingo/ISO 12100: unjustified medium residual risk', () => {
  const dir = demoCopy();
  edit(dir, HZ, (s) => s.replace(/residual_accepted: >\n(  .*\n)+/, ''));
  const r = check(dir);
  const d = r.diagnostics.find((x) => x.code === 'ISO12100-5.6-RESIDUAL-UNJUSTIFIED')!;
  assert.equal(d.subject, 'H-05');
});

test('Clingo/EU 2023/1230: no emergency stop -> Annex III 1.2.4.3 not addressed', () => {
  const dir = demoCopy();
  edit(dir, SF, replaceOnce('kind: emergency_stop', 'kind: other'));
  const r = check(dir);
  const d = r.diagnostics.find((x) => x.code === 'EU2023/1230-EHSR')!;
  assert.equal(d.subject, '1.2.4.3');
  assert.match(d.clause, /Annex III/);
});

test('Clingo/EU 2023/1230: safety logic unit without supplier DoC', () => {
  const dir = demoCopy();
  edit(dir, SF, replaceOnce('    supplier_doc: relay maker EU DoC 2025-031\n', ''));
  const r = check(dir);
  const d = r.diagnostics.find((x) => x.code === 'EU2023/1230-ANNEXI-COMPONENT')!;
  assert.equal(d.subject, 'SF01-LOGIC');
});

test('pack: entanglement hazard without guard fails the pack rule', () => {
  const dir = demoCopy();
  edit(dir, MS, replaceOnce('mitigates: [H-01, H-02]\nsafety_function: SF-01', 'mitigates: [H-02]\nsafety_function: SF-01'));
  const r = check(dir);
  const d = r.diagnostics.find((x) => x.code === 'EX-DRILL-1')!;
  assert.equal(d.origin, 'pack:example-drill-pack');
  assert.equal(d.subject, 'H-01');
  assert.ok(r.asp!.packChecks.some((c) => c.id === 'EX-DRILL-1' && c.status === 'fail'));
});

test('packs: machine type requires the declaring pack', () => {
  const dir = demoCopy();
  edit(dir, 'machine.yaml', (s) => s.replace(/packs:\n(  .*\n)+/, ''));
  const r = check(dir);
  assert.deepEqual(codes(r), ['MODEL-MACHINE-TYPE']);
});

test('packs: #script and core-predicate heads are rejected', () => {
  const dir = demoCopy();
  const pack = join(dir, 'evil-pack');
  cpSync(EXAMPLE_PACK, pack, { recursive: true });
  writeFileSync(join(pack, 'rules', 'drill.lp'), readFileSync(join(pack, 'rules', 'drill.lp'), 'utf8') +
    '\n#script (python)\nimport os\n#end.\ndiag(info,"X","Y","Z","","W").\n');
  edit(dir, 'machine.yaml', (s) => s.replace(`path:${EXAMPLE_PACK}`, 'path:evil-pack'));
  const r = check(dir);
  const msgs = r.diagnostics.filter((x) => x.code === 'PACK-FORBIDDEN').map((x) => x.message).join('\n');
  assert.match(msgs, /#script/);
  assert.match(msgs, /core output predicates/);
  assert.equal(r.lean, null, 'nothing runs when the model does not load');
});

test('loader: YAML and schema errors point at file:line', () => {
  const dir = demoCopy();
  edit(dir, HZ, replaceOnce('  severity: serious\n  exposure: frequent\n  occurrence: high', '  severity: catastrophic\n  exposure: frequent\n  occurrence: high'));
  edit(dir, MS, replaceOnce('kind: design_change\nmitigates: [H-03]', 'kind: design_change\n  oops: 1\nmitigates: [H-03]'));
  const r = check(dir);
  const schema = r.diagnostics.find((x) => x.code === 'MODEL-SCHEMA')!;
  assert.match(schema.message, /H-03 \/estimation\/severity: must be one of/);
  assert.equal(schema.source?.file, HZ);
  // the diagnostic points at the offending field, not just the block
  assert.equal(schema.source?.line, readFileSync(join(dir, HZ), 'utf8').split('\n').indexOf('  severity: catastrophic') + 1);
  const yaml = r.diagnostics.find((x) => x.code === 'MODEL-YAML')!;
  assert.equal(yaml.source?.file, MS);
  assert.equal(yaml.source?.line, readFileSync(join(dir, MS), 'utf8').split('\n').indexOf('  oops: 1') + 1);
});

test('loader: dangling references', () => {
  const dir = demoCopy();
  edit(dir, MS, replaceOnce('safety_function: SF-02', 'safety_function: SF-99'));
  const r = check(dir);
  const d = r.diagnostics.find((x) => x.code === 'MODEL-REF')!;
  assert.match(d.message, /unknown safety function "SF-99"/);
});

test('CLI exits 1 on errors', () => {
  const dir = demoCopy();
  edit(dir, SF, replaceOnce('    ccf_score: 75', '    ccf_score: 10'));
  const p = spawnSync(process.execPath, [CLI, 'check', dir], { encoding: 'utf8' });
  assert.equal(p.status, 1);
  assert.match(p.stdout, /error\[ISO13849-CCF\] safety\/04-safety-functions\.md:\d+ SF-01/);
  assert.match(p.stdout, /FAIL/);
});

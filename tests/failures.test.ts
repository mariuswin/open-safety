// Mutation tests: break the demo model in one specific way and assert that the
// right reasoner reports the right clause-referenced diagnostic at the right place.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, cpSync, readFileSync, rmSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { check } from '../packages/cli-reporter/src/check.ts';
import { CLI, EXAMPLE_PACK, demoCopy, edit, replaceOnce } from './helpers.ts';

const SF = 'safety/04-safety-functions.md';
const HZ = 'safety/02-hazards.md';
const MS = 'safety/03-measures.md';
const EV = 'safety/05-evidence.md';
const TODAY = '2026-12-12';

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

test('Lean/Annex A: S1 for a serious-injury hazard is rejected, per hazard', () => {
  const dir = demoCopy();
  edit(dir, SF, replaceOnce('  S: S2\n  F: F2\n  P: P1\n  rationale: serious', '  S: S1\n  F: F2\n  P: P1\n  rationale: serious'));
  const r = check(dir);
  const d = r.diagnostics.filter((x) => x.code === 'ISO13849-A-PARAM');
  assert.deepEqual(d.map((x) => [x.subject, x.related]), [['SF-01', 'H-01'], ['SF-01', 'H-02']]);
  assert.equal(d[0].origin, 'lean');
  assert.equal(d[0].clause, 'ISO 13849-1:2023, Annex A; ISO 12100:2010, 5.5.2');
  assert.equal(d[0].source?.file, SF);
  assert.equal(d[0].source?.line, 16);
  assert.match(d[0].message, /S1 F2 P1 is milder than S2 F2 P1 .* \(b < d\)/);
  const sf1 = r.lean!.results.find((x) => x.id === 'SF-01')!;
  assert.equal(sf1.proved, false);
  // the coverage corollary rests on the rejected theorem: flagged via its axioms, not counted as proved
  const cov = r.lean!.theorems.find((t) => t.name === 'Machine.sf_1_covers_hazards')!;
  assert.equal(cov.proved, false);
  assert.ok(cov.axioms.includes('sorryAx'));
  assert.ok(!r.diagnostics.some((x) => x.code === 'TOOL-LEAN-INCONSISTENT'));
});

test('Lean/Annex A: worse hazard estimate raises the hazard PLr theorem above the declared risk graph', () => {
  const dir = demoCopy();
  // H-01: avoidance possible -> impossible
  edit(dir, HZ, replaceOnce('  occurrence: medium\n  avoidance: possible\n  rationale: operator', '  occurrence: medium\n  avoidance: impossible\n  rationale: operator'));
  const r = check(dir);
  const h1 = r.lean!.hazards.find((x) => x.id === 'H-01')!;
  assert.deepEqual([h1.params, h1.plr, h1.proved, h1.theorem], [{ s: 'S2', f: 'F2', p: 'P2' }, 'e', true, 'Machine.hz_1_PLr']);
  const d = r.diagnostics.filter((x) => x.code === 'ISO13849-A-PARAM');
  assert.deepEqual(d.map((x) => [x.subject, x.related]), [['SF-01', 'H-01'], ['SF-02', 'H-01']]);
  assert.match(readFileSync(join(dir, '.open-safety', 'lean', 'Machine.lean'), 'utf8'),
    /theorem hz_1_PLr : hazardParams hz_1 = ⟨\.S2, \.F2, \.P2⟩ ∧ hazardPLr hz_1 = \.e := by decide/);
  // the Lean results reach Clingo as facts
  assert.match(readFileSync(join(dir, '.open-safety', 'facts.lp'), 'utf8'), /hazard_plr\("H-01",e\)\.[\s\S]*sf_plr\("SF-01",d\)\./);
});

test('Lean/Annex A: omitted plr_inputs are derived from the hazards (worst case)', () => {
  const dir = demoCopy();
  edit(dir, SF, replaceOnce('plr_inputs:\n  S: S2\n  F: F2\n  P: P1\n  rationale: serious irreversible injury; operator near spindle on every cycle; low speeds and hand feed allow withdrawal\n', ''));
  // and make one hazard worse: the derived graph must follow it
  edit(dir, HZ, replaceOnce('id: H-02\ntitle: Cuts from the rotating drill bit and sharp swarf\ngroup: mechanical\nkind: cutting\nzones: [spindle, table]\nphases: [operation, setting, cleaning]\nestimation:\n  severity: serious\n  exposure: frequent\n  occurrence: medium\n  avoidance: possible',
    'id: H-02\ntitle: Cuts from the rotating drill bit and sharp swarf\ngroup: mechanical\nkind: cutting\nzones: [spindle, table]\nphases: [operation, setting, cleaning]\nestimation:\n  severity: serious\n  exposure: frequent\n  occurrence: medium\n  avoidance: impossible'));
  const r = check(dir);
  const sf1 = r.lean!.results.find((x) => x.id === 'SF-01')!;
  assert.deepEqual([sf1.risk, sf1.risk_declared, sf1.plr], ['S2 F2 P2', false, 'e']);
  assert.equal(r.lean!.theorems.find((t) => t.name === 'Machine.sf_1_PLr')!.proved, true);
  // PL d design no longer suffices for the derived PLr e
  assert.ok(r.diagnostics.some((x) => x.code === 'ISO13849-PL-BELOW-PLR' && x.subject === 'SF-01'));
  // derived parameters are still visible to rule programs
  assert.match(readFileSync(join(dir, '.open-safety', 'facts.lp'), 'utf8'), /sf_param\("SF-01",p,p2\)\./);
});

test('Lean/Annex A 2023: occurrence_low needs a low occurrence estimate on every hazard', () => {
  const dir = demoCopy();
  edit(dir, SF, replaceOnce('  rationale: serious irreversible injury', '  occurrence_low: guard opened only for bit changes with the motor stopped\n  rationale: serious irreversible injury'));
  const r = check(dir);
  const d = r.diagnostics.filter((x) => x.code === 'ISO13849-A-OCCURRENCE-HAZARD');
  assert.deepEqual(d.map((x) => [x.subject, x.related]), [['SF-01', 'H-01'], ['SF-01', 'H-02']]);
  assert.equal(d[0].clause, 'ISO 13849-1:2023, Annex A; ISO 12100:2010, 5.5.2.3.2');
  assert.equal(d[0].source?.file, SF);
  // no coverage theorem is claimed when the reduction is applied
  assert.equal(r.lean!.results.find((x) => x.id === 'SF-01')!.covers_theorem, null);
  // estimating the hazardous event as unlikely for both hazards makes the claim consistent
  edit(dir, HZ, (x) => x.replaceAll('estimation:\n  severity: serious\n  exposure: frequent\n  occurrence: medium', 'estimation:\n  severity: serious\n  exposure: frequent\n  occurrence: low'));
  const r2 = check(dir);
  assert.ok(!r2.diagnostics.some((x) => x.code === 'ISO13849-A-OCCURRENCE-HAZARD'));
  assert.equal(r2.lean!.results.find((x) => x.id === 'SF-01')!.plr, 'c');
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

test('packs: cannot declare evidence usable or fake kernel results', () => {
  const dir = demoCopy();
  const pack = join(dir, 'evil-pack');
  cpSync(EXAMPLE_PACK, pack, { recursive: true });
  appendFileSync(join(pack, 'rules', 'drill.lp'), '\nevidence_usable("E-01").\nsf_plr("SF-01",a).\n');
  edit(dir, 'machine.yaml', (s) => s.replace(`path:${EXAMPLE_PACK}`, 'path:evil-pack'));
  const r = check(dir, { asOf: TODAY });
  assert.equal(r.diagnostics.filter((x) => x.code === 'PACK-FORBIDDEN').length, 2);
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

// ---------------------------------------------------------------- evidence as code

const evid = (r: ReturnType<typeof check>, code: string) => r.diagnostics.filter((d) => d.code === code);

test('evidence: past valid_until -> EVIDENCE-EXPIRED, requirements unmet, EHSR un-addressed', () => {
  const dir = demoCopy();
  assert.ok(check(dir, { asOf: TODAY }).ok);
  // E-03 valid until 2031-11-19, E-04 until 2031-11-24, E-05 until 2031-11-30
  const r = check(dir, { asOf: '2031-11-26' });
  assert.equal(r.ok, false);
  const exp = evid(r, 'EVIDENCE-EXPIRED');
  assert.deepEqual(exp.map((d) => d.subject), ['E-03', 'E-04']);
  assert.equal(exp[0].clause, 'open-safety evidence validity');
  assert.deepEqual([exp[0].source?.file, exp[0].source?.line], [EV, 34]);
  const un = evid(r, 'EVIDENCE-UNUSABLE');
  assert.deepEqual(un.map((d) => [d.subject, d.related, d.clause, d.origin]), [
    ['M-01', 'E-04', 'example-drill-pack §3 (illustrative)', 'pack:example-drill-pack'],
    ['M-02', 'E-04', 'open-safety model: requires_evidence', 'clingo'],
  ]);
  assert.match(un[0].message, /a test report is required \(required by pack:example-drill-pack\), but no supporting evidence is usable \(E-04: it has expired\)/);
  assert.equal(un[0].source?.file, MS);
  // an expired report no longer addresses its Annex III section (1.5.1 stays covered by measure M-05)
  assert.deepEqual(r.asp!.ehsrAddressed.filter((a) => a.ehsr === '1.5.1').map((a) => a.by), ['M-05']);
  // E-05 is still valid, but expires within 90 days
  assert.deepEqual(r.diagnostics.filter((d) => d.code === 'EVIDENCE-EXPIRING').map((d) => [d.severity, d.subject]), [['warning', 'E-05']]);
});

test('evidence: safety function without a validation report -> EVIDENCE-MISSING (ISO 13849-2)', () => {
  const dir = demoCopy();
  edit(dir, EV, replaceOnce('supports: [SF-01, SF-02]', 'supports: [SF-01]'));
  const r = check(dir, { asOf: TODAY });
  const d = evid(r, 'EVIDENCE-MISSING');
  assert.deepEqual(d.map((x) => x.subject), ['SF-02']);
  assert.equal(d[0].clause, 'ISO 13849-1:2023, 10; ISO 13849-2:2012, 4');
  assert.equal(d[0].source?.file, SF);
  assert.match(d[0].message, /a validation report is required but no os:evidence of kind validation_report lists SF-02 under supports/);
  // the clause follows the edition
  edit(dir, 'machine.yaml', replaceOnce('iso13849-1: 2023', 'iso13849-1: 2015'));
  assert.equal(evid(check(dir, { asOf: TODAY }), 'EVIDENCE-MISSING')[0].clause, 'ISO 13849-1:2015, 8; ISO 13849-2:2012, 4');
});

test('evidence: Type-C pack requirement without a test report -> EVIDENCE-MISSING from the pack', () => {
  const dir = demoCopy();
  edit(dir, EV, replaceOnce('supports: [M-01, M-02]', 'supports: [M-02]'));
  const r = check(dir, { asOf: TODAY });
  const d = evid(r, 'EVIDENCE-MISSING');
  assert.deepEqual(d.map((x) => [x.subject, x.clause, x.origin]), [['M-01', 'example-drill-pack §3 (illustrative)', 'pack:example-drill-pack']]);
  // a report of the wrong kind does not count
  edit(dir, EV, replaceOnce('supports: [M-02]', 'supports: [M-01, M-02]'));
  edit(dir, EV, replaceOnce('kind: test_report\nsupports: [M-01, M-02]', 'kind: document\nsupports: [M-01, M-02]'));
  assert.deepEqual(evid(check(dir, { asOf: TODAY }), 'EVIDENCE-MISSING').map((x) => x.subject), ['M-01', 'M-02']);
});

test('evidence: changed file -> EVIDENCE-CHECKSUM and dependent requirements unmet', () => {
  const dir = demoCopy();
  appendFileSync(join(dir, 'evidence', 'BD-350-validation-13849-2.md'), '\nedited after review\n');
  const r = check(dir, { asOf: TODAY });
  assert.deepEqual(evid(r, 'EVIDENCE-CHECKSUM').map((d) => [d.subject, d.source?.file, d.source?.line]), [['E-05', EV, 62]]);
  assert.deepEqual(evid(r, 'EVIDENCE-UNUSABLE').map((d) => [d.subject, d.related]), [['SF-01', 'E-05'], ['SF-02', 'E-05']]);
  assert.match(evid(r, 'EVIDENCE-UNUSABLE')[0].message, /E-05: its file changed \(checksum mismatch\)/);
});

test('evidence: missing file -> EVIDENCE-FILE, Annex III section un-addressed', () => {
  const dir = demoCopy();
  rmSync(join(dir, 'evidence', 'BD-350-rating-plate.md'));
  const r = check(dir, { asOf: TODAY });
  assert.deepEqual(evid(r, 'EVIDENCE-FILE').map((d) => d.subject), ['E-02']);
  assert.ok(evid(r, 'EU2023/1230-EHSR').some((d) => d.subject === '1.7.3'));
});

test('evidence: a draft does not satisfy a requirement', () => {
  const dir = demoCopy();
  edit(dir, EV, replaceOnce('valid_until: 2031-11-24\nstatus: released', 'valid_until: 2031-11-24\nstatus: draft'));
  const un = evid(check(dir, { asOf: TODAY }), 'EVIDENCE-UNUSABLE');
  assert.deepEqual(un.map((d) => d.subject), ['M-01', 'M-02']);
  assert.match(un[0].message, /E-04: it is still a draft/);
});

test('evidence: schema requires checksum, issuer and validity; ref stays in the project', () => {
  const dir = demoCopy();
  edit(dir, EV, replaceOnce('sha256: 8e27c10070c00baf0569d1c93a577c139cc544cdeabdcb9ac0771a6bf624ec9a\n', ''));
  edit(dir, EV, replaceOnce('ref: evidence/BD-350-manual.md', 'ref: ../../etc/passwd'));
  edit(dir, EV, replaceOnce('supports: [SF-01, SF-02]', 'supports: [SF-01, SF-09]'));
  const r = check(dir, { asOf: TODAY });
  const msgs = r.diagnostics.filter((d) => d.code === 'MODEL-SCHEMA').map((d) => `${d.source?.line} ${d.message}`).join('\n');
  assert.match(msgs, /os:evidence E-02 \/: missing required field "sha256"/);
  assert.match(msgs, /os:evidence E-01 \/ref: must match/);
  assert.equal(r.model, null);
});

test('CLI --as-of selects the evaluation date', () => {
  const dir = demoCopy();
  const ok = spawnSync(process.execPath, [CLI, 'check', dir, '--as-of', TODAY], { encoding: 'utf8' });
  assert.equal(ok.status, 0, ok.stdout);
  assert.match(ok.stdout, /Evidence \(as of 2026-12-12\)  5\/5 usable|Evidence \(as of 2026-12-12\)  4\/5 usable · requirements 4\/4 satisfied/);
  const late = spawnSync(process.execPath, [CLI, 'check', '--as-of', '2032-01-01', dir], { encoding: 'utf8' });
  assert.equal(late.status, 1);
  assert.match(late.stdout, /error\[EVIDENCE-EXPIRED\] safety\/05-evidence\.md:62 E-05/);
  const bad = spawnSync(process.execPath, [CLI, 'check', dir, '--as-of', 'tomorrow'], { encoding: 'utf8' });
  assert.equal(bad.status, 2);
});

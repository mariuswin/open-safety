// Second sector pack: presses (packs/press-iso16092) on examples/hydraulic-press.
// Mutation tests: break the press model in one way and assert code, clause and
// file:line; plus the pack-contract extensions the pack needed (os:pack-data,
// fmt(...) messages, annex_i_type from packs, espe device vocabulary).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { check, text } from '../packages/cli-reporter/src/check.ts';
import { REPO, edit, replaceOnce } from './helpers.ts';

const PRESS = join(REPO, 'examples', 'hydraulic-press');
const PACK = join(REPO, 'packs', 'press-iso16092');
const DATA = 'safety/06-press-data.md';
const TODAY = '2026-12-12';

function pressCopy(): string {
  const dir = mkdtempSync(join(tmpdir(), 'open-safety-press-'));
  cpSync(PRESS, dir, { recursive: true, filter: (s) => !s.includes('.open-safety') });
  edit(dir, 'machine.yaml', (s) => s.replace('path:../../packs/press-iso16092', `path:${PACK}`));
  return dir;
}
const diags = (r: ReturnType<typeof check>, code: string) => r.diagnostics.filter((d) => d.code === code);

test('press example passes: Annex I Part B, pack checks, kernel-derived PLr e', () => {
  const r = check(pressCopy(), { asOf: TODAY });
  assert.deepEqual(r.diagnostics.filter((d) => d.severity !== 'info'), []);
  assert.ok(r.ok);
  assert.deepEqual(r.asp!.annexI, [{ entry: 'presses_cold_metal', part: 'b' }]);
  assert.deepEqual(r.asp!.routes.map((x) => x.id).sort(), ['module_a_if_harmonised', 'notified_body']);
  assert.deepEqual(r.asp!.packChecks.map((c) => `${c.id}:${c.status}`).sort(), ['PRESS-1:pass', 'PRESS-2:pass', 'PRESS-3:pass', 'PRESS-5:pass']);
  assert.deepEqual(r.lean!.results.map((x) => `${x.id}:${x.risk}:${x.risk_declared}:${x.plr}:${x.achieved}`), ['SF-01:S2 F2 P2:false:e:e', 'SF-02:S2 F2 P2:false:e:e']);
  assert.ok(r.lean!.theorems.every((t) => t.proved));
  assert.ok(r.asp!.evidenceRequired.some((q) => q.subject === 'M-01' && q.kind === 'measurement' && q.origin === 'pack:press-iso16092'));
});

test('PRESS-3: light curtain closer than S = K T + C -> error with the computed distance', () => {
  const dir = pressCopy();
  edit(dir, DATA, replaceOnce('distance_mm: 400', 'distance_mm: 300'));
  const r = check(dir, { asOf: TODAY });
  const d = diags(r, 'PRESS-ESPE-DISTANCE');
  assert.equal(d.length, 1);
  assert.deepEqual([d[0].subject, d[0].related, d[0].clause, d[0].origin], ['ESPE-1', 'M-01', 'ISO 13855:2010, 6.2 (TODO(verify))', 'pack:press-iso16092']);
  assert.equal(d[0].message, 'installed at 300 mm; ISO 13855 requires at least 360 mm for T = 180 ms and d = 14 mm');
  assert.deepEqual([d[0].source?.file, d[0].source?.line], [DATA, 16]);
  assert.equal(r.asp!.packChecks.find((c) => c.id === 'PRESS-3')!.status, 'fail');
});

test('PRESS-3: ISO 13855 formula cases (K = 2000 / 1600 mm/s, C = 8(d-14) or 850 mm, 100 / 500 mm floors)', () => {
  // [d mm, T ms] -> required S mm
  const cases: [number, number, number][] = [
    [14, 180, 360],   // 2*180 + 0
    [14, 30, 100],    // 60 -> floor 100 mm
    [30, 200, 500],   // 400 + 128 = 528 > 500 -> 1.6*200 + 128 = 448 < 500 -> 500
    [30, 300, 608],   // 600 + 128 > 500 -> 480 + 128 = 608
    [10, 333, 533],   // C = 0 (d < 14): 666 > 500 -> ceil(532.8) = 533
    [50, 180, 1138],  // 40 < d <= 70: ceil(288) + 850
  ];
  const dir = pressCopy();
  let cur = 'detection_capability_mm: 14\nstopping_performance_ms: 180\ndistance_mm: 400';
  for (const [d, t, s] of cases) {
    const next = `detection_capability_mm: ${d}\nstopping_performance_ms: ${t}\ndistance_mm: 0`;
    edit(dir, DATA, replaceOnce(cur, next));
    cur = next;
    const msg = diags(check(dir, { asOf: TODAY }), 'PRESS-ESPE-DISTANCE')[0]?.message ?? '';
    assert.match(msg, new RegExp(`requires at least ${s} mm for T = ${t} ms and d = ${d} mm`), `d=${d} T=${t}: ${msg}`);
  }
});

test('PRESS-4: expired stopping-time measurement -> pack evidence requirement unmet', () => {
  const r = check(pressCopy(), { asOf: '2027-12-02' });
  const d = diags(r, 'EVIDENCE-UNUSABLE');
  assert.deepEqual(d.map((x) => [x.subject, x.related, x.clause, x.origin]),
    [['M-01', 'E-02', 'ISO 13855:2010, 5; ISO 16092-1:2017 (TODO(verify))', 'pack:press-iso16092']]);
  assert.equal(d[0].source?.file, 'safety/03-measures.md');
  assert.deepEqual(diags(r, 'EVIDENCE-EXPIRED').map((x) => x.subject), ['E-02']);
});

test('PRESS-1 / PRESS-5: tool-area crushing not identified', () => {
  const dir = pressCopy();
  edit(dir, 'safety/02-hazards.md', (s) => s.replaceAll('group: mechanical\nkind: crushing', 'group: mechanical\nkind: shearing'));
  const r = check(dir, { asOf: TODAY });
  const d = diags(r, 'PRESS-1');
  assert.deepEqual([d[0].subject, d[0].clause, d[0].source?.file], ['hp-40', 'ISO 16092-1:2017, 4 (TODO(verify))', 'machine.yaml']);
  assert.deepEqual(diags(r, 'PRESS-5').map((x) => x.subject), ['M-03']);
});

test('PRESS-2: verified tool-area function below the Type-C minimum PL d', () => {
  const dir = pressCopy();
  // H-01 estimated slight: the risk graph alone would allow PL a ...
  edit(dir, 'safety/02-hazards.md', replaceOnce('estimation:\n  severity: serious\n  exposure: frequent\n  occurrence: medium\n  avoidance: impossible',
    'estimation:\n  severity: slight\n  exposure: rare\n  occurrence: medium\n  avoidance: possible'));
  // ... and SF-01 is built as category 1 (PL c at most)
  edit(dir, 'safety/04-safety-functions.md', replaceOnce('    category: 4\n    channels: 2\n    components:\n      - id: Y1\n',
    '    category: 1\n    channels: 1\n    components:\n      - id: Y1\n'));
  const r = check(dir, { asOf: TODAY });
  const sf1 = r.lean!.results.find((x) => x.id === 'SF-01')!;
  assert.deepEqual([sf1.plr, sf1.achieved, sf1.proved], ['a', 'c', true]);
  const d = diags(r, 'PRESS-2');
  assert.deepEqual(d.map((x) => [x.subject, x.message]), [['SF-01', 'safety function protecting the tool area achieves PL c; the Type-C minimum is PL d']]);
  assert.equal(d[0].source?.file, 'safety/04-safety-functions.md');
  assert.equal(diags(r, 'PRESS-2-PLR')[0].message, 'the risk graph gives PLr a; the Type-C minimum PL d for the tool area applies instead');
});

test('core: ESPE is an Annex I person-detection device and needs a supplier DoC', () => {
  const dir = pressCopy();
  edit(dir, 'safety/04-safety-functions.md', replaceOnce('    supplier_doc: light curtain maker EU DoC 2026-055\n', ''));
  const r = check(dir, { asOf: TODAY });
  const d = diags(r, 'EU2023/1230-ANNEXI-COMPONENT');
  assert.deepEqual(d.map((x) => [x.subject, x.related, x.clause]), [['SF01-IN', 'SF-01', 'Regulation (EU) 2023/1230, Annex I Part B; Art. 25']]);
});

test('contract: os:pack-data is validated against the pack schema', () => {
  const dir = pressCopy();
  edit(dir, DATA, replaceOnce('stopping_performance_ms: 180', 'stopping_performance_ms: 180.5\ncolour: red'));
  edit(dir, DATA, replaceOnce('kind: press\n', 'kind: brake\n'));
  const r = check(dir, { asOf: TODAY });
  const msgs = r.diagnostics.map((d) => `${d.code} ${d.source?.line} ${d.message}`).join('\n');
  assert.match(msgs, /MODEL-SCHEMA 22 os:pack-data ESPE-1 \(press-iso16092\/espe\) \/stopping_performance_ms: must be of type integer/);
  assert.match(msgs, /MODEL-SCHEMA 23 os:pack-data ESPE-1 .*unknown field "colour"/);
  assert.match(msgs, /MODEL-PACK-DATA 6 os:pack-data PRESS: pack "press-iso16092" declares no data kind "brake" \(known: press, espe\)/);
});

test('contract: pack data kinds must be ASP-representable', () => {
  const dir = pressCopy();
  const pack = join(dir, 'pack-copy');
  cpSync(PACK, pack, { recursive: true });
  const p = join(pack, 'pack.yaml');
  writeFileSync(p, readFileSync(p, 'utf8').replace('        stroke_mm:\n          type: integer', '        stroke_mm:\n          type: number'));
  edit(dir, 'machine.yaml', (s) => s.replace(`path:${PACK}`, 'path:pack-copy'));
  const r = check(dir, { asOf: TODAY });
  assert.match(r.diagnostics.find((d) => d.code === 'PACK-MANIFEST')!.message, /\/data\/press: field "stroke_mm": type must be integer, string, boolean/);
});

test('contract: fmt(...) message terms are rendered with their arguments', () => {
  assert.equal(text({ name: 'fmt', args: ['a {} b {}', 3, 'x'] }), 'a 3 b x');
  assert.equal(text('plain'), 'plain');
});

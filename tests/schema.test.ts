import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractBlocks } from '../packages/core-schema/src/markdown.ts';
import { validate } from '../packages/core-schema/src/validate.ts';
import { satisfies } from '../packages/core-schema/src/packs.ts';

test('extracts only os: blocks, with heading and line', () => {
  const md = '# Title\n\n## H-01 thing\nprose here\n\n```yaml\nignored: true\n```\n\n```yaml os:hazard\nid: H-01\n```\n';
  const { blocks, errors } = extractBlocks(md, 'f.md');
  assert.equal(errors.length, 0);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].kind, 'hazard');
  assert.equal(blocks[0].line, 10);
  assert.equal(blocks[0].heading, 'H-01 thing');
  assert.deepEqual(blocks[0].value, { id: 'H-01' });
});

test('YAML errors carry the absolute Markdown line', () => {
  const md = 'text\n\n```yaml os:hazard\nid: H-01\n  bad: indent\n```\n';
  const { errors } = extractBlocks(md, 'f.md');
  assert.equal(errors.length, 1);
  assert.equal(errors[0].line, 5);
});

test('schema validation: enum, required, unknown field', () => {
  const errs = validate({ id: 'H-1', title: 't', group: 'mechanical', kind: 'cutting', zones: [], phases: ['operation'],
    estimation: { severity: 'catastrophic', exposure: 'rare', occurrence: 'low' }, colour: 'red' }, 'hazard');
  const msgs = errs.map((e) => `${e.path} ${e.message}`).join('\n');
  assert.match(msgs, /\/estimation\/severity must be one of/);
  assert.match(msgs, /missing required field "avoidance"/);
  assert.match(msgs, /unknown field "colour"/);
});

test('category accepts B and 1..4 only', () => {
  assert.equal(validate({ id: 'X', role: 'input', category: 3 }, 'subsystem').length, 0);
  assert.equal(validate({ id: 'X', role: 'input', category: 'B' }, 'subsystem').length, 0);
  assert.equal(validate({ id: 'X', role: 'input', category: 5 }, 'subsystem').length, 1);
});

test('pack version ranges', () => {
  assert.ok(satisfies('0.1.0', '>=0.1.0 <0.2.0'));
  assert.ok(!satisfies('0.2.0', '>=0.1.0 <0.2.0'));
  assert.ok(satisfies('0.1.5', '^0.1.0'));
  assert.ok(!satisfies('0.2.0', '^0.1.0'));
  assert.ok(satisfies('1.4.0', '^1.2.0'));
  assert.ok(!satisfies('2.0.0', '^1.2.0'));
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseYaml } from '../packages/core-schema/src/yaml.ts';

test('block mappings, sequences, scalars', () => {
  const v = parseYaml(`
id: H-01            # comment
n: 42
f: 99.5
b: true
s: "quoted # not a comment"
t: 'it''s'
yes_is_string: yes
list: [a, "b c", 3]
empty: []
nested:
  key: value
items:
  - id: A
    x: 1
  - plain
seq_same_indent:
- one
- two
`);
  assert.deepEqual(v, {
    id: 'H-01', n: 42, f: 99.5, b: true, s: 'quoted # not a comment', t: "it's", yes_is_string: 'yes',
    list: ['a', 'b c', 3], empty: [], nested: { key: 'value' },
    items: [{ id: 'A', x: 1 }, 'plain'], seq_same_indent: ['one', 'two'],
  });
});

test('block scalars', () => {
  const v = parseYaml('a: >\n  folded\n  text\nb: |-\n  line1\n  line2\nc: 1\n') as any;
  assert.equal(v.a, 'folded text\n');
  assert.equal(v.b, 'line1\nline2');
  assert.equal(v.c, 1);
});

test('rejects surprising YAML features', () => {
  assert.throws(() => parseYaml('a: &x 1\nb: *x'), /anchors/);
  assert.throws(() => parseYaml('a: 1\na: 2'), /duplicate key/);
  assert.throws(() => parseYaml('a: {b: 1}'), /flow mappings/);
  assert.throws(() => parseYaml('a: 1\n---\nb: 2'), /multiple YAML documents/);
  assert.throws(() => parseYaml('a: !tag x'), /tags/);
  assert.throws(() => parseYaml('a:\n\tb: 1'), /tab/);
});

test('reports line numbers with offset', () => {
  assert.throws(() => parseYaml('a: 1\n  b: 2', 10), /line 12/);
});

// YAML for open-safety files: the `yaml` library (YAML 1.2 core schema) plus
// a strictness layer. Safety models must parse the same way for every reader
// (human, agent, CI), so the features that cause surprises are rejected:
//   - anchors (&), aliases (*), explicit tags (!), multiple documents
//   - duplicate keys
//   - flow mappings with content ({a: 1}); use block mappings
// YAML 1.2 core schema means yes/no/on/off stay strings.
//
// parseYamlWithLines() also returns the source line of every node, keyed by
// JSON pointer (/estimation/severity), so diagnostics can point at the field.

import { isAlias, isMap, isNode, isPair, isScalar, isSeq, LineCounter, parseAllDocuments, visit, type Node } from 'yaml';

export class YamlError extends Error {
  line: number;
  constructor(message: string, line: number) {
    super(`line ${line}: ${message}`);
    this.line = line;
  }
}

export type YamlValue = string | number | boolean | null | YamlValue[] | { [k: string]: YamlValue };

export interface YamlWithLines {
  value: YamlValue;
  /** JSON pointer ('' for the root) -> 1-based line (including lineOffset) */
  lines: Map<string, number>;
}

const escPointer = (k: string) => k.replace(/~/g, '~0').replace(/\//g, '~1');

export function parseYamlWithLines(src: string, lineOffset = 0): YamlWithLines {
  const lc = new LineCounter();
  const docs = parseAllDocuments(src, { version: '1.2', schema: 'core', uniqueKeys: true, lineCounter: lc, prettyErrors: false });
  const lineAt = (offset: number | undefined) => (offset === undefined ? lineOffset + 1 : lc.linePos(offset).line + lineOffset);

  if (!Array.isArray(docs)) throw new YamlError('empty document', lineOffset + 1); // EmptyStream
  if (docs.length === 0) return { value: null, lines: new Map([['', lineOffset + 1]]) };
  if (docs.length > 1) throw new YamlError('multiple YAML documents are not allowed', lineAt(docs[1].range?.[0]));
  const doc = docs[0];

  const all = [...doc.errors, ...doc.warnings];
  const indent = all.find((e) => e.code === 'MULTILINE_IMPLICIT_KEY') ?? all.find((e) => e.code === 'BLOCK_AS_IMPLICIT_KEY');
  if (indent) throw new YamlError('unexpected indentation (a value cannot continue as a nested mapping; check the indentation of this line)', lineAt(Math.max(indent.pos[0], indent.pos[1] - 1)));
  const tag = all.find((e) => e.code === 'TAG_RESOLVE_FAILED');
  if (tag) throw new YamlError('explicit tags are not allowed', lineAt(tag.pos[0]));
  const problem = all[0];
  if (problem) {
    const msg = problem.message.split('\n')[0];
    const friendly = /Map keys must be unique/.test(msg) ? `duplicate key (${msg})`
      : /tab/i.test(msg) ? `tab characters are not allowed for indentation (${msg})` : msg;
    throw new YamlError(friendly, lineAt(problem.pos[0]));
  }

  visit(doc, {
    Alias(_, node) { throw new YamlError('anchors and aliases are not allowed', lineAt(node.range?.[0])); },
    Node(_, node) {
      const n = node as Node & { anchor?: string; tag?: string; flow?: boolean };
      if (n.anchor) throw new YamlError(`anchors and aliases are not allowed (&${n.anchor})`, lineAt(n.range?.[0]));
      if (n.tag && src.slice(n.range?.[0] ?? 0).trimStart().startsWith('!')) throw new YamlError(`explicit tags are not allowed (${n.tag})`, lineAt(n.range?.[0]));
      if (isMap(n) && n.flow && n.items.length > 0) throw new YamlError('flow mappings ({...}) are not allowed; use a block mapping', lineAt(n.range?.[0]));
    },
  });
  // explicit tags on scalars are not always visible through node.tag; check the source text too
  for (const [i, line] of src.split('\n').entries()) {
    if (/(^|[\s:\-\[,])![A-Za-z!<]/.test(line.replace(/("[^"]*"|'[^']*'|#.*$)/g, ''))) throw new YamlError('explicit tags are not allowed', i + 1 + lineOffset);
  }

  const lines = new Map<string, number>();
  const walk = (node: unknown, ptr: string): YamlValue => {
    if (isAlias(node)) throw new YamlError('anchors and aliases are not allowed', lineAt(node.range?.[0]));
    if (isNode(node)) lines.set(ptr, lineAt(node.range?.[0]));
    if (node === null || node === undefined) return null;
    if (isScalar(node)) {
      const v = node.value;
      if (v === null || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return v;
      throw new YamlError(`unsupported scalar ${String(v)}`, lineAt(node.range?.[0]));
    }
    if (isSeq(node)) return node.items.map((it, i) => walk(it, `${ptr}/${i}`));
    if (isMap(node)) {
      const obj: { [k: string]: YamlValue } = {};
      for (const pair of node.items) {
        if (!isPair(pair)) continue;
        const keyNode = pair.key;
        const key = isScalar(keyNode) ? String(keyNode.value) : String(keyNode);
        if (key === '__proto__' || key === 'constructor' || key === 'prototype') throw new YamlError(`reserved key: ${key}`, lineAt(isNode(keyNode) ? keyNode.range?.[0] : undefined));
        const p = `${ptr}/${escPointer(key)}`;
        if (isNode(keyNode)) lines.set(p, lineAt(keyNode.range?.[0]));
        obj[key] = walk(pair.value, p);
        if (isNode(keyNode)) lines.set(p, lineAt(keyNode.range?.[0])); // the key line wins over the value line
      }
      return obj;
    }
    throw new YamlError('unsupported YAML node', lineOffset + 1);
  };
  const value = walk(doc.contents, '');
  if (!lines.has('')) lines.set('', lineOffset + 1);
  return { value, lines };
}

export function parseYaml(src: string, lineOffset = 0): YamlValue {
  return parseYamlWithLines(src, lineOffset).value;
}

/** Line of the nearest node for a JSON pointer, walking up to the parent if needed. */
export function lineFor(lines: Map<string, number>, pointer: string): number | undefined {
  let p = pointer;
  for (;;) {
    const l = lines.get(p);
    if (l !== undefined) return l;
    if (p === '') return undefined;
    p = p.slice(0, p.lastIndexOf('/'));
  }
}

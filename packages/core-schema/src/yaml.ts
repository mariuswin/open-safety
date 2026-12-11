// Strict, dependency-free parser for the YAML subset used in open-safety files.
//
// Why not a full YAML library? Safety models must parse the same way for every
// reader (human, agent, CI). This subset is deliberately small and rejects the
// YAML features that cause surprises:
//   - anchors (&), aliases (*), tags (!), multiple documents (---)
//   - YAML 1.1 booleans (yes/no/on/off stay strings; only true/false are booleans)
//   - duplicate keys
//   - flow mappings with content ({a: 1}); use block mappings instead
// Supported: block mappings, block sequences, plain/quoted scalars, integers,
// decimals, true/false/null, flow sequences of scalars ([a, "b", 3]), and the
// block scalars | and > (with optional - chomping).

export class YamlError extends Error {
  line: number;
  constructor(message: string, line: number) {
    super(`line ${line}: ${message}`);
    this.line = line;
  }
}

type Scalar = string | number | boolean | null;
export type YamlValue = Scalar | YamlValue[] | { [k: string]: YamlValue };

const KEY_RE = /^((?:"(?:[^"\\]|\\.)*")|(?:'(?:[^']|'')*')|(?:[A-Za-z0-9_][A-Za-z0-9_\-. /()]*?))\s*:(?:\s+|$)/;

function indentOf(line: string): number {
  let i = 0;
  while (i < line.length && line[i] === ' ') i++;
  if (line[i] === '\t') throw new YamlError('tab characters are not allowed for indentation', 0);
  return i;
}

/** Remove a trailing comment (a # at line start or preceded by whitespace, outside quotes). */
function stripComment(s: string): string {
  let quote: string | null = null;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quote) {
      if (quote === '"' && ch === '\\') { i++; continue; }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      // quotes only open a quoted scalar at token start
      if (i === 0 || /[\s,\[:-]/.test(s[i - 1])) quote = ch;
      continue;
    }
    if (ch === '#' && (i === 0 || /\s/.test(s[i - 1]))) return s.slice(0, i).trimEnd();
  }
  return s.trimEnd();
}

function isBlank(line: string): boolean {
  const t = line.trim();
  return t === '' || t.startsWith('#');
}

function unquoteDouble(s: string, lineNo: number): string {
  let out = '';
  for (let i = 1; i < s.length - 1; i++) {
    const ch = s[i];
    if (ch !== '\\') { out += ch; continue; }
    const n = s[++i];
    const map: Record<string, string> = { n: '\n', t: '\t', '"': '"', '\\': '\\', '/': '/', r: '\r', '0': '\0' };
    if (n in map) out += map[n];
    else if (n === 'u') { out += String.fromCharCode(parseInt(s.slice(i + 1, i + 5), 16)); i += 4; }
    else throw new YamlError(`unsupported escape \\${n}`, lineNo);
  }
  return out;
}

function parseScalar(raw: string, lineNo: number): Scalar {
  const s = raw.trim();
  if (s === '' || s === '~' || s === 'null') return null;
  if (s[0] === '"') {
    if (s.length < 2 || s[s.length - 1] !== '"') throw new YamlError(`unterminated double-quoted string: ${s}`, lineNo);
    return unquoteDouble(s, lineNo);
  }
  if (s[0] === "'") {
    if (s.length < 2 || s[s.length - 1] !== "'") throw new YamlError(`unterminated single-quoted string: ${s}`, lineNo);
    return s.slice(1, -1).replace(/''/g, "'");
  }
  if (/^[&*!]/.test(s)) throw new YamlError(`anchors, aliases and tags are not allowed: ${s}`, lineNo);
  if (s.startsWith('{')) throw new YamlError('flow mappings ({...}) are not allowed; use a block mapping', lineNo);
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (/^[-+]?\d+$/.test(s)) return parseInt(s, 10);
  if (/^[-+]?(\d+\.\d*|\.\d+|\d+)([eE][-+]?\d+)?$/.test(s)) return parseFloat(s);
  return s;
}

function splitFlow(inner: string, lineNo: number): string[] {
  const parts: string[] = [];
  let cur = '';
  let quote: string | null = null;
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (quote) {
      cur += ch;
      if (quote === '"' && ch === '\\') { cur += inner[++i]; continue; }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; cur += ch; continue; }
    if (ch === '[' || ch === '{') throw new YamlError('nested flow collections are not allowed', lineNo);
    if (ch === ',') { parts.push(cur); cur = ''; continue; }
    cur += ch;
  }
  if (quote) throw new YamlError('unterminated quote in flow sequence', lineNo);
  if (cur.trim() !== '' || parts.length > 0) parts.push(cur);
  return parts;
}

function parseInline(raw: string, lineNo: number): YamlValue {
  const s = stripComment(raw).trim();
  if (s.startsWith('[')) {
    if (!s.endsWith(']')) throw new YamlError(`unterminated flow sequence: ${s}`, lineNo);
    const inner = s.slice(1, -1);
    if (inner.trim() === '') return [];
    return splitFlow(inner, lineNo).map((p) => {
      if (p.trim() === '') throw new YamlError('empty element in flow sequence', lineNo);
      return parseScalar(p, lineNo);
    });
  }
  if (s === '{}') return {};
  return parseScalar(s, lineNo);
}

function keyOf(c: string): { key: string; rest: string } | null {
  const m = KEY_RE.exec(c);
  if (!m) return null;
  let key = m[1];
  if (key[0] === '"') key = unquoteDouble(key, 0);
  else if (key[0] === "'") key = key.slice(1, -1).replace(/''/g, "'");
  return { key, rest: c.slice(m[0].length) };
}

function isSeqItem(c: string): boolean {
  return c === '-' || c.startsWith('- ');
}

export function parseYaml(src: string, lineOffset = 0): YamlValue {
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  let pos = 0;
  const ln = () => pos + 1 + lineOffset;

  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (t === '---' || t === '...') {
      // allow a single leading '---' only
      if (t === '---' && lines.slice(0, i).every(isBlank)) { lines[i] = ''; continue; }
      throw new YamlError('multiple YAML documents are not allowed', i + 1 + lineOffset);
    }
    if (/^\s*\t/.test(lines[i])) throw new YamlError('tab characters are not allowed for indentation', i + 1 + lineOffset);
  }

  function skipBlank() {
    while (pos < lines.length && isBlank(lines[pos])) pos++;
  }

  function parseNode(minIndent: number): YamlValue {
    skipBlank();
    if (pos >= lines.length) return null;
    const ind = indentOf(lines[pos]);
    if (ind < minIndent) return null;
    const c = lines[pos].slice(ind);
    if (isSeqItem(c)) return parseSeq(ind);
    if (keyOf(c)) return parseMap(ind);
    const v = parseInline(c, ln());
    pos++;
    skipBlank();
    if (pos < lines.length && indentOf(lines[pos]) > ind) throw new YamlError('unexpected indented content after scalar (multi-line plain scalars are not allowed; use | or >)', ln());
    return v;
  }

  function parseBlockScalar(header: string, parentIndent: number): string {
    const style = header[0];
    const chomp = header.slice(1).trim();
    if (chomp !== '' && chomp !== '-' && chomp !== '+') throw new YamlError(`unsupported block scalar header: ${header}`, ln());
    pos++;
    const body: string[] = [];
    let blockIndent = -1;
    while (pos < lines.length) {
      const l = lines[pos];
      if (l.trim() === '') { body.push(''); pos++; continue; }
      const ind = indentOf(l);
      if (ind <= parentIndent) break;
      if (blockIndent < 0) blockIndent = ind;
      if (ind < blockIndent) break;
      body.push(l.slice(blockIndent));
      pos++;
    }
    while (body.length && body[body.length - 1] === '') body.pop();
    let text: string;
    if (style === '|') text = body.join('\n');
    else {
      text = '';
      for (const b of body) {
        if (b === '') text += '\n';
        else text += (text === '' || text.endsWith('\n') ? '' : ' ') + b;
      }
    }
    if (chomp === '-') return text;
    return text + '\n';
  }

  function parseValueAfterKey(rest: string, ind: number): YamlValue {
    const r = stripComment(rest).trim();
    if (r === '') {
      pos++;
      skipBlank();
      if (pos >= lines.length) return null;
      const nInd = indentOf(lines[pos]);
      if (nInd > ind) return parseNode(nInd);
      if (nInd === ind && isSeqItem(lines[pos].slice(nInd))) return parseSeq(ind);
      return null;
    }
    if (r[0] === '|' || r[0] === '>') return parseBlockScalar(r, ind);
    const v = parseInline(r, ln());
    pos++;
    return v;
  }

  function parseMap(ind: number): { [k: string]: YamlValue } {
    const obj: { [k: string]: YamlValue } = {};
    for (;;) {
      skipBlank();
      if (pos >= lines.length) break;
      const i = indentOf(lines[pos]);
      if (i < ind) break;
      if (i > ind) throw new YamlError('unexpected indentation', ln());
      const c = lines[pos].slice(i);
      if (isSeqItem(c)) break;
      const kv = keyOf(c);
      if (!kv) throw new YamlError(`expected "key: value", got: ${c.trim()}`, ln());
      if (kv.key === '__proto__' || kv.key === 'constructor' || kv.key === 'prototype') throw new YamlError(`reserved key: ${kv.key}`, ln());
      if (Object.prototype.hasOwnProperty.call(obj, kv.key)) throw new YamlError(`duplicate key: ${kv.key}`, ln());
      obj[kv.key] = parseValueAfterKey(kv.rest, ind);
    }
    return obj;
  }

  function parseSeq(ind: number): YamlValue[] {
    const arr: YamlValue[] = [];
    for (;;) {
      skipBlank();
      if (pos >= lines.length) break;
      const i = indentOf(lines[pos]);
      if (i < ind) break;
      if (i > ind) throw new YamlError('unexpected indentation in sequence', ln());
      const c = lines[pos].slice(i);
      if (!isSeqItem(c)) break;
      const afterDash = c.slice(1);
      const rest = afterDash.trimStart();
      const col = i + 1 + (afterDash.length - rest.length);
      if (stripComment(rest).trim() === '') {
        pos++;
        skipBlank();
        if (pos < lines.length && indentOf(lines[pos]) > ind) arr.push(parseNode(indentOf(lines[pos])));
        else arr.push(null);
      } else if (keyOf(rest) || isSeqItem(rest)) {
        // "- key: v" starts a mapping (or nested sequence) whose indentation is the column after "- "
        lines[pos] = ' '.repeat(col) + rest;
        arr.push(isSeqItem(rest) ? parseSeq(col) : parseMap(col));
      } else if (rest[0] === '|' || rest[0] === '>') {
        arr.push(parseBlockScalar(stripComment(rest).trim(), ind));
      } else {
        arr.push(parseInline(rest, ln()));
        pos++;
      }
    }
    return arr;
  }

  skipBlank();
  if (pos >= lines.length) return null;
  const startIndent = indentOf(lines[pos]);
  const result = parseNode(startIndent);
  skipBlank();
  if (pos < lines.length) throw new YamlError(`unexpected content: ${lines[pos].trim()}`, ln());
  return result;
}

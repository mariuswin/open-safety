// Extract typed YAML blocks from Markdown model files.
//
// A model block is a fenced code block whose info string is `yaml os:<kind>`:
//
//   ```yaml os:hazard
//   id: H-01
//   ...
//   ```
//
// Everything else in the Markdown file (prose, tables, other code blocks) is
// human context. It is carried into the dossier but never interpreted.

import { parseYamlWithLines, YamlError, type YamlValue } from './yaml.ts';

export interface RawBlock {
  kind: string;
  file: string;
  /** 1-based line of the opening fence */
  line: number;
  /** nearest preceding Markdown heading, if any */
  heading: string | null;
  /** Markdown prose between that heading and this block (trimmed) */
  prose: string;
  value: YamlValue;
  /** JSON pointer -> absolute line in the Markdown file */
  lines: Map<string, number>;
}

export interface BlockError {
  file: string;
  line: number;
  message: string;
}

const OPEN_RE = /^(`{3,}|~{3,})\s*yaml\s+os:([a-z][a-z0-9-]*)\s*$/;
const ANY_FENCE_RE = /^(`{3,}|~{3,})/;

export function extractBlocks(markdown: string, file: string): { blocks: RawBlock[]; errors: BlockError[] } {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const blocks: RawBlock[] = [];
  const errors: BlockError[] = [];
  let heading: string | null = null;
  let prose: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const h = /^#{1,6}\s+(.*)$/.exec(line);
    if (h) { heading = h[1].trim(); prose = []; continue; }

    const fence = ANY_FENCE_RE.exec(line);
    if (!fence) { prose.push(line); continue; }

    const open = OPEN_RE.exec(line);
    const marker = fence[1];
    const start = i;
    const body: string[] = [];
    i++;
    while (i < lines.length && !lines[i].startsWith(marker)) body.push(lines[i++]);
    if (i >= lines.length) {
      errors.push({ file, line: start + 1, message: 'unterminated code fence' });
      break;
    }
    if (!open) continue; // some other code block: ignore
    try {
      const { value, lines } = parseYamlWithLines(body.join('\n'), start + 1);
      blocks.push({ kind: open[2], file, line: start + 1, heading, prose: prose.join('\n').trim(), value, lines });
    } catch (e) {
      const msg = e instanceof YamlError ? e.message.replace(/^line \d+: /, '') : String(e);
      errors.push({ file, line: e instanceof YamlError ? e.line : start + 1, message: `YAML: ${msg}` });
    }
    prose = [];
  }
  return { blocks, errors };
}

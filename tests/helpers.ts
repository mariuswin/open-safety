import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const DEMO = join(REPO, 'examples', 'bench-drill');
export const EXAMPLE_PACK = join(REPO, 'tests', 'template', 'example-pack');
export const CLI = join(REPO, 'packages', 'cli-reporter', 'src', 'cli.ts');

/** Copy the demo machine to a temp dir (pack path made absolute) so tests can mutate it. */
export function demoCopy(): string {
  const dir = mkdtempSync(join(tmpdir(), 'open-safety-test-'));
  cpSync(DEMO, dir, { recursive: true, filter: (src) => !src.includes('.open-safety') });
  edit(dir, 'machine.yaml', (s) => s.replace('path:../../tests/template/example-pack', `path:${EXAMPLE_PACK}`));
  return dir;
}

/** Replace text in a project file; fails loudly if the needle is missing so tests never pass vacuously. */
export function edit(dir: string, file: string, fn: (s: string) => string): void {
  const p = join(dir, file);
  const before = readFileSync(p, 'utf8');
  const after = fn(before);
  if (after === before) throw new Error(`edit of ${file} changed nothing`);
  writeFileSync(p, after);
}

export function replaceOnce(needle: string, replacement: string) {
  return (s: string) => {
    const i = s.indexOf(needle);
    if (i < 0) throw new Error(`needle not found: ${needle}`);
    return s.slice(0, i) + replacement + s.slice(i + needle.length);
  };
}

// AI-copilot bridge: a compact Markdown briefing an agent can read before
// editing a machine project. It says what may be edited, where each block
// lives, and which diagnostics are open — with file:line so the agent edits
// the source, never the generated artifacts.

import { relative } from 'node:path';
import type { CheckResult } from './check.ts';
import { ARTIFACT_DIR } from './check.ts';

export function renderContext(r: CheckResult): string {
  const L: string[] = [];
  const m = r.model;
  L.push('# open-safety agent context', '');
  L.push('Rules (see skills/skill.md in the open-safety repo):',
    '- Edit ONLY machine.yaml and the `yaml os:<kind>` blocks in the Markdown model files.',
    `- NEVER edit generated artifacts (${ARTIFACT_DIR}/: facts.lp, lean/Machine.lean, model.json, results.json, dossier/).`,
    '- NEVER write Clingo or Lean code for a machine; fix the model and re-run `open-safety check`.',
    '- Do not weaken risk estimates or risk-graph parameters to make a check pass; change the design instead and say so.',
    '- Never update an evidence sha256, valid_until or status to silence EVIDENCE-* errors: a changed or expired document needs human review first.', '');
  L.push(`Status: ${r.ok ? 'PASS' : 'FAIL'} (${r.diagnostics.filter((d) => d.severity === 'error').length} errors, ${r.diagnostics.filter((d) => d.severity === 'warning').length} warnings)`, '');
  if (m) {
    L.push('## Editable files', '', `- machine.yaml — identity, characteristics, regulations, standards, packs, include`);
    for (const f of m.files) {
      const blocks = [
        ...(m.limits?.source.file === f ? [`os:limits@${m.limits.source.line}`] : []),
        ...m.hazards.filter((x) => x.source.file === f).map((x) => `${x.id}@${x.source.line}`),
        ...m.measures.filter((x) => x.source.file === f).map((x) => `${x.id}@${x.source.line}`),
        ...m.safetyFunctions.filter((x) => x.source.file === f).map((x) => `${x.id}@${x.source.line}`),
        ...m.evidence.filter((x) => x.source.file === f).map((x) => `${x.id}@${x.source.line}`),
      ];
      L.push(`- ${f} — ${blocks.join(', ') || 'no blocks'}`);
    }
    L.push('', `Packs: ${m.packs.map((p) => `${p.manifest.name}@${p.manifest.version} (${relative(m.root, p.dir)})`).join(', ') || 'none'}`);
  }
  L.push('', '## Open diagnostics', '');
  const open = r.diagnostics.filter((d) => d.severity !== 'info');
  if (!open.length) L.push('none');
  for (const d of open) {
    L.push(`- ${d.severity} ${d.code} at ${d.source ? `${d.source.file}:${d.source.line}` : '(no location)'}${d.subject ? ` subject=${d.subject}` : ''}${d.related ? ` related=${d.related}` : ''}`,
      `  ${d.message}`, `  clause: ${d.clause}`);
  }
  L.push('');
  return L.join('\n');
}

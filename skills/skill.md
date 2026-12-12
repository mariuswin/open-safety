---
name: open-safety-modeling
description: Model a machine's safety case (limits, life-cycle phases, hazards, protective measures, ISO 13849-1 safety functions, evidence) as Markdown+YAML for the open-safety engine, run `open-safety check`, and fix clause-referenced diagnostics. Use when editing machine.yaml or `yaml os:<kind>` blocks, when asked for a risk assessment, PLr/PL verification, EU 2023/1230 applicability, or a CE dossier draft.
---

# Modelling a machine safely with open-safety

open-safety turns a machine model written in Markdown with small YAML blocks
into Clingo facts and Lean inputs, then lets **Clingo** judge normative
applicability (ISO 12100, Regulation (EU) 2023/1230, sector packs) and the
**Lean 4 kernel** prove each ISO 13849-1 safety function. You, the agent, only
edit the model. The verification code is fixed and deterministic.

## Hard rules

1. **Edit only** `machine.yaml` and the ```` ```yaml os:<kind> ```` blocks (plus
   surrounding prose) in the Markdown files listed under `include:`.
2. **Never edit generated artifacts**: anything under `.open-safety/`
   (`facts.lp`, `lean/Machine.lean`, `model.json`, `results.json`, `dossier/`).
   They are overwritten on every run. There is no two-way sync.
3. **Never write Clingo or Lean code for a machine.** If a rule seems wrong or
   missing, report it to the human; do not work around it in the model.
4. **Never weaken an estimate to make a check pass** (severity, exposure,
   S/F/P, DC, MTTFd, CCF). Fix the design, or ask the human. If you change any
   risk-relevant value, say so explicitly in your summary.
5. Reliability numbers (B10d, MTTFd, DC, CCF, declared PL) must come from a
   source the human gave you (data sheet, certificate, standard typical value).
   Put the source in the `source:`/`reference:` field. If you do not have one,
   leave the value out and tell the human; do not invent data.
6. Engineering judgements that need a human decision: S/F/P choice,
   accepting a residual risk (`residual_accepted`), declaring steps 1–2
   impracticable (`steps_1_2_impracticable`), e-stop exemption.
   Draft them, mark them clearly, and ask.
7. open-safety is an assistant tool, not a notified body. Never claim a
   machine "is compliant" or "certified"; say "passes the encoded checks".

## Workflow

```sh
nix develop -c open-safety context <machine-dir>   # briefing: files, block locations, open diagnostics
# edit Markdown/YAML blocks
nix develop -c open-safety check <machine-dir>     # exit 0 = no errors; --json for machine-readable output
nix develop -c open-safety dossier <machine-dir>   # CE dossier draft (Markdown)
```

Inside the open-safety repo use `node packages/cli-reporter/src/cli.ts` instead
of `open-safety`.

Every diagnostic has the form
`severity[CODE] file:line SUBJECT (related): message ↳ clause`. Go to
`file:line`, change the block, re-run.

## Block kinds

| Block                  | One per | Purpose (normative anchor) |
|------------------------|---------|----------------------------|
| `machine.yaml`         | project | identity, characteristics for applicability, regulations, standards, packs, include |
| `os:limits`            | project | limits of the machine, phases, zones (ISO 12100 5.3) |
| `os:hazard`            | hazard  | group/kind, zones, phases, `estimation` and `residual` risk elements (ISO 12100 5.4–5.6) |
| `os:measure`           | measure | 3-step method `step`, `kind`, `mitigates`, `safety_function`, cited `ehsr` (ISO 12100 6) |
| `os:safety-function`   | SF      | `hazards`, optional `plr_inputs` S/F/P + rationale (omit to let the kernel derive them from the hazards), subsystems input/logic/output (ISO 13849-1) |
| `os:evidence`          | E       | a file in the project (`ref`) pinned by `sha256`, with `source` (issuer), `valid_until` (date or `indefinite`), `status`, `kind`; `addresses` Annex III sections, `supports` model ids |
| `os:pack-data`         | any     | machine data a declared sector pack needs (`pack`, `kind` from its pack.yaml; integer units) |

The full schema is `packages/core-schema/schema/open-safety.schema.json`;
`examples/bench-drill/` is a complete, passing example. Quote EHSR numbers
(`"1.5.1"`) and use only the YAML subset (no anchors, no `{a: 1}` flow maps,
no tabs; `yes`/`no` are strings, not booleans).

`machine.yaml` selects the ISO 13849-1 edition (`editions: iso13849-1: 2015 | 2023`).
Do not switch the edition to make a check pass.

A subsystem is either **declared** or **designed**:

- **Declared** is for certified devices such as a safety relay: `pl_declared`
  + `reference`, and `pfh_declared` from the data sheet. Without a PFH the
  band limit is used, which is conservative.
- **Designed** gives `category` and `channels`, and `components` with
  `mttfd_years` or `b10d` + `usage`, plus `dc_percent` per component. Add
  `components_b` only if channel B differs. The fields `dc_avg_percent`,
  `ccf_measures` (preferred over `ccf_score`), `well_tried` and
  `test_equipment` complete it. Category 2 also needs `test_rate_ratio` or
  `test_on_demand`, and `test_channel_mttfd_years`.

The kernel computes PFH and PL like SISTEMA, so never type a computed PFH or
PL into a designed subsystem. The kernel also derives each hazard's PLr from
its initial estimate (slight → S1, serious/fatal → S2; rare → F1, frequent →
F2; possible → P1, impossible → P2). Prefer omitting `plr_inputs` so the PLr
follows the hazard estimates; declare them only with a rationale, and never
milder than a hazard. `occurrence_low` (2023 only) lowers PLr by one level and
requires every addressed hazard to be estimated with `occurrence: low`. It is
an engineering judgement for the human, never for the agent.

## Common diagnostics and the right fix

| Code | Usual correct fix |
|------|-------------------|
| `ISO12100-6.1-NOMEASURE` | add a protective measure for the hazard |
| `ISO12100-6.1-ORDER` | add a design (6.2) or safeguarding (6.3) measure before relying on instructions; only a human may justify `steps_1_2_impracticable` |
| `ISO12100-6.3.5-COMPLEMENTARY` | an e-stop is not a safeguard; add a guard / protective device |
| `ISO12100-5.6-RESIDUAL-*` | reduce risk further; acceptance is a human decision |
| `ISO12100-6.2.11-SRPCS` | link the measure to an `os:safety-function` |
| `ISO13849-A-PARAM` | S/F/P are milder than the estimate of the hazard in `related`: correct S/F/P or omit them (never lower the hazard estimate to match) |
| `ISO13849-A-OCCURRENCE-HAZARD` | `occurrence_low` claimed but a hazard has occurrence medium/high: remove the claim, or a human revisits the estimate |
| `ISO13849-PL-BELOW-PLR` | improve the weakest subsystem (category, DC, MTTFd) — a design change for the human |
| `ISO13849-ARCH-*`, `ISO13849-CCF` | model the real architecture; if the design lacks it, report it |
| `EVIDENCE-MISSING` | the subject needs evidence of that kind (validation report per safety function, `requires_evidence`, or a pack rule): add the real document and an `os:evidence` block that `supports` it; never invent a document |
| `EVIDENCE-UNUSABLE`, `EVIDENCE-EXPIRED`, `EVIDENCE-CHECKSUM`, `EVIDENCE-FILE` | the document is a draft, expired, changed or missing: a human reviews and re-issues it; only then update `sha256` / `valid_until` (`sha256sum <file>`) |
| `EU2023/1230-EHSR` | add the measure or evidence that addresses the section, or report that it is missing |
| `EU2023/1230-ANNEXI-COMPONENT` | record the supplier EU DoC in `supplier_doc` |
| `MODEL-*` | schema/reference errors: fix the block shape or the id |

## Packs

Sector rules come from packs declared in `machine.yaml` (`packs:`). If the
machine type is unknown, a pack is missing — ask which pack to add; do not
switch the type to `generic` to silence the error. See `docs/pack-contract.md`.

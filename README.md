# open-safety

**An open, Git-native Safety-as-Code engine.** Instead of clicking through
Safexpert and SISTEMA, you model a machine's limits, life-cycle phases,
hazards and protective measures as readable files in Git. **Clingo** checks
normative applicability (ISO 12100, EU Machinery Regulation 2023/1230, Type-C
rules from sector packs), the **Lean 4** kernel verifies the ISO 13849-1
safety functions, and the CLI writes the CE dossier draft.

> Status: round 1 — the rails plus one working vertical slice (a bench drill
> press). Schema `open-safety/v0`; expect breaking changes.

## Why agents may write the model

Humans **and** AI agents edit only readable Markdown files with small
embedded YAML blocks: one source of truth. Deterministic TypeScript compilers
in this repository translate those files into Clingo facts and Lean inputs.
**The LLM never writes verification code per machine.** Clingo judges
normative applicability, and the Lean kernel checks the math, with one
fixed-shape theorem per safety function that the kernel must prove. An agent
can get the model wrong. It cannot quietly change what "pass" means, and every
wrong input shows up as a reviewable diff in Git.

## Quickstart

Requires Nix with flakes. Nothing gets installed globally, and there are no
npm dependencies.

```sh
nix develop -c npm run demo   # check the bench drill + write its CE dossier draft
nix develop -c npm run test   # build the Lean kernel (re-checks all proofs) + 30 tests
```

The demo output, shortened:

```
open-safety check · Bench drill press BD-350
  model   5 files · 6 hazards · 7 measures · 2 safety functions · 3 evidence · packs: example-drill-pack@0.1.0
  tools   Lean (version 4.35.0, Release) · clingo version 5.8.3 · node v24.22.3

Safety functions — ISO 13849-1 (Lean kernel)
  SF-01  PLr d (S2 F2 P1)  →  PL achieved e   ✔ proved Machine.sf_1_meets_PLr
      input  SF01-IN      Cat 3 · MTTFd 100 y (high) · DCavg medium → PL e
      logic  SF01-LOGIC   declared by supplier → PL e
      output SF01-OUT     Cat 3 · MTTFd 100 y (high) · DCavg high → PL e
  ...
Risk assessment — ISO 12100 (Clingo)
  H-03  high (6)    → low (3)     Unclamped workpiece caught and rotated by the drill bit
  ...
Regulation (EU) 2023/1230 (Clingo)
  route   internal production control (module A) by the manufacturer; no notified body
  Annex III: 12/12 applicable EHSR addressed

PASS — 0 errors, 1 warnings
CE dossier draft → examples/bench-drill/.open-safety/dossier/bd-350-ce-dossier-draft.md
```

If you break the model, for example by giving the guard interlock's output a
single contactor:

```
error[ISO13849-PL-BELOW-PLR] safety/04-safety-functions.md:12 SF-01: PL achieved c is below PLr d (risk graph S2 F2 P1) [lean]
    ↳ ISO 13849-1:2015, 4.5.1 / 4.7
error[EU2023/1230-EHSR] 1.2.1: applicable essential health and safety requirement is not addressed ... [clingo]
    ↳ Regulation (EU) 2023/1230, Annex III
error[EU2023/1230-EHSR] 1.4.2.2: applicable essential health and safety requirement is not addressed ... [clingo]
    ↳ Regulation (EU) 2023/1230, Annex III
FAIL — 3 errors, 1 warnings
```

## UX contract

A machine project is a directory containing:

```
machine.yaml            identity, characteristics, regulations, standards, packs, include
safety/*.md             Markdown with ```yaml os:limits | os:hazard | os:measure |
                        os:safety-function | os:evidence``` blocks
.open-safety/           GENERATED: facts.lp, lean/Machine.lean, model.json,
                        results.json, dossier/  (git-ignored, never edited)
```

- `open-safety check [dir]` compiles the human files into the hidden artifacts,
  runs Lean and then Clingo, and exits 1 with clause-referenced `file:line`
  diagnostics. `--json` gives machine-readable output.
- `open-safety dossier [dir] [--out f.md]` runs the check, then writes the CE
  dossier draft. The output is deterministic and carries input hashes and the
  Git commit.
- `open-safety context [dir]` prints a briefing for AI agents: the editable
  blocks with line numbers, the open diagnostics, and the rules.
- Packs are declared in `machine.yaml` (Terraform-provider style). There is no
  two-way sync: the artifacts are derived, never edited.

See [`examples/bench-drill`](examples/bench-drill) for a full model and
[`skills/skill.md`](skills/skill.md) for the agent-facing instructions.

## Architecture

```
 machine.yaml + safety/*.md   (humans & agents edit ONLY these)
              │
              ▼
 ┌───────────────────────────────┐
 │ core-schema                   │  strict YAML subset · JSON Schema · ids/refs
 │  loader → IR (Model)          │  (no normative judgement here)
 └──────────────┬────────────────┘
        ┌───────┴──────────────────────────┐
        ▼                                  ▼
 ┌──────────────────────┐        ┌────────────────────────────┐
 │ iso13849-lean        │        │ iso12100-engine            │
 │  IR → Machine.lean   │        │  IR → facts.lp             │
 │  (data + 1 fixed     │verdicts│  + method.lp, iso12100.lp  │
 │   theorem per SF)    │───────▶│ eu-machinery-reg           │
 │  Lean kernel proves  │ facts  │  annexes.lp, regulation.lp │
 │  `(evaluate sf).pass │        │ sector packs (declared)    │
 │   = true` by decide  │        │  rules/*.lp → pack_check   │
 └──────────┬───────────┘        └─────────────┬──────────────┘
            │      ISO 13849-1 results          │ risk, route, EHSR, diag/6
            └──────────────┬────────────────────┘
                           ▼
              ┌───────────────────────────┐
              │ cli-reporter              │  diagnostics with file:line + clause
              │  check · dossier · context│  CE dossier draft (Markdown)
              └───────────────────────────┘
```

| Package | What it is |
|---|---|
| [`packages/core-schema`](packages/core-schema) | IR types, [JSON Schema](packages/core-schema/schema/open-safety.schema.json), strict YAML-in-Markdown loader, pack resolution |
| [`packages/iso12100-engine`](packages/iso12100-engine) | IR → ASP facts compiler; risk estimation method and the 3-step-method auditor (Clingo) |
| [`packages/eu-machinery-reg`](packages/eu-machinery-reg) | Regulation (EU) 2023/1230 scope, Annex I route and Annex III applicability (Clingo) |
| [`packages/iso13849-lean`](packages/iso13849-lean) | Lean 4 kernel for PLr and PL achieved; IR → Lean compiler and runner |
| [`packages/cli-reporter`](packages/cli-reporter) | CLI, report formatting, CE dossier generator, agent context bridge |
| [`tests/template/example-pack`](tests/template/example-pack) | illustrative sector pack: template and test fixture ([contract](docs/pack-contract.md)) |

It is one monorepo with lockstep versions. TypeScript runs through Node 24's
built-in type stripping, so there is no build step and no npm dependencies.

## What is actually encoded (v0)

**ISO 13849-1 (Lean, `packages/iso13849-lean/OpenSafety`)**, with clause
references to the 2015 edition:

- PLr from the risk graph (Annex A), encoded as a rule (S counts two steps, F
  and P one each), with anchor checks and monotonicity proofs over all inputs.
- B10d → MTTFd (Annex C.4) and channel MTTFd by parts count (Annex D.1). This
  is integer arithmetic that always rounds conservatively.
- The MTTFd bands and per-category caps (4.5.2) and the DCavg bands (4.5.3).
- The simplified procedure, category × DCavg × MTTFd → PL (4.5.4), written as
  a rule. The proofs show that category 2 never exceeds PL d and that a better
  MTTFd never lowers the PL.
- The architectural constraints visible in the model: channels for categories
  3/4, test equipment for category 2, well-tried components for category 1, and
  CCF ≥ 65 for categories 2–4 (Annex F).
- Series combination by PL_low / N_low (6.3), proved never to exceed the
  weakest subsystem for chains of up to three subsystems.
- `pass_sound`: a passing verdict implies no findings and PL achieved ≥ PLr.

**Not encoded yet:** PFH_D and Annex K numerics, MTTFd symmetrisation of
unequal channels (D.2), DCavg averaging over components (Annex E), T10d,
systematic failures (Annex G), software (4.6), the CCF checklist itself, the
ISO 13849-2 validation, and the changes in the 2023 edition (including its
optional occurrence-probability step in Annex A). DCavg, CCF score and
supplier-declared PLs are **taken as declared**.

**ISO 12100 (Clingo):** risk estimation with an explicit default method (an
additive index over the 5.5.2 risk elements; ISO 12100 prescribes no scoring),
coverage of life-cycle phases (5.4), the need for and order of the 3-step
method (6.1), e-stop not being a substitute for safeguarding (6.3.5), residual
risk evaluation and justification (5.6), control-dependent measures requiring
an SRP/CS (6.2.11), and consistency between the hazard estimate and the S/F/P
parameters.

**EU 2023/1230 (Clingo):** scope as machinery, a subset of Annex I (Part A
items on AI and self-evolving safety, a few Part B items), the Art. 25
conformity route, supplier DoCs for Annex I and II components, and 12 Annex III
sections with automatic or cited addressing. Annex III addressing is fed by the
Lean verdicts, so a failed proof un-addresses 1.2.1, 1.2.4.3 and 1.4.2.2.

## Positioning, honestly

- **This is an assistant tool, not a notified body.** Lean and Clingo verify
  what is encoded: the model you wrote against the rules this repository
  contains. They do not certify a machine, and they do not know about the
  hazard you forgot to model.
- The rule sets encode the *logic* of standards with clause references.
  **They do not reproduce standard text, tables or figures**, which are
  copyrighted. Check every rule against your licensed copy. Each data check in
  the Lean files exists so that one can be verified quickly.
- The project owner is a machine builder, not a lawyer. Nothing here is legal
  advice. The manufacturer remains responsible for the risk assessment, the
  choice of standards, and the EU declaration of conformity.
- Regulation (EU) 2023/1230 applies from 20 January 2027. Until then the
  Machinery Directive 2006/42/EC applies, and it is not encoded.

## Licence

[Apache-2.0](LICENSE). Chosen over MIT deliberately: safety tooling lives or dies by corporate adopters
(OEMs, consultancies, notified-body-adjacent software), and Apache-2.0's explicit patent grant
with retaliation clause is what their legal departments look for.

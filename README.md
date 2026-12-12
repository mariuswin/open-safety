<p align="center"><img src="assets/open-safety.svg" alt="open-safety logo" width="128"></p>

# open-safety

> [!WARNING]
> **Experimental: under active development.**
> open-safety is at an early stage. The rule sets, the Lean kernel and the
> model schema (`open-safety/v0`) are being built out and validated, and they
> will change without notice. Until a stable release, do not rely on results
> from this tool as the sole basis for a risk assessment, a PL verification or
> a declaration of conformity. Cross-check them with your established tools
> (e.g. SISTEMA) and qualified review. We are working towards a version that
> is ready for production use, so follow the repository for progress.

**An open, Git-native Safety-as-Code engine.** Instead of clicking through
Safexpert and SISTEMA, you model a machine's limits, life-cycle phases,
hazards and protective measures as readable files in Git. **Clingo** checks
normative applicability (ISO 12100, EU Machinery Regulation 2023/1230, Type-C
rules from sector packs), the **Lean 4** kernel verifies the ISO 13849-1
safety functions, and the CLI writes the CE dossier draft.

Current scope: the full pipeline working end to end on a demo machine (a
bench drill press), with SISTEMA-equivalent ISO 13849-1 calculation.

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
nix develop -c npm run test   # tsc, Lean kernel + validation build (re-checks all proofs), full suite (~3 min)
```

The demo output, shortened:

```
open-safety check · Bench drill press BD-350
  model   5 files · 6 hazards · 7 measures · 2 safety functions · 5 evidence · packs: example-drill-pack@0.1.0
  tools   Lean (version 4.35.0, Release) · clingo version 5.8.3 · node v24.22.3

Hazard → PLr (Lean kernel)  12/12 theorems proved
  H-01 S2 F2 P1 → d · H-02 S2 F2 P1 → d · H-03 S2 F2 P2 → e · H-04 S2 F1 P2 → d · ...

Safety functions — ISO 13849-1:2023 (Lean kernel)
  SF-01  PLr d (S2 F2 P1)  →  PFH ≤ 1.50e-7/h  →  PL achieved d   ✔ proved Machine.sf_1_meets_PLr
      input  SF01-IN      Cat 3 · MTTFd 100.0 y (high) · DCavg 67.4 % (low) · CCF 65 → PFH ≤ 1.03e-7 → PL d
      logic  SF01-LOGIC   declared by supplier → PFH ≤ 2.31e-9 → PL e
      output SF01-OUT     Cat 3 · MTTFd 100.0 y (high) · DCavg 99.0 % (high) · CCF 75 → PFH ≤ 4.40e-8 → PL e
  ...
Risk assessment — ISO 12100 (Clingo)
  H-03  high (6)    → low (3)     Unclamped workpiece caught and rotated by the drill bit
  ...
Regulation (EU) 2023/1230 (Clingo)
  route   internal production control (module A) by the manufacturer; no notified body
  Annex III: 12/12 applicable EHSR addressed

Evidence (as of 2026-12-12)  4/5 usable · requirements 4/4 satisfied

PASS — 0 errors, 1 warnings
CE dossier draft → examples/bench-drill/.open-safety/dossier/bd-350-ce-dossier-draft.md
```

If you break the model, for example by giving the guard interlock's output a
single contactor:

```
error[ISO13849-PL-BELOW-PLR] safety/04-safety-functions.md:16 SF-01: PL achieved c is below PLr d (risk graph S2 F2 P1) [lean]
    ↳ ISO 13849-1:2023, 6.1.1 / 10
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

```mermaid
flowchart TB
    src["machine.yaml + safety/*.md<br><i>humans & agents edit ONLY these</i>"]

    core["<b>core-schema</b><br>loader → IR (Model)<br>strict YAML subset · JSON Schema · ids/refs<br><i>no normative judgement here</i>"]

    lean["<b>iso13849-lean</b><br>IR → Machine.lean — data + 1 fixed theorem per SF<br>Lean kernel proves <code>(evaluate sf).pass = true</code> by decide"]

    asp["<b>iso12100-engine</b><br>IR → facts.lp + method.lp, iso12100.lp<br>eu-machinery-reg: annexes.lp, regulation.lp<br>sector packs (declared)<br>rules/*.lp → pack_check"]

    rep["<b>cli-reporter</b><br>check · dossier · context<br>diagnostics with file:line + clause<br>CE dossier draft (Markdown)"]

    src --> core
    core --> lean
    core --> asp
    lean -- "verdicts · facts" --> asp
    lean -- "ISO 13849-1 results" --> rep
    asp -- "risk, route, EHSR, diag/6" --> rep
```

| Package | What it is |
|---|---|
| [`packages/core-schema`](packages/core-schema) | IR types, [JSON Schema](packages/core-schema/schema/open-safety.schema.json), strict YAML-in-Markdown loader, pack resolution |
| [`packages/iso12100-engine`](packages/iso12100-engine) | IR → ASP facts compiler; risk estimation method and the 3-step-method auditor (Clingo) |
| [`packages/eu-machinery-reg`](packages/eu-machinery-reg) | Regulation (EU) 2023/1230 scope, Annex I route and Annex III applicability (Clingo) |
| [`packages/iso13849-lean`](packages/iso13849-lean) | Lean 4 kernel for PLr and PL achieved; IR → Lean compiler and runner |
| [`packages/cli-reporter`](packages/cli-reporter) | CLI, report formatting, CE dossier generator, agent context bridge |
| [`tests/template/example-pack`](tests/template/example-pack) | illustrative sector pack: template and test fixture ([contract](docs/pack-contract.md)) |
| [`packs/press-iso16092`](packs/press-iso16092) | sector pack for manually loaded presses (ISO 16092-1/-3, ISO 13855 safety distance), experimental; example machine [`examples/hydraulic-press`](examples/hydraulic-press) |

It is one monorepo with lockstep versions. TypeScript runs through Node 24's
built-in type stripping, so there is no build step. The only runtime
dependency is `yaml`; `typescript` and `@types/node` are used for type
checking.

## What is actually encoded (v0)

**ISO 13849-1 (Lean, `packages/iso13849-lean/OpenSafety`).** The edition,
2015 or 2023, is selected in `machine.yaml`; clause references and the
edition-specific rules follow it. The kernel encodes SISTEMA's quantitative
method, computed with exact rationals:

- **Hazard → PLr:** every hazard's initial ISO 12100 estimate is mapped to the
  risk graph parameters S/F/P (Annex A) and its PLr is a theorem
  (`hz_N_PLr`). A safety function either declares S/F/P (which must dominate
  every addressed hazard) or omits them and gets the worst case over its
  hazards. `pass_covers_hazards` proves that a passing safety function covers
  the PLr of every hazard it addresses; each machine gets an instance of it
  (`sf_N_covers_hazards`). The 2023 one-level reduction for a low probability
  of occurrence needs a justification and a `low` occurrence estimate on every
  addressed hazard.
- **Component and channel data:**
  - B10d → n_op, MTTFd and T10d (Annex C), with a warning when T10d is shorter
    than the mission time;
  - channel MTTFd by parts count (D.1) and symmetrisation of unequal channels (D.2);
  - MTTFd caps;
  - DCavg computed from the components (Annex E) or declared;
  - the CCF score from the Annex F measures.
- **PFH per subsystem:** from Markov models of the designated architectures.
  The kernel evaluates guaranteed bounds, and the result is never below
  Annex K at any of the 208 published points; see
  [docs/pfh-model.md](docs/pfh-model.md).
- **Category 2:** the test-rate rules (100×, or 25× with the factor 1.1) and
  the MTTFd of the test channel.
- **Category constraints:** the architectural constraints and the maximum PL
  per category.
- **Supplier subsystems:** declared PL and PFH; without a PFH, the upper limit
  of the PL band is used.
- **Safety function:** the PFH sum, with the PL capped by the weakest
  subsystem.
- **Proofs:** risk-graph monotonicity, `pass_sound` and
  `pass_covers_hazards`. `Spec.lean` restates the PL, DC and MTTFd bands, the
  category caps, the Annex C/D formulas and the PFH model rate tables from
  [docs/pfh-model.md](docs/pfh-model.md) declaratively, and proves for all
  inputs that the implementation matches them. 24 Annex K anchor points are
  kernel theorems (`OpenSafetyTests/AnnexK.lean`). Every verdict is a
  `decide +kernel` theorem, and the runner audits each machine theorem with `#print axioms`: a proof that rests
  on `sorryAx` or on a non-kernel axiom is not counted as proved.

**Not encoded yet:**

- mission times other than 20 years;
- the alternative method without MTTFd (2023, 6.1.9);
- fault exclusions and the PL e limit on them;
- DC limitation by test rate (2023, Annex E);
- software (2023, clause 7) and systematic failures;
- ISO 13849-2 validation.

Category 3 with DC low is up to 29 % conservative until the exact model
(ISO/TR 13849-3:2026) is available.

**ISO 12100 (Clingo):** risk estimation with an explicit default method (an
additive index over the 5.5.2 risk elements; ISO 12100 prescribes no scoring),
coverage of life-cycle phases (5.4), the need for and order of the 3-step
method (6.1), e-stop not being a substitute for safeguarding (6.3.5), residual
risk evaluation and justification (5.6), control-dependent measures requiring
an SRP/CS (6.2.11). The hazard → S/F/P → PLr step moved to the Lean kernel.

**Evidence as code (Clingo, `asp/evidence.lp`):** every `os:evidence` block
points at a file in the project, pinned by its SHA-256, with its issuer, a
validity date and a status. `open-safety check` recomputes the checksum and
evaluates validity as of today (or `--as-of YYYY-MM-DD`). A missing, changed
or expired file is an error, and evidence counts towards a requirement or an
Annex III section only while it is intact and unexpired. Evidence
requirements come from three places:

- the core: every safety function needs a `validation_report` (ISO 13849-2);
- the model: `requires_evidence: [test_report]` on a measure;
- sector packs: `pack_requires_evidence/4`, e.g. a Type-C rule.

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

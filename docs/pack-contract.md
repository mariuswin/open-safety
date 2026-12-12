# Sector pack contract (v0)

Sector packs add machine-type vocabulary and Type-C-standard rules on top of
the core engines, the way Terraform providers add resources: a machine project
declares only the packs it needs, and nothing else is loaded.

Real packs (ISO 10218 robots, SEMI S2/S8, EN 415 packaging, ISO 16090/23125
machine tools, ISO 3691-4 AGVs, ...) are meant to live in **separate
repositories**. This repository ships two packs:

- [`tests/template/example-pack`](../tests/template/example-pack): an
  illustrative pack that doubles as the template and a test fixture;
- [`packs/press-iso16092`](../packs/press-iso16092): the first real sector
  pack, for manually loaded presses (ISO 16092-1/-3, ISO 13855). It runs on
  [`examples/hydraulic-press`](../examples/hydraulic-press). It is
  experimental, and its clause references are marked `TODO(verify)`.

## Layout

```
<pack>/
  pack.yaml        manifest, validated against #/$defs/packManifest
  rules/*.lp       Clingo rules (only files listed in pack.yaml are loaded)
  README.md        scope, standards referenced, status
```

## Manifest (`pack.yaml`)

| Field           | Meaning |
|-----------------|---------|
| `name`          | slug, must equal the name used in `machine.yaml` |
| `version`       | semver `x.y.z` |
| `engine`        | compatible open-safety engine versions, e.g. `">=0.1.0 <0.2.0"` |
| `description`   | one paragraph |
| `standards`     | standards whose *logic* the pack encodes (references only, never text) |
| `machine_types` | machine-type slugs the pack provides (`machine.type` must come from the core vocabulary or a declared pack) |
| `rules`         | list of `rules/<name>.lp` |
| `data`          | optional: pack data kinds, `kind: { description, schema }` (see below) |

## Pack data (`yaml os:pack-data`)

Type-C rules need machine-specific numbers that the core vocabulary does not
have, such as the detection capability, stopping performance and mounting
distance of a light curtain. A pack declares **data kinds** in its manifest:

```yaml
data:
  espe:
    description: Light curtain guarding the tool area (ISO 13855 positioning)
    schema:
      type: object
      required: [measure, detection_capability_mm, stopping_performance_ms, distance_mm]
      properties:
        measure: { $ref: "#/$defs/id" }
        detection_capability_mm: { type: integer, minimum: 1 }
        stopping_performance_ms: { type: integer, minimum: 1 }
        distance_mm: { type: integer, minimum: 0 }
```

The machine project authors them in its Markdown files, next to the prose that
explains them:

````markdown
```yaml os:pack-data
id: ESPE-1
pack: press-iso16092
kind: espe
measure: M-01
detection_capability_mm: 14
stopping_performance_ms: 180
distance_mm: 400
```
````

The loader validates each block against the pack's schema
(`additionalProperties: false` by default) and reports errors at the block's
`file:line`. Field types must be `integer`, `string` (including core `$ref`s
such as `id`), `boolean` or arrays of those. ASP has no real numbers, so use
integer units such as mm and ms. The pack loader rejects other types.

## Declaring packs in `machine.yaml`

```yaml
packs:
  - name: example-drill-pack
    source: path:../../tests/template/example-pack   # relative to machine.yaml
    version: ">=0.1.0 <0.2.0"
```

Schema v0 supports `path:` sources only. `git:` sources pinned by a lockfile
(`open-safety.lock` with commit hashes) are planned; until then vendor packs as
Git submodules and point `path:` at them.

## Inputs a pack may read

All facts emitted by [`packages/iso12100-engine/src/facts.ts`](../packages/iso12100-engine/src/facts.ts)
(model ids are ASP strings, closed vocabularies are constants):

```
machine/1 machine_type/1 characteristic/2 feature/1 estop_exemption/0 regulation/1 standard/1 pack/1
phase_considered/1 zone/1
hazard/1 hazard_group/2 hazard_kind/2 hazard_zone/2 hazard_phase/2
est(H, initial|residual, Severity, Exposure, Occurrence, Avoidance)
residual_accepted/1 steps_1_2_impracticable/1
measure/1 measure_step/2 measure_kind/2 mitigates/2 measure_sf/2 measure_ehsr/2
sf/1 sf_kind/2 sf_hazard/2 sf_param(SF, s|f|p, Value) sf_param_declared/1
subsystem/2 subsystem_role/2 subsystem_device/2 subsystem_declared/1 supplier_doc/1
evidence/1 evidence_kind/2 evidence_addresses/2 evidence_supports/2 evidence_status/2
evidence_valid_until(E, YYYYMMDD) evidence_days_left(E, N)    (absent for valid_until: indefinite)
evidence_file_missing/1 evidence_checksum_mismatch/1          (computed by the loader)
measure_requires_evidence(M, Kind)
as_of(YYYYMMDD) edition(iso13849_1, 2015|2023)
pack_data(Pack, Kind, Id)                     one per os:pack-data block
pack_value(Id, Key, Value)                    one per field (per element for arrays); Key is a string
```

and the results of the Lean kernel (ISO 13849-1), all computed before Clingo runs:

```
sf_verified/1 sf_failed/1        verdict: theorem sf_N_meets_PLr accepted / rejected
hazard_plr(H, PL)                PLr of a hazard from its initial estimate   (theorem hz_N_PLr)
sf_plr(SF, PL)                   PLr of a safety function                    (theorem sf_N_PLr)
sf_pl(SF, PL)                    PL achieved, only for verified functions
pl_rank(PL, 0..4)                a=0 … e=4, for comparisons in rules
```

`sf_param/3` carries the declared risk graph parameters, or — when the safety
function omits `plr_inputs` (no `sf_param_declared/1`) — the parameters the
kernel derived from its hazards. Packs should compare PLs via `pl_rank/2`,
e.g. `pl_rank(P,R), R < 3` for "below PL d".

and the derived predicates of the core engines: `risk/4`, `needs_reduction/1`,
`mitigated/1`, `uses_step/2`, `primary/1`, `in_scope/0`, `ehsr_applies/1`,
`ehsr_addressed/2`, and from the evidence rules
([`asp/evidence.lp`](../packages/iso12100-engine/asp/evidence.lp))
`evidence_valid/1` (intact and unexpired), `evidence_usable/1` (valid and
released) and `evidence_required/4`.

## Outputs a pack may produce

Exactly three predicates:

```
pack_check(Pack, Id, Clause, Text, pass|fail).           % listed in report and dossier
pack_diag(Pack, Severity, Code, Clause, Subject, Related, Message).
pack_requires_evidence(Pack, Subject, Kind, Clause).     % checked by the core evidence rules
```

`pack_requires_evidence` states that `Subject` (a measure, safety function,
hazard or subsystem id) is not complete without released, intact, unexpired
evidence of `Kind` (`test_report`, `measurement`, `validation_report`,
`certificate`, ...) that lists it under `supports`. The core reports
`EVIDENCE-MISSING` / `EVIDENCE-UNUSABLE` with the pack's `Clause`; the pack
cannot mark evidence as sufficient itself.

`Severity` is `error | warning | info`; `Subject` should be a model id (an
`os:pack-data` id works too) so the CLI can point at `file:line`. Every check
needs a `Clause` reference.

`Message` (and the `Text` of a check) is a string, or `fmt(Template, Arg, ...)`:
the CLI fills each `{}` with the next argument. This lets rules report
computed values, for example
`fmt("installed at {} mm; ISO 13855 requires at least {} mm", X, S)`.

A pack may also add **Annex I mappings** for the machine types it provides:
`annex_i_type(presses_cold_metal, "press_cold_metal_manual").` The core then
derives the Annex I listing and the conformity route. A pack can only add
listings, never remove one.

## Rules the loader enforces

- `#script`, `#include`, `#external`, `#theory`, `#const`, `#show` are rejected
  (no code execution, no reaching outside the pack, no changing the output).
- Rule heads for core outputs (`diag`, `ehsr_addressed`, `route`, `risk`,
  `sf_verified`, `sf_plr`, `hazard_plr`, `evidence_usable`, `evidence_gap`,
  ...) are rejected: a pack cannot mark a requirement as met, a function as
  verified, or evidence as usable.
- Version and engine ranges must be satisfied.

## Conventions (not yet enforced)

- Prefix every helper predicate with a pack-specific prefix (`xdrill_` in the
  example) so packs cannot collide.
- Encode the logic of a standard with clause references; never copy standard
  text or tables (they are copyrighted).
- Ship mutation tests: a passing and a failing machine fixture per rule.

## Gaps found by the press pack

Writing `press-iso16092` against the v0 contract showed what a real Type-C
pack needs:

| Gap | Resolution |
|---|---|
| no place for machine-specific numbers (ESPE resolution, stopping time, distance) | **added:** pack data kinds + `os:pack-data` blocks → `pack_data/3`, `pack_value/3` |
| diagnostics could not report computed values (the required distance) | **added:** `fmt(Template, Args...)` messages |
| the core hard-coded pack machine types in its Annex I table | **changed:** packs state `annex_i_type/2` themselves (the press mapping moved into the pack) |
| light curtains (person-detecting devices, an Annex I Part B product) had no device type | **added:** core device `espe`; it needs a supplier DoC like a safety logic unit |
| Type-C evidence (stopping-time measurement) could not be required | **added with evidence as code:** `pack_requires_evidence/4` |
| PLr / PL from the kernel not visible to rules | **added:** `hazard_plr/2`, `sf_plr/2`, `sf_pl/2`, `pl_rank/2` |
| a Type-C **minimum PL** cannot enter the kernel's PLr theorem | open: PRESS-2 checks the kernel's PL achieved in Clingo. Planned: a kernel extension point `minimumPL` supplied as pack *data* (never pack proofs), so the floor becomes part of `sf_N_PLr` |
| packs cannot extend closed vocabularies (measure kinds such as "slide restraint", hazard group lists) | open: the press uses kind `other` plus a reference in pack data. Planned: manifest `vocabulary` entries mapped onto core kinds |
| EHSR coverage: 1.4.3 (protective devices), 1.6.1 (maintenance) not encoded; 1.5.1 applies only when `drive: electric`, which misses hydraulic machines with electrical equipment | open (EU engine coverage, not pack contract) |

## Not in v0

Packs cannot contribute Lean code (e.g. a Type-C standard's own PLr table).
The planned route is a fixed set of kernel extension points (e.g. a
`minimumPL : MachineType → SafetyFunctionKind → Option PL` table supplied as
data) so that packs still never write proofs.

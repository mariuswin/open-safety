# Sector pack contract (v0)

Sector packs add machine-type vocabulary and Type-C-standard rules on top of
the core engines, the way Terraform providers add resources: a machine project
declares only the packs it needs, and nothing else is loaded.

Real packs (ISO 10218 robots, SEMI S2/S8, EN 415 packaging, ISO 16090/23125
machine tools, ISO 3691-4 AGVs, ...) live in **separate repositories**. This
repository ships one illustrative pack, [`tests/template/example-pack`](../tests/template/example-pack),
which doubles as the template for new packs and as a test fixture.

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

`Severity` is `error | warning | info`; `Subject` should be a model id so the
CLI can point at `file:line`. Every check needs a `Clause` reference.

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

## Not in v0

Packs cannot contribute Lean code (e.g. a Type-C standard's own PLr table).
The planned route is a fixed set of kernel extension points (e.g. a
`minimumPL : MachineType → SafetyFunctionKind → Option PL` table supplied as
data) so that packs still never write proofs.

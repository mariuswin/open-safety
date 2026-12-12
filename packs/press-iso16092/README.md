# press-iso16092 — sector pack for manually loaded presses (cold working of metal)

**Status: experimental. Every clause reference and value marked `TODO(verify)`
in [`rules/press.lp`](rules/press.lp) must be checked against licensed copies of
the standards before the pack is relied on.** The pack encodes the *logic* of
the cited clauses with references; it reproduces no standard text or tables.

| Rule | What it checks | Source (logic) |
|---|---|---|
| Annex I | machine type `press_cold_metal_manual` is an EU 2023/1230 Annex I Part B machine (`annex_i_type/2`) | Regulation (EU) 2023/1230, Annex I Part B |
| `PRESS-SCOPE` | stroke > 6 mm and closing speed > 30 mm/s, else warning | ISO 16092-1:2017, 1 (TODO(verify)) |
| `PRESS-1` | a crushing hazard is identified in the tool zone | ISO 16092-1:2017, 4 (TODO(verify)) |
| `PRESS-2` | safety functions protecting the tool area achieve at least PL d (kernel result `sf_pl/2`); info when the risk graph gives less | ISO 16092-1:2017 (TODO(verify): level and clause) |
| `PRESS-3` | light-curtain distance ≥ S = K·T + C, computed in integer mm | ISO 13855:2010, 6.2 (TODO(verify)) |
| `PRESS-4` | the ESPE measure is supported by a valid `measurement` evidence (stopping performance) | ISO 13855:2010, 5; ISO 16092-1:2017 (TODO(verify)) |
| `PRESS-5` | hydraulic presses: the slide restraint measure mitigates the tool-zone crushing hazard in setting / maintenance | ISO 16092-3:2017 (TODO(verify)) |

## Model data

The pack declares two `os:pack-data` kinds in [`pack.yaml`](pack.yaml):

```yaml os:pack-data
id: PRESS
pack: press-iso16092
kind: press
tool_zone: tool            # zone id from os:limits
stroke_mm: 250
closing_speed_mm_s: 120
slide_restraint: M-03      # measure id
```

```yaml os:pack-data
id: ESPE-1
pack: press-iso16092
kind: espe
measure: M-01              # os:measure of kind protective_device
detection_capability_mm: 14
stopping_performance_ms: 180   # measured T (ESPE response + press stopping time)
distance_mm: 400
approach: perpendicular
```

Example machine: [`examples/hydraulic-press`](../../examples/hydraulic-press).

## Interpretations (flagged for review)

- Formula: K = 2000 mm/s and C = 8(d − 14) for d ≤ 40 mm, with C not below
  0 for d < 14 mm. S is at least 100 mm. Above 500 mm it is recomputed with
  K = 1600 mm/s and is at least 500 mm. For 40 < d ≤ 70 mm, K = 1600 mm/s and
  C = 850 mm. 1.6·T is rounded up to whole mm. ISO 13855 was revised in 2024;
  this pack encodes the 2010 edition.
- PL d as the Type-C minimum for safety functions protecting the tool area is
  an assumption until verified against ISO 16092-1/-3.
- The Type-C floor is checked on the PL achieved, as computed by the Lean
  kernel. It is not yet part of the kernel's PLr theorem; see "Not in v0" in
  [docs/pack-contract.md](../../docs/pack-contract.md).

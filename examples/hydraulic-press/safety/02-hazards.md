# HP-40 — Hazard identification and risk estimation

Hazards per ISO 12100:2010, 5.4, including the significant hazards of the
Type-C standard for presses. `estimation` is the risk without protective
measures.

## H-01 Crushing between the closing tools

```yaml os:hazard
id: H-01
title: Crushing of hands and fingers between upper and lower tool during the closing stroke
group: mechanical
kind: crushing
zones: [tool]
phases: [operation, setting]
estimation:
  severity: serious
  exposure: frequent
  occurrence: medium
  avoidance: impossible
  rationale: hands are in the tool area for every part; the closing stroke is too fast to withdraw
residual:
  severity: serious
  exposure: rare
  occurrence: low
  avoidance: impossible
  rationale: light curtain stops the stroke (SF-01), fixed guards at sides and rear
residual_accepted: Remaining risk from light-curtain failure is covered by the PL e design of SF-01.
```

## H-02 Gravity fall of the slide during die change

```yaml os:hazard
id: H-02
title: Crushing by unintended descent of the slide during die change and maintenance
group: mechanical
kind: crushing
zones: [tool]
phases: [setting, maintenance, cleaning]
estimation:
  severity: fatal
  exposure: rare
  occurrence: low
  avoidance: impossible
residual:
  severity: fatal
  exposure: rare
  occurrence: low
  avoidance: possible
  rationale: mechanical restraint holds the slide; descent is visible and slow on a restraint failure
residual_accepted: Residual risk after the mechanical restraint is accepted; setting procedure in the instructions.
```

## H-03 Injection of hydraulic fluid

```yaml os:hazard
id: H-03
title: Injection of hydraulic fluid from a burst hose under pressure
group: material_substance
kind: fluid_injection
zones: [hydraulics]
phases: [operation, maintenance]
estimation:
  severity: serious
  exposure: rare
  occurrence: low
  avoidance: possible
residual:
  severity: serious
  exposure: rare
  occurrence: low
  avoidance: possible
```

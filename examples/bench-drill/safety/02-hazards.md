# BD-350 — Hazard identification and risk estimation

Hazards identified per ISO 12100:2010, 5.4, estimated with the open-safety
default method (elements of risk, 5.5.2). `estimation` is the risk without
protective measures, `residual` the risk after all measures in
[03-measures.md](03-measures.md).

## H-01 Entanglement in the rotating spindle / chuck

Loose clothing, gloves or hair caught by the rotating chuck or drill bit.
Can lead to severe scalping or arm injuries.

```yaml os:hazard
id: H-01
title: Entanglement of hair, gloves or sleeves in the rotating chuck / drill bit
group: mechanical
kind: entanglement
zones: [spindle]
phases: [operation, setting]
consequence: serious, irreversible injury (scalping, fractures)
estimation:
  severity: serious
  exposure: frequent
  occurrence: medium
  avoidance: possible
  rationale: operator's hands and head are near the spindle during every drilling cycle; low spindle speeds give some chance to withdraw
residual:
  severity: serious
  exposure: rare
  occurrence: low
  avoidance: possible
  rationale: chuck guard must be closed for the spindle to run (SF-01)
```

## H-02 Cutting by the drill bit and swarf

```yaml os:hazard
id: H-02
title: Cuts from the rotating drill bit and sharp swarf
group: mechanical
kind: cutting
zones: [spindle, table]
phases: [operation, setting, cleaning]
estimation:
  severity: serious
  exposure: frequent
  occurrence: medium
  avoidance: possible
residual:
  severity: serious
  exposure: rare
  occurrence: low
  avoidance: possible
```

## H-03 Workpiece rotating with the drill bit

A workpiece that is not clamped can be caught by the bit ("propeller effect").

```yaml os:hazard
id: H-03
title: Unclamped workpiece caught and rotated by the drill bit
group: mechanical
kind: impact
zones: [table]
phases: [operation]
estimation:
  severity: serious
  exposure: frequent
  occurrence: high
  avoidance: impossible
residual:
  severity: serious
  exposure: frequent
  occurrence: low
  avoidance: possible
  rationale: machine vice supplied and table has T-slots; instructions require clamping
```

## H-04 Drawing-in at the belt drive

```yaml os:hazard
id: H-04
title: Drawing-in of fingers between belt and pulley
group: mechanical
kind: drawing_in
zones: [belt_drive]
phases: [maintenance, setting]
estimation:
  severity: serious
  exposure: rare
  occurrence: medium
  avoidance: impossible
residual:
  severity: serious
  exposure: rare
  occurrence: low
  avoidance: impossible
```

## H-05 Electric shock in the control box

```yaml os:hazard
id: H-05
title: Direct or indirect contact with live parts in the control box
group: electrical
kind: direct_indirect_contact
zones: [control_box]
phases: [commissioning, maintenance]
estimation:
  severity: fatal
  exposure: rare
  occurrence: low
  avoidance: impossible
residual:
  severity: fatal
  exposure: rare
  occurrence: low
  avoidance: impossible
residual_accepted: >
  Protection against electric shock per EN 60204-1 (IP54 enclosure, PE,
  automatic disconnection, tool-only access). Remaining risk only for
  electrically skilled persons working on the open enclosure, which is
  addressed in the maintenance instructions. Adequately reduced per 5.6.2.
```

## H-06 Manual handling of the 45 kg machine

```yaml os:hazard
id: H-06
title: Back injury or crushing of feet when lifting / moving the machine
group: ergonomic
kind: manual_handling
zones: [whole_machine]
phases: [transport, installation, decommissioning]
estimation:
  severity: serious
  exposure: rare
  occurrence: medium
  avoidance: possible
```

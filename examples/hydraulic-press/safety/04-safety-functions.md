# HP-40 — Safety functions (ISO 13849-1)

Both functions share the safety PLC and the two monitored directional valves
that stop the slide. Neither function declares `plr_inputs`: the Lean kernel
derives S/F/P from the hazard estimates and proves the PLr per hazard.

## SF-01 Light curtain stops the closing stroke

```yaml os:safety-function
id: SF-01
name: Light curtain interrupted -> closing stroke stopped, restart inhibited
kind: protective_device_trip
hazards: [H-01]
subsystems:
  - id: SF01-IN
    role: input
    device: espe
    pl_declared: e
    pfh_declared: 1.1e-8
    reference: Type 4 light curtain (IEC 61496-1/-2), PL e, PFH 1.1e-8 (illustrative)
    supplier_doc: light curtain maker EU DoC 2026-055
  - id: SF01-LOGIC
    role: logic
    device: safety_logic_unit
    pl_declared: e
    pfh_declared: 5e-9
    reference: safety PLC data sheet, PL e / SIL 3, PFH 5e-9 (illustrative)
    supplier_doc: PLC maker EU DoC 2026-208
  - id: SF01-OUT
    role: output
    device: valve
    description: two monitored directional valves in series (spool position monitoring), dual channel
    category: 4
    channels: 2
    components:
      - id: Y1
        mttfd_years: 150
        dc_percent: 99
        source: hydraulic valve, good engineering practice value (ISO 13849-1 Annex C, illustrative)
    ccf_measures: [separation, design_protection, well_tried, competence, emc_contamination, environment]
    well_tried: true
```

## SF-02 Emergency stop

```yaml os:safety-function
id: SF-02
name: Emergency stop -> slide stopped, pump motor off (stop category 0)
kind: emergency_stop
hazards: [H-01]
subsystems:
  - id: SF02-IN
    role: input
    device: estop_device
    description: two mushroom push-buttons, two positive-opening NC contacts each, cross-monitored
    supplier_doc: e-stop maker EU DoC 2024-077
    category: 4
    channels: 2
    components:
      - id: S1
        b10d: 100000
        dc_percent: 99
        source: ISO 13849-1 Annex C typical value class (illustrative)
    usage:
      days_per_year: 230
      hours_per_day: 16
      cycle_seconds: 144000
    ccf_measures: [separation, design_protection, well_tried, competence, emc_contamination]
    well_tried: true
  - id: SF02-LOGIC
    role: logic
    device: safety_logic_unit
    pl_declared: e
    pfh_declared: 5e-9
    reference: safety PLC data sheet, PL e / SIL 3, PFH 5e-9 (illustrative)
    supplier_doc: PLC maker EU DoC 2026-208
  - id: SF02-OUT
    role: output
    device: valve
    description: two monitored directional valves in series (spool position monitoring), dual channel
    category: 4
    channels: 2
    components:
      - id: Y1e
        mttfd_years: 150
        dc_percent: 99
        source: hydraulic valve, good engineering practice value (ISO 13849-1 Annex C, illustrative)
    ccf_measures: [separation, design_protection, well_tried, competence, emc_contamination, environment]
    well_tried: true
```

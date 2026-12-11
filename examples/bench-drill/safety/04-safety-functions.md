# BD-350 — Safety functions (ISO 13849-1)

Both safety functions share the safety relay (logic) and the two redundant
contactors K1/K2 with feedback monitoring (output). Reliability figures are
illustrative manufacturer-style values, not real data sheets.

PL achieved is computed like SISTEMA: PFH per subsystem from category, MTTFd
and DCavg (Markov models, kernel-checked upper bound), summed over the
subsystems of each safety function.

## SF-01 Guard interlock

Opening the chuck guard stops the spindle motor and prevents start-up while
the guard is open.

```yaml os:safety-function
id: SF-01
name: Chuck guard open -> spindle motor de-energised, start inhibited
kind: guard_interlock
hazards: [H-01, H-02]
plr_inputs:
  S: S2
  F: F2
  P: P1
  rationale: serious irreversible injury; operator near spindle on every cycle; low speeds and hand feed allow withdrawal
subsystems:
  - id: SF01-IN
    role: input
    device: interlock_switch
    description: two interlock switches (one positive-opening), dual channel into the relay
    supplier_doc: switch maker EU DoC 2026-114
    category: 3
    channels: 2
    components:
      - id: B1
        description: interlock switch, positive opening
        b10d: 2000000
        dc_percent: 90
        source: manufacturer data sheet (illustrative)
      - id: X1
        description: cable and connector, fault exclusion not claimed
        mttfd_years: 1000
        dc_percent: 60
    usage:
      days_per_year: 220
      hours_per_day: 8
      cycle_seconds: 960
    ccf_measures: [separation, design_protection, well_tried, competence, emc_contamination]
    well_tried: true
  - id: SF01-LOGIC
    role: logic
    device: safety_logic_unit
    pl_declared: e
    pfh_declared: 2.31e-9
    reference: safety relay data sheet, PL e / Cat. 4, PFH 2.31e-9 (illustrative)
    supplier_doc: relay maker EU DoC 2025-031
  - id: SF01-OUT
    role: output
    device: contactor
    description: K1 and K2 in series, mirror contacts read back by the relay (EDM)
    category: 3
    channels: 2
    components:
      - id: K1
        b10d: 1300000
        source: ISO 13849-1 Annex C typical value class (illustrative)
    usage:
      days_per_year: 220
      hours_per_day: 8
      cycle_seconds: 120
    dc_avg_percent: 99
    ccf_score: 75
    well_tried: true
```

## SF-02 Emergency stop

```yaml os:safety-function
id: SF-02
name: Emergency stop -> spindle motor de-energised (stop category 0)
kind: emergency_stop
hazards: [H-01, H-02]
plr_inputs:
  S: S2
  F: F2
  P: P1
  rationale: same hazards as SF-01; parameters must not be milder than the hazard estimate
subsystems:
  - id: SF02-IN
    role: input
    device: estop_device
    description: mushroom push-button with two positive-opening NC contacts, dual channel
    supplier_doc: e-stop maker EU DoC 2024-077
    category: 3
    channels: 2
    components:
      - id: S0
        b10d: 100000
        source: ISO 13849-1 Annex C typical value class (illustrative)
    usage:
      days_per_year: 220
      hours_per_day: 8
      cycle_seconds: 144000
    dc_avg_percent: 90
    ccf_score: 75
    well_tried: true
  - id: SF02-LOGIC
    role: logic
    device: safety_logic_unit
    pl_declared: e
    pfh_declared: 2.31e-9
    reference: safety relay data sheet, PL e / Cat. 4, PFH 2.31e-9 (illustrative)
    supplier_doc: relay maker EU DoC 2025-031
  - id: SF02-OUT
    role: output
    device: contactor
    category: 3
    channels: 2
    components:
      - id: K1e
        b10d: 1300000
    usage:
      days_per_year: 220
      hours_per_day: 8
      cycle_seconds: 120
    dc_avg_percent: 99
    ccf_score: 75
    well_tried: true
```

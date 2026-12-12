# BD-350 — Protective measures (3-step method)

Measures in the order of ISO 12100:2010, 6.1: inherently safe design (6.2),
safeguarding and complementary measures (6.3), information for use (6.4).

## Step 1 — inherently safe design

```yaml os:measure
id: M-03
title: Machine vice and T-slot table supplied as standard
step: inherent_design
kind: design_change
mitigates: [H-03]
description: Clamping means are part of the delivery so the workpiece never needs to be hand-held.
```

```yaml os:measure
id: M-05
title: Electrical equipment designed to EN 60204-1
step: inherent_design
kind: design_change
mitigates: [H-05]
ehsr: ["1.5.1"]
description: IP54 control box, protective bonding, automatic disconnection, enclosure opens only with a tool.
```

## Step 2 — safeguarding and complementary measures

```yaml os:measure
id: M-01
title: Interlocked movable chuck guard
step: safeguarding
kind: interlocked_movable_guard
mitigates: [H-01, H-02]
safety_function: SF-01
description: Hinged polycarbonate shield around chuck and bit; two interlock switches, monitored by the safety relay.
```

```yaml os:measure
id: M-04
title: Fixed head cover over belt drive (tool required to open)
step: safeguarding
kind: fixed_guard
mitigates: [H-04]
ehsr: ["1.4.1", "1.4.2.1"]
```

```yaml os:measure
id: M-02
title: Emergency stop push-button on the head
step: complementary
kind: emergency_stop
mitigates: [H-01, H-02]
safety_function: SF-02
requires_evidence: [test_report]
```

## Step 3 — information for use

```yaml os:measure
id: M-06
title: Warnings and operating instructions (clamping, no gloves, tie back hair)
step: information
kind: instruction
mitigates: [H-01, H-02, H-03, H-04]
ehsr: ["1.7.2"]
```

```yaml os:measure
id: M-07
title: Mass marking, lifting points and handling instructions
step: information
kind: instruction
mitigates: [H-06]
```

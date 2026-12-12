# HP-40 — Protective measures (3-step method, ISO 12100:2010, 6.1)

```yaml os:measure
id: M-01
title: Type 4 light curtain across the front of the tool area (stops the closing stroke)
step: safeguarding
kind: protective_device
mitigates: [H-01]
safety_function: SF-01
```

```yaml os:measure
id: M-02
title: Fixed guards at the sides and rear of the tool area
step: safeguarding
kind: fixed_guard
mitigates: [H-01]
ehsr: ["1.4.1", "1.4.2.1"]
```

```yaml os:measure
id: M-03
title: Mechanical slide restraint (safety block) used for die change and maintenance
step: safeguarding
kind: other
mitigates: [H-02]
```

```yaml os:measure
id: M-04
title: Hose routing behind fixed guards, hose shields, pressure relief before maintenance
step: inherent_design
kind: design_change
mitigates: [H-03]
```

```yaml os:measure
id: M-05
title: Emergency stop push-buttons at the front and rear
step: complementary
kind: emergency_stop
mitigates: [H-01]
safety_function: SF-02
```

```yaml os:measure
id: M-06
title: Warning signs at the tool area; instructions for die change with the slide restraint and hose inspection intervals
step: information
kind: instruction
mitigates: [H-02, H-03]
ehsr: ["1.7.2"]
```

# HP-40 — Press data for the press-iso16092 pack

Machine-specific data the Type-C rules need. The light-curtain stopping
performance is the measured value from E-02.

```yaml os:pack-data
id: PRESS
pack: press-iso16092
kind: press
tool_zone: tool
stroke_mm: 250
closing_speed_mm_s: 120
slide_restraint: M-03
```

```yaml os:pack-data
id: ESPE-1
pack: press-iso16092
kind: espe
measure: M-01
detection_capability_mm: 14
stopping_performance_ms: 180
distance_mm: 400
approach: perpendicular
```

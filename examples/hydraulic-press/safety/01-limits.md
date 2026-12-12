# HP-40 — Limits of the machine

Determination of the limits of the machinery per ISO 12100:2010, 5.3. One
operator loads a blank by hand, withdraws the hands through the light curtain
and starts the closing stroke with a foot switch. Die changes are done by the
setter with the slide resting on the mechanical restraint.

```yaml os:limits
intended_use: >
  Bending and punching of sheet metal parts up to 4 mm steel with dies
  approved by the manufacturer. Manual loading and unloading, one operator,
  professional workshop use.
foreseeable_misuse:
  - reaching into the tool area during the closing stroke
  - bypassing the light curtain (muting or mounting it farther from the tool)
  - die change without the slide restraint engaged
users:
  - trained press operators
  - setters (die change) and maintenance staff
space: Footprint 1.2 x 1.6 m, working height 950 mm; 1 m free space in front.
time: Design life 15 years, two shifts.
phases: [setting, operation, cleaning, maintenance]
zones:
  - id: tool
    name: Tool area between slide and bolster
  - id: hydraulics
    name: Hydraulic power unit and hoses
```

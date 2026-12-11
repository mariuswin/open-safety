# BD-350 — Limits of the machine

Determination of the limits of the machinery per ISO 12100:2010, 5.3.
The machine is a classic workshop bench drill: the operator stands in front of
the machine, clamps the workpiece in the machine vice and feeds the quill by
hand. The chuck guard is a hinged polycarbonate shield monitored by two
interlock switches.

```yaml os:limits
intended_use: >
  Drilling holes up to 16 mm diameter in steel, aluminium, wood and plastics.
  Workpiece clamped in the supplied machine vice or to the table. Professional
  workshop use, one operator.
foreseeable_misuse:
  - holding the workpiece by hand instead of clamping it
  - wearing gloves or loose clothing / long hair untied while drilling
  - defeating the chuck guard interlock
  - side milling with a drill bit (lateral load on the quill)
users:
  - trained workshop operators (adults)
  - maintenance staff (electrically skilled persons for the control box)
space: Bench mounted, footprint 330 x 520 mm, height 980 mm; 1 m free space in front.
time: Design life 10 years at 220 days/year, 8 h/day.
phases: [transport, installation, commissioning, setting, operation, cleaning, maintenance, decommissioning]
zones:
  - id: spindle
    name: Spindle, chuck and drill bit
  - id: table
    name: Worktable and machine vice
  - id: belt_drive
    name: Belt drive and pulleys under the head cover
  - id: control_box
    name: Control box with safety relay and contactors
  - id: whole_machine
    name: Machine as a whole (handling, installation)
```

# PFH model: how the kernel computes ISO 13849-1 Annex K

open-safety computes PL achieved the way SISTEMA does: a PFH per subsystem
from category, MTTFd and DCavg; PFH summed over the subsystems of a safety
function; PL from the total PFH, capped by the lowest subsystem PL. Annex K
is copyrighted data, so the kernel **computes** PFH from Markov models of
the designated architectures and never ships the table.

Code: [`packages/iso13849-lean/OpenSafety/ISO13849/`](../packages/iso13849-lean/OpenSafety/ISO13849)
(`Markov.lean`, `PFH.lean`, `Achieved.lean`).

## Modelling assumptions

From the IFA's description of the models behind Annex K (IFA Report 2/2017e, Annex G):

| Assumption | Value |
|---|---|
| Mission time | 20 years × 8760 h |
| PFH | expected number of hazardous events over the mission time / mission time; the system is repaired after a hazardous event or a detected fault |
| DCavg | lower key value of its band: 60 / 90 / 99 % |
| CCF | β = 2 % for categories 2, 3, 4 (CCF score ≥ 65) |
| Categories B, 1 | PFH = λD = 1 / MTTFd |

Calibrated against the published grid, because the IFA does not state them numerically:

| Constant | Value |
|---|---|
| Demand rate | 12 per year |
| Category 2 test channel | same MTTFd as the functional channel |
| Category 2 test rate | 100 × demand rate (a declared ratio between 25× and 100× applies the factor 1.1) |

Models (states, rates per hour, λ = 1/MTTFd):

- **Category 3 and 4:** OK → one channel failed undetected at 2(1−β)λ(1−DC);
  OK → function lost at βλ; one channel failed → function lost at λ; a demand
  while the function is lost is a hazardous event, then repair.
- **Category 2:** OK, test channel failed, functional channel failed and
  detectable (waiting for the test), and functional channel failed and not
  detectable. A test detects the failure and leads to the safe state; a demand
  that arrives first is a hazardous event.
- **Category 3 / 2 with DC high:** credited as DC medium (no Annex K column).

## How the kernel evaluates them

The expected number of hazardous events is computed as **guaranteed lower and
upper bounds**, with exact rationals and fixed-point numbers that are rounded
outward. The method is scaling and squaring of the matrix exponential on an
augmented Metzler generator, with a Taylor bound plus a tail bound (details in
`Markov.lean`). The verdict theorem `(evaluate edition sf).pass = true` is
proved by `decide +kernel`, so the Lean kernel itself evaluates every PFH
bound.

Not formally proved: that this algorithm bounds the exact CTMC solution. That
proof needs real analysis (Mathlib). The argument (monotonicity of products of
non-negative matrices) is written in `Markov.lean`.

## Validation against the published grid

The kernel's upper bound was checked against all 208 published points (the
IFA PLC disc, identical to Annex K Table K.1, plus the Cat 4 extension up to
2500 y). After the conservative margin of 2.5 % (`annexKMargin`, categories
2–4), the kernel result is **never below** the published value:

| Column | Points | Kernel / Annex K |
|---|---|---|
| Cat B | 24 | 1.000 – 1.009 (rounding only) |
| Cat 1 | 14 | 1.000 – 1.009 |
| Cat 2, DC low | 38 | 1.012 – 1.042 |
| Cat 2, DC medium | 38 | 1.015 – 1.051 |
| Cat 3, DC low | 38 | 1.020 – **1.287** |
| Cat 3, DC medium | 38 | 1.006 – 1.065 |
| Cat 4, DC high (30–2500 y) | 18 | 1.013 – 1.035 |

`tests/annex-k.test.ts` re-checks 24 anchor points on every test run.

**Known gap:** category 3 with DC low is up to 29 % conservative at low MTTFd.
At high MTTFd (≥ 62 y) it is within 4 %. The IFA's exact Cat 3 model is not
public. ISO/TR 13849-3:2026, "Markov model-based PFH calculation", is
expected to contain it, and buying it is the way to close this gap.

## Not covered yet

Mission times other than 20 years (+15 % per 5 years for categories 2–4), DC
interpolation between finer DC steps, as SISTEMA does, the alternative method
without MTTFd (2023, 6.1.9), fault exclusions, and DC limitation by test rate
(2023, Annex E).

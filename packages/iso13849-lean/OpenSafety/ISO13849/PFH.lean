/-
  open-safety · ISO 13849-1 kernel · PFH of the designated architectures

  ISO 13849-1 Annex K tabulates the average frequency of dangerous failure per
  hour (PFH) of each category as a function of MTTFd and DCavg. Annex K is
  copyrighted data, so it is NOT reproduced here. Instead the kernel
  *computes* PFH from Markov models of the designated architectures, following
  the modelling assumptions the IFA published (IFA Report 2/2017e, Annex G):

  * mission time 20 years of 8760 h; PFH = expected number of hazardous
    events over the mission time / mission time (repairable system: after a
    hazardous event or a detected fault the system is restored);
  * DCavg enters with the lower key value of its band (60 / 90 / 99 %);
  * CCF factor β = 2 % for categories 2, 3, 4 (CCF score ≥ 65);
  * categories B and 1: PFH = λD = 1 / MTTFd.

  Two constants are not stated numerically by the IFA and were CALIBRATED
  against the published Annex K grid (see docs/pfh-model.md for the full
  error table): 12 demands per year, and for category 2 a test channel with
  the same MTTFd as the functional channel and a test rate of 100 × the
  demand rate. With these, the models reproduce Annex K within about
  ± 2 % (Cat 2), −2…+4 % (Cat 3, DC medium) and ± 1.3 % (Cat 4, 30–2500 y).
  Category 3 with DC low is reproduced at high MTTFd but is CONSERVATIVE by
  up to +25 % at low MTTFd: the IFA's exact Cat 3 model is not public (it is
  expected in ISO/TR 13849-3:2026).

  Against the full published grid the calibrated models are at worst 2.1 %
  below Annex K (Cat 3, DC medium). A margin of 2.5 % (`annexKMargin`) is
  applied to categories 2, 3, 4 so that the kernel is never more optimistic
  than Annex K at any published grid point (checked in tests/annex-k.test.ts).

  The verdict always uses the kernel-proved UPPER bound of the PFH.
-/
import OpenSafety.ISO13849.Basic
import OpenSafety.ISO13849.Markov

namespace OpenSafety.ISO13849
open Markov

def hoursPerYear : Rat := 8760
def missionYears : Rat := 20
def missionHours : Rat := missionYears * hoursPerYear
/-- β for categories 2, 3, 4 (IFA assumption for a CCF score ≥ 65). -/
def beta : Rat := 1 / 50
/-- Calibrated demand rate (see header). -/
def demandsPerYear : Rat := 12
/-- Test rate / demand rate assumed for category 2 (ISO 13849-1:2015, 4.5.4 / 2023, 6.1.3.2.4). -/
def cat2TestRatio : Rat := 100

/-- Conservative margin on the calibrated Markov models (see header). -/
def annexKMargin : Rat := 1025 / 1000

/-- Key value of a DCavg band used by the PFH models (lower band limit). -/
inductive DCBand where | none | low | medium | high deriving DecidableEq, Repr

def DCBand.toString : DCBand → String | .none => "none" | .low => "low" | .medium => "medium" | .high => "high"

/-- DCavg band (2015: 4.5.3; 2023: 6.1.5). DC as an exact fraction 0‥1. -/
def dcBand (dc : Rat) : DCBand :=
  if dc < 6/10 then .none else if dc < 9/10 then .low else if dc < 99/100 then .medium else .high

def DCBand.key : DCBand → Rat | .none => 0 | .low => 6/10 | .medium => 9/10 | .high => 99/100

/-- Category 1 / 2 / 3 Markov models, rates per hour. `mttfd` in years. -/
def lambdaOf (mttfdYears : Rat) : Rat := 1 / (mttfdYears * hoursPerYear)

/-- Category 2: states 0 OK, 1 test channel failed, 2 functional channel failed and
    detectable (waiting for the next test), 3 functional channel failed and not
    detectable. Detection by a test leads to the safe state and repair; a demand
    in state 2 or 3 is a hazardous event, followed by repair. -/
def cat2Model (mttfdYears dc : Rat) : List Trans :=
  let l := lambdaOf mttfdYears
  let lte := l
  let c := beta * min l lte
  let d := demandsPerYear / hoursPerYear
  let t := cat2TestRatio * d
  [ ⟨0, 2, (l - c) * dc, false⟩, ⟨0, 3, (l - c) * (1 - dc) + c, false⟩, ⟨0, 1, lte - c, false⟩,
    ⟨1, 3, l, false⟩,
    ⟨2, 0, t, false⟩, ⟨2, 0, d, true⟩,
    ⟨3, 0, d, true⟩ ]

/-- Categories 3 and 4: states 0 OK, 1 one channel failed undetected, 2 safety
    function lost (both channels failed, or common cause failure). Detected
    single-channel faults lead to the safe state and repair (no state change at
    this level of abstraction). A demand in state 2 is a hazardous event. -/
def cat34Model (mttfdYears dc : Rat) : List Trans :=
  let l := lambdaOf mttfdYears
  let d := demandsPerYear / hoursPerYear
  [ ⟨0, 1, 2 * (1 - beta) * l * (1 - dc), false⟩, ⟨0, 2, beta * l, false⟩,
    ⟨1, 2, l, false⟩, ⟨2, 0, d, true⟩ ]

/-- Kernel-checked lower and upper bounds of PFH (per hour) for a category,
    channel MTTFd (already capped) and DCavg band. -/
def pfhBounds (cat : Category) (mttfdYears : Rat) (dc : DCBand) : Rat × Rat :=
  match cat with
  | .B | .one => let l := lambdaOf mttfdYears; (l, l)
  | .two =>
    let (lo, hi) := expectedHazards 4 (cat2Model mttfdYears (min dc.key (9/10))) missionHours
    (lo / missionHours * annexKMargin, hi / missionHours * annexKMargin)
  | .three =>
    let (lo, hi) := expectedHazards 3 (cat34Model mttfdYears (min dc.key (9/10))) missionHours
    (lo / missionHours * annexKMargin, hi / missionHours * annexKMargin)
  | .four =>
    let (lo, hi) := expectedHazards 3 (cat34Model mttfdYears dc.key) missionHours
    (lo / missionHours * annexKMargin, hi / missionHours * annexKMargin)

/-- PL from PFH (2015: 4.5.1 / Table 2; 2023: 6.1.1). `none` if PFH ≥ 10⁻⁴. -/
def plOfPFH (pfh : Rat) : Option PL :=
  if pfh < 1 / 10000000 then some .e
  else if pfh < 1 / 1000000 then some .d
  else if pfh < 3 / 1000000 then some .c
  else if pfh < 1 / 100000 then some .b
  else if pfh < 1 / 10000 then some .a
  else none

/-- Largest PFH still inside a PL band: used for subsystems declared only by PL. -/
def PL.maxPFH : PL → Rat
  | .e => 1 / 10000000 | .d => 1 / 1000000 | .c => 3 / 1000000 | .b => 1 / 100000 | .a => 1 / 10000

/-- Highest PL a category can claim (designated architectures). -/
def Category.maxPL : Category → PL
  | .B => .b | .one => .c | .two => .d | .three => .e | .four => .e

/-- Per-channel MTTFd cap (2015: 4.5.2; 2023: 6.1.4): 100 y, 2500 y for category 4. -/
def Category.mttfdCap : Category → Rat
  | .four => 2500
  | _ => 100

/-! Data checks on the band boundaries. -/
example : plOfPFH (99 / 1000000000) = some .e := by decide +kernel
example : plOfPFH (1 / 10000000) = some .d := by decide +kernel
example : plOfPFH (29 / 10000000) = some .c := by decide +kernel
example : plOfPFH (1 / 10000) = none := by decide +kernel
theorem maxPFH_in_band : (PL.all.all fun p => plOfPFH (p.maxPFH * 99 / 100) == some p) = true := by decide +kernel

end OpenSafety.ISO13849

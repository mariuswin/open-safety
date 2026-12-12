/-
  open-safety · ISO 13849-1 kernel · specification and refinement proofs

  This module states, *independently of the implementation*, what the kernel's
  tables and formulas are supposed to be, and proves for ALL inputs that the
  implementation (PFH.lean, Achieved.lean) refines that specification.

  The specification is written relationally (intervals, equations), the way the
  normative clauses and docs/pfh-model.md describe them; the implementation is
  written as executable decision procedures. A typo in a threshold of either
  one breaks a proof here.

  Sources (logic only, no text reproduced):
  * PL bands by PFH ........ ISO 13849-1:2015, 4.5.1 (Table 2) / 2023, 6.1.1
  * MTTFd bands, caps ...... 2015, 4.5.2 (Table 5) / 2023, 6.1.4
  * DC bands ............... 2015, 4.5.3 (Table 6) / 2023, 6.1.5
  * maximum PL per category  2015, 6.2 / 2023, 6.1.3.2 (designated architectures)
  * B10d → MTTFd, T10d ..... Annex C
  * parts count, D.2 ....... Annex D
  * PFH models ............. docs/pfh-model.md (IFA Report 2/2017e, Annex G
                             assumptions + calibrated constants)

  INTERPRETATIONS (flagged for expert review):
  * PFH below 10⁻⁸ /h is classified PL e (the standard's PL e band starts at
    10⁻⁸; a better value is not a worse PL). `plOfPFH_e_lower` makes the
    deviation from the literal band explicit.
  * MTTFd above the cap is credited with the cap (100 y; 2500 y for Cat 4).
-/
import OpenSafety.ISO13849.Achieved

namespace OpenSafety.ISO13849.Spec
open OpenSafety.ISO13849

/-! ## 1. PL bands by average probability of dangerous failure per hour -/

/-- Lower limit of the PFH band of a PL (per hour). -/
def bandLo : PL → Rat
  | .e => 1 / 100000000 | .d => 1 / 10000000 | .c => 1 / 1000000 | .b => 3 / 1000000 | .a => 1 / 100000
/-- Upper limit (exclusive) of the PFH band of a PL. -/
def bandHi : PL → Rat
  | .e => 1 / 10000000 | .d => 1 / 1000000 | .c => 3 / 1000000 | .b => 1 / 100000 | .a => 1 / 10000

/-- The normative band relation. -/
def InBand (p : PL) (x : Rat) : Prop := bandLo p ≤ x ∧ x < bandHi p

/-- The bands are contiguous: each band starts where the next better one ends. -/
theorem bands_contiguous :
    bandHi .e = bandLo .d ∧ bandHi .d = bandLo .c ∧ bandHi .c = bandLo .b ∧ bandHi .b = bandLo .a := by decide +kernel

/-- Every band is non-empty. -/
theorem bands_nonempty : ∀ p ∈ PL.all, bandLo p < bandHi p := by decide +kernel

/-- Implementation ⊑ specification: a PFH inside a band is classified as that PL. -/
theorem plOfPFH_complete (p : PL) (x : Rat) (h : InBand p x) : plOfPFH x = some p := by
  unfold InBand at h
  cases p <;> simp only [bandLo, bandHi] at h <;> unfold plOfPFH <;>
    (repeat' split) <;> first | rfl | (exfalso; grind)

/-- Soundness: the PL returned lies in its normative band (PL e: below its upper limit). -/
theorem plOfPFH_sound (p : PL) (x : Rat) (hx : plOfPFH x = some p) :
    x < bandHi p ∧ (p ≠ .e → bandLo p ≤ x) := by
  unfold plOfPFH at hx
  (repeat' split at hx) <;> cases hx <;> simp only [bandLo, bandHi] <;>
    exact ⟨by grind, fun hne => by first | exact absurd rfl hne | grind⟩

/-- No PL can be claimed exactly when PFH reaches the upper limit of PL a. -/
theorem plOfPFH_none (x : Rat) : plOfPFH x = none ↔ bandHi .a ≤ x := by
  unfold plOfPFH bandHi
  (repeat' split) <;> simp <;> grind

/-- Interpretation: values below the PL e band are classified PL e. -/
theorem plOfPFH_e_lower (x : Rat) (h : x < bandLo .e) : plOfPFH x = some .e := by
  simp only [bandLo] at h
  unfold plOfPFH
  (repeat' split) <;> first | rfl | (exfalso; grind)

/-- A smaller PFH never gives a worse PL (the classification is antitone). -/
theorem plOfPFH_antitone (x y : Rat) (hxy : x ≤ y) (q : PL) (hy : plOfPFH y = some q) :
    ∃ p, plOfPFH x = some p ∧ p.atLeast q = true := by
  have ⟨hyq, _⟩ := plOfPFH_sound q y hy
  cases hp : plOfPFH x with
  | none =>
    have := (plOfPFH_none x).mp hp
    cases q <;> simp only [bandHi] at this hyq <;> grind
  | some p =>
    refine ⟨p, rfl, ?_⟩
    have ⟨_, hlo⟩ := plOfPFH_sound p x hp
    cases p <;> cases q <;> first | decide | (exfalso; have := hlo (by decide); simp only [bandLo, bandHi] at *; grind)

/-- PFH assumed for a subsystem declared only by its PL: the upper band limit. -/
theorem maxPFH_is_bandHi (p : PL) : p.maxPFH = bandHi p := by cases p <;> rfl

/-! ## 2. Diagnostic coverage bands and key values -/

/-- Normative DC bands (as fractions). -/
def InDC : DCBand → Rat → Prop
  | .none, x => x < 6 / 10
  | .low, x => 6 / 10 ≤ x ∧ x < 9 / 10
  | .medium, x => 9 / 10 ≤ x ∧ x < 99 / 100
  | .high, x => 99 / 100 ≤ x

theorem dcBand_spec (b : DCBand) (x : Rat) : dcBand x = b ↔ InDC b x := by
  unfold dcBand
  cases b <;> simp only [InDC] <;> (repeat' split) <;> simp <;> grind

/-- docs/pfh-model.md: DCavg enters the PFH models with the lower key value of its band. -/
theorem dc_key_lower (x : Rat) (h0 : 0 ≤ x) : (dcBand x).key ≤ x := by
  unfold dcBand
  (repeat' split) <;> simp only [DCBand.key] <;> grind

theorem dc_key_in_band (b : DCBand) : dcBand b.key = b := by cases b <;> decide +kernel

/-! ## 3. MTTFd bands and caps -/

def InMttfd : String → Rat → Prop
  | "not acceptable", y => y < 3
  | "low", y => 3 ≤ y ∧ y < 10
  | "medium", y => 10 ≤ y ∧ y < 30
  | "high", y => 30 ≤ y
  | _, _ => False

theorem mttfdBand_sound (y : Rat) : InMttfd (MttfdBand y) y := by
  unfold MttfdBand
  (repeat' split) <;> simp only [InMttfd] <;> grind

/-- Cap of the per-channel MTTFd: 100 years, 2500 years for category 4. -/
theorem mttfdCap_spec (c : Category) : c.mttfdCap = if c = .four then 2500 else 100 := by
  cases c <;> rfl

/-! ## 4. Maximum PL per designated architecture -/

/-- Normative maximum PL of each category. -/
def maxPLSpec : Category → PL
  | .B => .b | .one => .c | .two => .d | .three => .e | .four => .e

theorem maxPL_spec (c : Category) : c.maxPL = maxPLSpec c := by cases c <;> rfl

/-- Capping with the category never exceeds the category's maximum PL. -/
theorem capped_le_max (p : PL) (c : Category) : (maxPLSpec c).atLeast (PL.min p c.maxPL) = true := by
  cases p <;> cases c <;> decide

/-! ## 5. Annex C and D formulas -/

/-- Annex C: MTTFd = B10d / (0.1 · n_op) for usable usage data. -/
theorem b10d_mttfd (c : Rat) (u : Usage) (h : 0 < u.nopPerYear) :
    (Reliability.b10d c u).mttfdYears = c / ((1 / 10) * u.nopPerYear) := by
  simp only [Reliability.mttfdYears]
  split <;> grind

/-- Annex C: T10d = B10d / n_op, hence MTTFd = 10 · T10d. -/
theorem b10d_t10d (c : Rat) (u : Usage) (h : 0 < u.nopPerYear) :
    (Reliability.b10d c u).t10dYears = some (c / u.nopPerYear) ∧
    (Reliability.b10d c u).mttfdYears = 10 * (c / u.nopPerYear) := by
  simp only [Reliability.t10dYears, Reliability.mttfdYears]
  constructor <;> split <;> first | rfl | grind

/-- Annex C: n_op = d_op · h_op · 3600 / t_cycle. -/
theorem nop_spec (u : Usage) (h : 0 < u.cycleSeconds) :
    u.nopPerYear = u.daysPerYear * u.hoursPerDay * 3600 / u.cycleSeconds := by
  unfold Usage.nopPerYear; split <;> grind

/-- Annex D, eq. D.2 as printed in docs: 2/3 · (a + b − a·b/(a + b)). -/
theorem symmetrise_spec (a b : Rat) (ha : 0 < a) (hb : 0 < b) :
    symmetrise a b = 2 / 3 * (a + b - a * b / (a + b)) := by
  unfold symmetrise
  split
  · grind
  have hab : a + b ≠ 0 := by grind
  have : 1 / (1 / a + 1 / b) = a * b / (a + b) := by grind
  rw [this]

/-- D.2 for equal channels returns the channel value. -/
theorem symmetrise_equal (a : Rat) (ha : 0 < a) : symmetrise a a = a := by
  rw [symmetrise_spec a a ha ha]; grind

/-! ## 6. PFH models (docs/pfh-model.md, "Modelling assumptions" and "Models") -/

theorem mission_spec : missionHours = 20 * 8760 := by decide +kernel
theorem beta_spec : beta = 2 / 100 := by decide +kernel
theorem demand_spec : demandsPerYear = 12 := rfl
theorem cat2_test_spec : cat2TestRatio = 100 := rfl
theorem dc_keys_spec : DCBand.low.key = 60 / 100 ∧ DCBand.medium.key = 90 / 100 ∧ DCBand.high.key = 99 / 100 := by decide +kernel
theorem margin_spec : annexKMargin = 1 + 25 / 1000 := by decide +kernel

/-- Categories B and 1: PFH = λD = 1 / MTTFd (in hours), no margin. -/
theorem catB1_spec (m : Rat) (d : DCBand) :
    pfhBounds .B m d = (1 / (m * 8760), 1 / (m * 8760)) ∧ pfhBounds .one m d = (1 / (m * 8760), 1 / (m * 8760)) := by
  simp [pfhBounds, lambdaOf, hoursPerYear]

/-- Categories 3 and 4, transcribed from docs/pfh-model.md: with λ = 1/MTTFd,
    OK → one channel failed undetected at 2(1−β)λ(1−DC); OK → function lost at βλ;
    one channel failed → function lost at λ; a demand while the function is lost
    is a hazardous event, then repair. -/
def cat34Spec (lam dc d : Rat) : List Markov.Trans :=
  [ ⟨0, 1, 2 * (1 - 2 / 100) * lam * (1 - dc), false⟩, ⟨0, 2, 2 / 100 * lam, false⟩,
    ⟨1, 2, lam, false⟩, ⟨2, 0, d, true⟩ ]

theorem cat34Model_spec (m dc : Rat) : cat34Model m dc = cat34Spec (lambdaOf m) dc (12 / 8760) := by
  simp [cat34Model, cat34Spec, beta, demandsPerYear, hoursPerYear] <;> grind

/-- Category 2, transcribed from docs/pfh-model.md: states OK (0), test channel failed
    (1), functional channel failed and detectable (2), failed and not detectable (3);
    test channel with the same MTTFd as the functional channel; tests at 100 × the
    demand rate lead to the safe state and repair; a demand in 2 or 3 is a
    hazardous event, then repair. CCF (β) moves to the undetectable state. -/
def cat2Spec (lam dc d : Rat) : List Markov.Trans :=
  let c := 2 / 100 * lam
  [ ⟨0, 2, (lam - c) * dc, false⟩, ⟨0, 3, (lam - c) * (1 - dc) + c, false⟩, ⟨0, 1, lam - c, false⟩,
    ⟨1, 3, lam, false⟩,
    ⟨2, 0, 100 * d, false⟩, ⟨2, 0, d, true⟩,
    ⟨3, 0, d, true⟩ ]

theorem cat2Model_spec (m dc : Rat) : cat2Model m dc = cat2Spec (lambdaOf m) dc (12 / 8760) := by
  simp [cat2Model, cat2Spec, beta, demandsPerYear, hoursPerYear, cat2TestRatio] <;> grind

/-- docs/pfh-model.md: categories 2 and 3 with DC high are credited as DC medium
    (Annex K has no such column). -/
theorem cat23_dc_high_as_medium (m : Rat) :
    pfhBounds .two m .high = pfhBounds .two m .medium ∧ pfhBounds .three m .high = pfhBounds .three m .medium := by
  have : min DCBand.high.key (9 / 10) = min DCBand.medium.key (9 / 10) := by decide +kernel
  constructor <;> simp only [pfhBounds, this]

end OpenSafety.ISO13849.Spec

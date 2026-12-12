/-
  open-safety · kernel validation · Annex K anchor theorems

  "The implemented calculation matches the normative table", stated and proved
  by the Lean kernel: for each anchor point of ISO 13849-1 Annex K (2015
  Table K.1 / 2023 Annex K), the kernel's proved PFH upper bound for that
  category, MTTFd and DCavg band is
    * never below the published value (conservative), and
    * above it by at most the documented deviation of the column
      (docs/pfh-model.md, "Validation against the published grid").
  With `Spec.plOfPFH_antitone` this implies that the kernel never classifies a
  better PL than the published value (`kernel_PL_conservative`).

  The reference values are TEST FIXTURES ONLY (24 of the 208 points, as
  published in the IFA's public PLC disc). They live in this separate library;
  the kernel library `OpenSafety` never reads them.
-/
import OpenSafety

namespace OpenSafetyTests.AnnexK
open OpenSafety.ISO13849

/-- Kernel upper bound of PFH (per hour). -/
def kernelPFH (c : Category) (mttfd : Rat) (dc : DCBand) : Rat := (pfhBounds c mttfd dc).2

/-- The anchor property: conservative, and within `dev` percent of the reference. -/
def Matches (c : Category) (mttfd : Rat) (dc : DCBand) (ref : Rat) (dev : Nat) : Prop :=
  ref ≤ kernelPFH c mttfd dc ∧ kernelPFH c mttfd dc ≤ ref * (100 + dev) / 100

instance (c : Category) (m : Rat) (dc : DCBand) (ref : Rat) (dev : Nat) : Decidable (Matches c m dc ref dev) :=
  inferInstanceAs (Decidable (_ ∧ _))

/-- From any matching anchor: the kernel never claims a better PL than the table. -/
theorem kernel_PL_conservative (c : Category) (m : Rat) (dc : DCBand) (ref : Rat) (dev : Nat)
    (h : Matches c m dc ref dev) (q : PL) (hq : plOfPFH (kernelPFH c m dc) = some q) :
    ∃ p, plOfPFH ref = some p ∧ p.atLeast q = true :=
  Spec.plOfPFH_antitone ref _ h.1 q hq

theorem anchor_B_3 : Matches .B 3 .none (380 / 10000000 : Rat) 1 := by decide +kernel
theorem anchor_B_10 : Matches .B 10 .none (114 / 10000000 : Rat) 1 := by decide +kernel
theorem anchor_1_30 : Matches .one 30 .none (380 / 100000000 : Rat) 1 := by decide +kernel
theorem anchor_1_100 : Matches .one 100 .none (114 / 100000000 : Rat) 1 := by decide +kernel
theorem anchor_2L_3 : Matches .two 3 .low (258 / 10000000 : Rat) 6 := by decide +kernel
theorem anchor_2L_10 : Matches .two 10 .low (718 / 100000000 : Rat) 6 := by decide +kernel
theorem anchor_2L_30 : Matches .two 30 .low (206 / 100000000 : Rat) 6 := by decide +kernel
theorem anchor_2L_100 : Matches .two 100 .low (528 / 1000000000 : Rat) 6 := by decide +kernel
theorem anchor_2M_3 : Matches .two 3 .medium (199 / 10000000 : Rat) 6 := by decide +kernel
theorem anchor_2M_10 : Matches .two 10 .medium (514 / 100000000 : Rat) 6 := by decide +kernel
theorem anchor_2M_30 : Matches .two 30 .medium (121 / 100000000 : Rat) 6 := by decide +kernel
theorem anchor_2M_100 : Matches .two 100 .medium (229 / 1000000000 : Rat) 6 := by decide +kernel
theorem anchor_3L_3 : Matches .three 3 .low (126 / 10000000 : Rat) 30 := by decide +kernel
theorem anchor_3L_10 : Matches .three 10 .low (321 / 100000000 : Rat) 30 := by decide +kernel
theorem anchor_3L_30 : Matches .three 30 .low (694 / 1000000000 : Rat) 30 := by decide +kernel
theorem anchor_3L_100 : Matches .three 100 .low (101 / 1000000000 : Rat) 30 := by decide +kernel
theorem anchor_3M_3 : Matches .three 3 .medium (609 / 100000000 : Rat) 7 := by decide +kernel
theorem anchor_3M_10 : Matches .three 10 .medium (136 / 100000000 : Rat) 7 := by decide +kernel
theorem anchor_3M_30 : Matches .three 30 .medium (265 / 1000000000 : Rat) 7 := by decide +kernel
theorem anchor_3M_100 : Matches .three 100 .medium (429 / 10000000000 : Rat) 7 := by decide +kernel
theorem anchor_4H_30 : Matches .four 30 .high (954 / 10000000000 : Rat) 4 := by decide +kernel
theorem anchor_4H_100 : Matches .four 100 .high (247 / 10000000000 : Rat) 4 := by decide +kernel
theorem anchor_4H_200 : Matches .four 200 .high (119 / 10000000000 : Rat) 4 := by decide +kernel
theorem anchor_4H_2500 : Matches .four 2500 .high (906 / 1000000000000 : Rat) 4 := by decide +kernel

end OpenSafetyTests.AnnexK

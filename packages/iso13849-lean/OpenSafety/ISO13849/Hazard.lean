/-
  open-safety · ISO 13849-1 kernel · hazard → required Performance Level

  The bridge from the ISO 12100 risk estimation of a hazard to the ISO 13849-1
  risk graph. Before this module the mapping lived in a Clingo rule and was
  only *checked*; now every hazard's PLr is a definition of the kernel and the
  generated machine file states one theorem per hazard
  (`hz_N_PLr : hazardParams hz_N = ⟨…⟩ ∧ hazardPLr hz_N = .x`), proved by the
  Lean kernel.

  Sources of the logic:
  * ISO 12100:2010, 5.5.2 — elements of risk (severity of harm; probability of
    occurrence of harm, from exposure, occurrence of the hazardous event and
    possibility of avoiding or limiting harm).
  * ISO 13849-1:2015, 4.3 and Annex A.2 / ISO 13849-1:2023, 5.3 and Annex A —
    risk graph parameters S, F, P (and, 2023, the probability of occurrence).

  INTERPRETATION (open-safety convention, flagged for expert review). The two
  standards use different scales; the map below is the conservative reading:
  * severity   slight → S1; serious, fatal → S2
    (Annex A: S1 = normally reversible injury, S2 = normally irreversible
    injury or death; "serious" in the open-safety vocabulary is defined as
    irreversible, see docs and schema)
  * exposure   rare → F1; frequent → F2
  * avoidance  possible → P1; impossible → P2
  * occurrence is NOT used to lower PLr automatically. The 2023 reduction by
    one level needs a documented justification on the safety function
    (`occurrence_low`); the kernel only checks that every addressed hazard was
    estimated with occurrence `low` (see `occurrenceConsistent`).
  The estimate used is the *initial* one (without the safety function), since
  the safety function is the risk reduction whose required PL is derived.
-/
import OpenSafety.ISO13849.PLr

namespace OpenSafety.ISO13849

/-- ISO 12100:2010, 5.5.2.2: severity of harm. -/
inductive Harm where | slight | serious | fatal deriving DecidableEq, Repr
/-- ISO 12100:2010, 5.5.2.3.1: exposure of persons to the hazard. -/
inductive Exposure where | rare | frequent deriving DecidableEq, Repr
/-- ISO 12100:2010, 5.5.2.3.2: occurrence of the hazardous event. -/
inductive Occurrence where | low | medium | high deriving DecidableEq, Repr
/-- ISO 12100:2010, 5.5.2.3.3: possibility to avoid or limit the harm. -/
inductive Avoid where | possible | impossible deriving DecidableEq, Repr

/-- The elements of risk of one hazard (ISO 12100:2010, 5.5.2). -/
structure RiskElements where
  severity : Harm
  exposure : Exposure
  occurrence : Occurrence
  avoidance : Avoid
  deriving DecidableEq, Repr

/-- A hazard as seen by the kernel: id and initial risk estimate. -/
structure Hazard where
  id : String
  initial : RiskElements
  deriving Repr

/-- ISO 12100 elements of risk → ISO 13849-1 risk graph parameters (see header). -/
def RiskElements.toParams (e : RiskElements) : RiskParams :=
  { s := match e.severity with | .slight => .S1 | .serious => .S2 | .fatal => .S2
    f := match e.exposure with | .rare => .F1 | .frequent => .F2
    p := match e.avoidance with | .possible => .P1 | .impossible => .P2 }

def hazardParams (h : Hazard) : RiskParams := h.initial.toParams

/-- PLr of a hazard: the risk graph applied to the derived parameters. -/
def hazardPLr (h : Hazard) : PL := requiredPL (hazardParams h)

/-! ### Parameter order: "at least as severe" -/

def Severity.atLeast : Severity → Severity → Bool | .S2, _ => true | .S1, .S1 => true | .S1, .S2 => false
def Frequency.atLeast : Frequency → Frequency → Bool | .F2, _ => true | .F1, .F1 => true | .F1, .F2 => false
def Avoidance.atLeast : Avoidance → Avoidance → Bool | .P2, _ => true | .P1, .P1 => true | .P1, .P2 => false

/-- `r.dominates q`: every parameter of `r` is at least as severe as in `q`. -/
def RiskParams.dominates (r q : RiskParams) : Bool :=
  r.s.atLeast q.s && r.f.atLeast q.f && r.p.atLeast q.p

/-- Least upper bound of two parameter sets (parameter-wise worst case). -/
def RiskParams.join (r q : RiskParams) : RiskParams :=
  { s := if r.s.atLeast q.s then r.s else q.s
    f := if r.f.atLeast q.f then r.f else q.f
    p := if r.p.atLeast q.p then r.p else q.p }

/-- The mildest parameters (S1 F1 P1); every parameter set dominates it. -/
def RiskParams.bottom : RiskParams := ⟨.S1, .F1, .P1⟩

/-- Parameters derived from a list of hazards (parameter-wise worst case). -/
def joinAll (hs : List Hazard) : RiskParams :=
  hs.foldr (fun h acc => (hazardParams h).join acc) RiskParams.bottom

/-! ### Properties proved for all inputs -/

theorem Severity.atLeast_trans (a b c : Severity) (h1 : a.atLeast b = true) (h2 : b.atLeast c = true) :
    a.atLeast c = true := by cases a <;> cases b <;> cases c <;> revert h1 h2 <;> decide
theorem Frequency.atLeast_trans (a b c : Frequency) (h1 : a.atLeast b = true) (h2 : b.atLeast c = true) :
    a.atLeast c = true := by cases a <;> cases b <;> cases c <;> revert h1 h2 <;> decide
theorem Avoidance.atLeast_trans (a b c : Avoidance) (h1 : a.atLeast b = true) (h2 : b.atLeast c = true) :
    a.atLeast c = true := by cases a <;> cases b <;> cases c <;> revert h1 h2 <;> decide

/-- Dominating parameters never require a lower PL: the risk graph is monotone. -/
theorem requiredPL_mono (r q : RiskParams) (h : r.dominates q = true) :
    (requiredPL r).atLeast (requiredPL q) = true := by
  obtain ⟨rs, rf, rp⟩ := r
  obtain ⟨qs, qf, qp⟩ := q
  cases rs <;> cases rf <;> cases rp <;> cases qs <;> cases qf <;> cases qp <;> revert h <;> decide

/-- The join dominates both arguments. -/
theorem join_dominates (r q : RiskParams) :
    (r.join q).dominates r = true ∧ (r.join q).dominates q = true := by
  obtain ⟨rs, rf, rp⟩ := r
  obtain ⟨qs, qf, qp⟩ := q
  cases rs <;> cases rf <;> cases rp <;> cases qs <;> cases qf <;> cases qp <;> decide

/-- Dominance is transitive. -/
theorem dominates_trans (a b c : RiskParams) (h1 : a.dominates b = true) (h2 : b.dominates c = true) :
    a.dominates c = true := by
  simp only [RiskParams.dominates, Bool.and_eq_true] at *
  exact ⟨⟨Severity.atLeast_trans _ _ _ h1.1.1 h2.1.1, Frequency.atLeast_trans _ _ _ h1.1.2 h2.1.2⟩,
    Avoidance.atLeast_trans _ _ _ h1.2 h2.2⟩

/-- The derived parameters of a list of hazards dominate each hazard's parameters,
    so the derived PLr is at least the PLr of every hazard (with `requiredPL_mono`). -/
theorem joinAll_covers (hs : List Hazard) : ∀ h ∈ hs, (joinAll hs).dominates (hazardParams h) = true := by
  induction hs with
  | nil => simp
  | cons h t ih =>
    intro x hx
    simp only [joinAll, List.foldr_cons] at *
    rcases List.mem_cons.mp hx with rfl | hmem
    · exact (join_dominates _ _).1
    · exact dominates_trans _ _ _ (join_dominates _ _).2 (ih x hmem)

/-- Corollary: the PLr from the derived parameters covers every hazard's PLr. -/
theorem joinAll_PLr_covers (hs : List Hazard) : ∀ h ∈ hs, (requiredPL (joinAll hs)).atLeast (hazardPLr h) = true :=
  fun h hm => requiredPL_mono _ _ (joinAll_covers hs h hm)

/-- Severity of harm `slight` is the only way into the S1 half of the graph. -/
theorem S1_iff_slight (e : RiskElements) : (e.toParams.s = .S1) ↔ e.severity = .slight := by
  obtain ⟨s, _, _, _⟩ := e
  cases s <;> simp [RiskElements.toParams]

/-- Any hazard that can cause irreversible injury or death requires at least PL c. -/
theorem hazardPLr_serious_atLeast_c (h : Hazard) (hs : h.initial.severity ≠ .slight) :
    (hazardPLr h).atLeast .c = true := by
  obtain ⟨id, ⟨s, x, o, a⟩⟩ := h
  cases s <;> cases x <;> cases a <;> simp_all [hazardPLr, hazardParams, RiskElements.toParams] <;> decide

/-! ### Data checks -/

example : hazardPLr ⟨"x", ⟨.serious, .frequent, .medium, .possible⟩⟩ = .d := by decide
example : hazardPLr ⟨"x", ⟨.slight, .rare, .high, .possible⟩⟩ = .a := by decide
example : hazardPLr ⟨"x", ⟨.fatal, .frequent, .low, .impossible⟩⟩ = .e := by decide

end OpenSafety.ISO13849

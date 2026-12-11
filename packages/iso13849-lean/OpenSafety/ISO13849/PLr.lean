/-
  open-safety · ISO 13849-1 kernel · required Performance Level (PLr)

  Source of the logic: ISO 13849-1:2015, 4.3 and informative Annex A
  (risk graph, A.2). The graph is encoded as its *rule*, not as a copy of
  the figure: starting from the lowest PL, every "worse" branch — severe
  injury (S2), frequent/long exposure (F2), scarcely possible avoidance (P2) —
  moves the requirement up the scale. Severity counts twice because the graph
  places it at the root and separates the S1/S2 halves by two levels.

  NOT encoded (open items): the 2023 edition's optional consideration of the
  probability of occurrence of the hazardous event; risk-graph alternatives
  from Type-C standards (those belong in sector packs).
-/
import OpenSafety.ISO13849.Basic

namespace OpenSafety.ISO13849

/-- S: severity of injury (Annex A.2.1). S1 slight (normally reversible), S2 serious (normally irreversible or death). -/
inductive Severity where | S1 | S2 deriving DecidableEq, Repr
/-- F: frequency and/or exposure time to hazard (Annex A.2.2). -/
inductive Frequency where | F1 | F2 deriving DecidableEq, Repr
/-- P: possibility of avoiding the hazard or limiting the harm (Annex A.2.3). -/
inductive Avoidance where | P1 | P2 deriving DecidableEq, Repr

structure RiskParams where
  s : Severity
  f : Frequency
  p : Avoidance
  deriving DecidableEq, Repr

def Severity.weight : Severity → Nat | .S1 => 0 | .S2 => 2
def Frequency.weight : Frequency → Nat | .F1 => 0 | .F2 => 1
def Avoidance.weight : Avoidance → Nat | .P1 => 0 | .P2 => 1

/-- PLr from the risk graph (ISO 13849-1:2015, Annex A). -/
def requiredPL (r : RiskParams) : PL :=
  PL.ofRank (r.s.weight + r.f.weight + r.p.weight)

def RiskParams.toString (r : RiskParams) : String :=
  (match r.s with | .S1 => "S1" | .S2 => "S2") ++ " " ++
  (match r.f with | .F1 => "F1" | .F2 => "F2") ++ " " ++
  (match r.p with | .P1 => "P1" | .P2 => "P2")

/-! ### Data checks: anchor points of the risk graph (verify against your copy of Annex A) -/

example : requiredPL ⟨.S1, .F1, .P1⟩ = .a := rfl
example : requiredPL ⟨.S1, .F2, .P2⟩ = .c := rfl
example : requiredPL ⟨.S2, .F1, .P1⟩ = .c := rfl
example : requiredPL ⟨.S2, .F2, .P2⟩ = .e := rfl

/-! ### Properties proved for *all* inputs -/

/-- Worsening severity never lowers PLr. -/
theorem requiredPL_mono_S (f : Frequency) (p : Avoidance) :
    (requiredPL ⟨.S2, f, p⟩).atLeast (requiredPL ⟨.S1, f, p⟩) = true := by
  cases f <;> cases p <;> rfl

/-- Worsening exposure never lowers PLr. -/
theorem requiredPL_mono_F (s : Severity) (p : Avoidance) :
    (requiredPL ⟨s, .F2, p⟩).atLeast (requiredPL ⟨s, .F1, p⟩) = true := by
  cases s <;> cases p <;> rfl

/-- Worsening avoidance never lowers PLr. -/
theorem requiredPL_mono_P (s : Severity) (f : Frequency) :
    (requiredPL ⟨s, f, .P2⟩).atLeast (requiredPL ⟨s, f, .P1⟩) = true := by
  cases s <;> cases f <;> rfl

/-- Any serious-injury (S2) hazard requires at least PL c. -/
theorem requiredPL_S2_atLeast_c (f : Frequency) (p : Avoidance) :
    (requiredPL ⟨.S2, f, p⟩).atLeast .c = true := by
  cases f <;> cases p <;> rfl

/-- The S1 half of the graph never requires more than PL c. -/
theorem requiredPL_S1_atMost_c (f : Frequency) (p : Avoidance) :
    PL.c.atLeast (requiredPL ⟨.S1, f, p⟩) = true := by
  cases f <;> cases p <;> rfl

end OpenSafety.ISO13849

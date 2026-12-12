/-
  open-safety · ISO 13849-1 kernel · basic vocabulary

  LEGAL NOTE: ISO 13849-1 is copyrighted. This file encodes the *logic* of the
  standard with clause references so that a reader holding a licensed copy can
  check every definition. It does not reproduce the standard's text, tables or
  figures. Clause numbers refer to ISO 13849-1:2015 unless stated otherwise;
  the mapping to ISO 13849-1:2023 is an open item (see README).
-/

namespace OpenSafety.ISO13849

/-- Performance Level (ISO 13849-1:2015, 3.1.23 and 4.5.1), ordered a < b < c < d < e. -/
inductive PL where
  | a | b | c | d | e
  deriving DecidableEq, Repr, Inhabited

namespace PL

def rank : PL → Nat
  | a => 0 | b => 1 | c => 2 | d => 3 | e => 4

/-- Inverse of `rank`, saturating at `e`. -/
def ofRank : Nat → PL
  | 0 => a | 1 => b | 2 => c | 3 => d | _ => e

/-- `x.atLeast y` : x is at least as good as y. -/
def atLeast (x y : PL) : Bool := Nat.ble y.rank x.rank

def toString : PL → String
  | a => "a" | b => "b" | c => "c" | d => "d" | e => "e"

instance : ToString PL := ⟨PL.toString⟩

def all : List PL := [a, b, c, d, e]

theorem ofRank_rank (p : PL) : ofRank p.rank = p := by cases p <;> rfl

end PL

/-- Designated architectures (ISO 13849-1:2015, 6.2). -/
inductive Category where
  | B | one | two | three | four
  deriving DecidableEq, Repr, Inhabited

def Category.toString : Category → String
  | .B => "B" | .one => "1" | .two => "2" | .three => "3" | .four => "4"

instance : ToString Category := ⟨Category.toString⟩

/-- Edition of ISO 13849-1 a machine project is assessed against (selected in machine.yaml). -/
inductive Edition where
  | e2015 | e2023
  deriving DecidableEq, Repr, Inhabited

/-- Clauses the kernel cites. Numbering differs between editions; see `Clause.ref`. -/
inductive Clause where
  | plr | general | mttfd | dc | ccfReq | simplified | catB | cat1 | cat2 | cat3 | cat4
  | combination | annexA | annexC | annexD | annexE | annexF | annexK | verification
  deriving DecidableEq, Repr

/-- Clause reference string per edition. The 2015 → 2023 map follows the IFA's
    summary of the fourth edition; TODO(verify) Cat B and Cat 3 numbers in 2023. -/
def Clause.ref : Edition → Clause → String
  | .e2015, c => "ISO 13849-1:2015, " ++ match c with
    | .plr => "4.3" | .general => "4.5.1" | .mttfd => "4.5.2" | .dc => "4.5.3" | .ccfReq => "4.5.4 / Annex F"
    | .simplified => "4.5.4" | .catB => "6.2.3" | .cat1 => "6.2.4" | .cat2 => "6.2.5" | .cat3 => "6.2.6"
    | .cat4 => "6.2.7" | .combination => "6.3" | .annexA => "Annex A" | .annexC => "Annex C"
    | .annexD => "Annex D" | .annexE => "Annex E" | .annexF => "Annex F" | .annexK => "Annex K"
    | .verification => "4.5.1 / 4.7"
  | .e2023, c => "ISO 13849-1:2023, " ++ match c with
    | .plr => "5.3" | .general => "6.1.1" | .mttfd => "6.1.4" | .dc => "6.1.5" | .ccfReq => "6.1.6 / Annex F"
    | .simplified => "6.1.8" | .catB => "6.1.3.2.2" | .cat1 => "6.1.3.2.3" | .cat2 => "6.1.3.2.4"
    | .cat3 => "6.1.3.2.5" | .cat4 => "6.1.3.2.6" | .combination => "6.2" | .annexA => "Annex A"
    | .annexC => "Annex C" | .annexD => "Annex D" | .annexE => "Annex E" | .annexF => "Annex F"
    | .annexK => "Annex K" | .verification => "6.1.1 / 10"

/-- A diagnostic produced by the kernel. Every finding names the clause it comes from. -/
structure Finding where
  severity : String := "error"
  code : String
  clause : String
  subject : String
  /-- second model id the finding refers to (e.g. the hazard behind a parameter finding) -/
  related : String := ""
  message : String
  deriving Repr

def Finding.isError (f : Finding) : Bool := f.severity == "error"

end OpenSafety.ISO13849

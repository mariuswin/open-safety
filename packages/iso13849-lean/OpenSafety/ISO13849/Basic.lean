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

/-- A diagnostic produced by the kernel. Every finding names the clause it comes from. -/
structure Finding where
  code : String
  clause : String
  subject : String
  message : String
  deriving Repr

end OpenSafety.ISO13849

/-
  open-safety · ISO 13849-1 kernel · rigorous Markov evaluation

  Expected number of hazardous events of a continuous-time Markov chain (CTMC)
  over the mission time, as GUARANTEED LOWER AND UPPER BOUNDS, computed with
  exact rationals and outward-rounded fixed-point numbers only. Everything
  here is executable by the Lean kernel (`decide +kernel`), so a verdict built
  on these bounds is checked by the kernel itself. No floats are involved.

  Method (standard, see e.g. Moler & Van Loan, "Nineteen dubious ways to
  compute the exponential of a matrix", scaling and squaring):
  * The reward "hazards so far" is appended to the generator as an extra
    accumulator row: x' = M x with M = [[Qᵀ, 0], [h, 0]], where h_i is the
    hazard rate out of state i. M is Metzler (off-diagonal entries ≥ 0).
  * Write h·M = B − c·I with B ≥ 0 entrywise. Then exp(hM) = e^{−c}·exp(B).
    exp(B) is bounded from below by its Taylor polynomial (all terms ≥ 0) and
    from above by the polynomial plus the Lagrange-type tail bound
    ‖B‖^{N+1}/(N+1)! · (N+2)/(N+2−‖B‖) on every entry. e^{−c} is bounded by
    the alternating Taylor series (c ≤ 1/2).
  * exp(T·M) = exp(hM)^(2^k) with h = T / 2^k. Because all matrices are
    entrywise non-negative, L ≤ E ≤ U implies L² ≤ E² ≤ U², so squaring the
    lower and upper bounds (rounding down / up) keeps them bounds.

  What is proved vs. argued: the kernel proves the *computation* (each
  verdict). That the algorithm above yields true bounds of the exact CTMC
  solution is the standard argument written above; a machine-checked proof of
  it needs real analysis (Mathlib) and is an open item.
-/

namespace OpenSafety.ISO13849.Markov

abbrev RMat := List (List Rat)
abbrev NMat := List (List Nat)

def size (m : List (List α)) : Nat := m.length

def get (m : List (List α)) [Inhabited α] (i j : Nat) : α := (m.getD i []).getD j default

def zeros (n : Nat) : RMat := List.replicate n (List.replicate n 0)

def identity (n : Nat) : RMat :=
  (List.range n).map fun i => (List.range n).map fun j => if i = j then 1 else 0

def update (m : RMat) (i j : Nat) (f : Rat → Rat) : RMat :=
  m.mapIdx fun r row => if r = i then row.mapIdx fun c x => if c = j then f x else x else row

def col (m : List (List α)) [Inhabited α] (j : Nat) : List α := m.map fun row => row.getD j default

def dotR (a b : List Rat) : Rat := (List.zipWith (· * ·) a b).foldl (· + ·) 0
def dotN (a b : List Nat) : Nat := (List.zipWith (· * ·) a b).foldl (· + ·) 0

def mulR (a b : RMat) : RMat :=
  let cols := (List.range (size b)).map (col b)
  a.map fun row => cols.map (dotR row)

def addR (a b : RMat) : RMat := List.zipWith (List.zipWith (· + ·)) a b
def scaleR (s : Rat) (a : RMat) : RMat := a.map (·.map (s * ·))

/-- max row sum (∞-norm) of a non-negative matrix -/
def normR (a : RMat) : Rat := a.foldl (fun m row => max m (row.foldl (· + ·) 0)) 0

/-- Fixed-point scale 2^96. -/
def P : Nat := 96
def S : Nat := 2 ^ P

def floorN (q : Rat) : Nat := (q * (S : Rat)).floor.toNat
def ceilN (q : Rat) : Nat := (q * (S : Rat)).ceil.toNat

def ceilDiv (a b : Nat) : Nat := (a + b - 1) / b

def mulDown (a b : NMat) : NMat :=
  let cols := (List.range (size b)).map (col b)
  a.map fun row => cols.map fun c => dotN row c / S

def mulUp (a b : NMat) : NMat :=
  let cols := (List.range (size b)).map (col b)
  a.map fun row => cols.map fun c => ceilDiv (dotN row c) S

def squareN : Nat → (NMat → NMat → NMat) → NMat → NMat
  | 0, _, m => m
  | k+1, mul, m => squareN k mul (mul m m)

/-- Σ_{j=0}^{N} B^j / j! (exact) -/
def taylor (b : RMat) (N : Nat) : RMat :=
  let n := size b
  let rec go : Nat → Nat → RMat → RMat → RMat
    | 0, _, _, acc => acc
    | fuel+1, j, term, acc =>
      let term' := scaleR (1 / ((j + 1 : Nat) : Rat)) (mulR term b)
      go fuel (j + 1) term' (addR acc term')
  go N 0 (identity n) (identity n)

def factorial : Nat → Nat | 0 => 1 | n+1 => (n+1) * factorial n

/-- Taylor tail bound for one entry of exp(B), B ≥ 0, ‖B‖ = nb < N+2. -/
def tail (nb : Rat) (N : Nat) : Rat :=
  nb ^ (N + 1) / (factorial (N + 1) : Rat) * ((N + 2 : Nat) : Rat) / (((N + 2 : Nat) : Rat) - nb)

/-- Bounds of e^{-y} for 0 ≤ y ≤ 1/2 by the alternating Taylor series (2m+2 terms). -/
def expNegBounds (y : Rat) (m : Nat) : Rat × Rat :=
  let rec go : Nat → Nat → Rat → Rat → Rat × Rat
    | 0, _, _, s => (s, s)
    | fuel+1, j, term, s =>
      let t' := term * (-y) / ((j + 1 : Nat) : Rat)
      if fuel = 0 then (min s (s + t'), max s (s + t')) else go fuel (j + 1) t' (s + t')
  go (2 * m + 1) 0 1 1

/-- Number of halvings k so that (T / 2^k)·w ≤ 1/2. -/
def halvings (T w : Rat) : Nat :=
  let rec go : Nat → Nat → Nat
    | 0, k => k
    | fuel+1, k => if T * w / ((2 ^ k : Nat) : Rat) ≤ 1/2 then k else go fuel (k + 1)
  go 200 0

def taylorTerms : Nat := 24

/-- Lower and upper fixed-point bounds (scale S) of exp(T·M) for a Metzler matrix M. -/
def expBounds (M : RMat) (T : Rat) : NMat × NMat :=
  let n := size M
  let c0 := (List.range n).foldl (fun m i => max m (-(get M i i))) 0
  let shifted := addR M (scaleR c0 (identity n))      -- ≥ 0 entrywise
  let w := c0 + normR shifted
  let k := halvings T w
  let h := T / ((2 ^ k : Nat) : Rat)
  let B := scaleR h shifted
  let E := taylor B taylorTerms
  let r := tail (normR B) taylorTerms
  let (sLo, sHi) := expNegBounds (h * c0) 12
  let lo := E.map (·.map fun x => floorN (sLo * x))
  let hi := E.map (·.map fun x => ceilN (sHi * (x + r)))
  (squareN k mulDown lo, squareN k mulUp hi)

/-- A transition of a CTMC: from state `src` to `dst` at `rate` (per hour);
    `hazard` marks transitions that are hazardous events (counted). -/
structure Trans where
  src : Nat
  dst : Nat
  rate : Rat
  hazard : Bool

/-- Generator with accumulator, column-vector convention (x' = M x). -/
def generator (n : Nat) (ts : List Trans) : RMat :=
  ts.foldl (fun m t =>
    let m := update m t.dst t.src (· + t.rate)
    let m := update m t.src t.src (· - t.rate)
    if t.hazard then update m n t.src (· + t.rate) else m) (zeros (n + 1))

/-- Guaranteed bounds (as rationals) of the expected number of hazardous events
    in [0, T] when starting in state 0. -/
def expectedHazards (n : Nat) (ts : List Trans) (T : Rat) : Rat × Rat :=
  let (lo, hi) := expBounds (generator n ts) T
  (((get lo n 0 : Nat) : Rat) / (S : Rat), ((get hi n 0 : Nat) : Rat) / (S : Rat))

end OpenSafety.ISO13849.Markov

/-
  open-safety · ISO 13849-1 kernel · PL achieved by an SRP/CS

  Encoded logic (clause references to ISO 13849-1:2015):
  * Annex C.4   B10d → MTTFd of a pneumatic/electromechanical component from the
                operating profile (n_op from days/year, hours/day, cycle time).
  * Annex D.1   MTTFd of a channel by the parts-count method (failure rates add).
  * 4.5.2       MTTFd bands per channel and the per-category caps.
  * 4.5.3       DCavg bands.
  * 4.5.4       Simplified procedure (relation of category, DCavg, MTTFd → PL),
                expressed as a rule (column base + one step per MTTFd band).
  * 6.2.3–6.2.7 Architectural requirements per category that the kernel can see
                in the model (channels, test equipment, well-tried components).
  * Annex F     CCF score threshold for categories 2, 3 and 4.
  * 6.3         Series combination of subsystems (simplified PL_low / N_low rule).

  Arithmetic is on natural numbers with conservative rounding: whenever a
  division is needed, the direction that makes the result *worse* for the
  machine (lower MTTFd) is chosen. This keeps everything decidable and lets
  the Lean kernel itself evaluate the verdict (`decide`), with no floats.

  NOT encoded (open items): PFH_D calculation and the Annex K numeric table,
  MTTFd symmetrisation of unequal channels (Annex D.2 — v0 assumes identical
  channels), DCavg averaging over components (Annex E — v0 takes a declared
  DCavg), T10d replacement intervals, systematic-failure measures (Annex G),
  software requirements (4.6), and the CCF checklist content (Annex F; v0
  takes a declared score).
-/
import OpenSafety.ISO13849.Basic
import OpenSafety.ISO13849.PLr

namespace OpenSafety.ISO13849

/-! ## Reliability data -/

structure Usage where
  daysPerYear : Nat
  hoursPerDay : Nat
  cycleSeconds : Nat
  deriving Repr

inductive Reliability where
  /-- MTTFd in years, e.g. from a data sheet. -/
  | mttfd (years : Nat)
  /-- B10d in cycles plus the operating profile (Annex C.4). -/
  | b10d (cycles : Nat) (usage : Usage)
  deriving Repr

structure Component where
  id : String
  reliability : Reliability
  deriving Repr

def ceilDiv (a b : Nat) : Nat := (a + b - 1) / b

/-- Mean number of operations per year, n_op (Annex C.4). Rounded up (conservative). -/
def Usage.nopPerYear (u : Usage) : Nat :=
  ceilDiv (u.daysPerYear * u.hoursPerDay * 3600) u.cycleSeconds

/-- Upper bound used when a component is never actuated. -/
def mttfdCeiling : Nat := 2500

/-- MTTFd of one component in years. For B10d: MTTFd = B10d / (0.1 · n_op) (Annex C.4),
    rounded down (conservative). A zero cycle time is treated as worst case (0 years). -/
def Reliability.years : Reliability → Nat
  | .mttfd y => y
  | .b10d cycles u =>
    if u.cycleSeconds = 0 then 0
    else
      let n := u.nopPerYear
      if n = 0 then mttfdCeiling else (10 * cycles) / n

/-- Fixed-point scale for failure rates (rate unit: failures per 10^6 years). -/
def rateScale : Nat := 1000000

/-- MTTFd of one channel by the parts-count method (Annex D.1): the dangerous failure
    rates of the components add up. Rates are rounded up, the result is rounded down. -/
def channelMttfd (cs : List Component) : Nat :=
  let rates := cs.map fun c =>
    let y := c.reliability.years
    if y = 0 then rateScale else ceilDiv rateScale y
  let total := rates.foldl (· + ·) 0
  if total = 0 then 0 else rateScale / total

/-! ## Bands (4.5.2, 4.5.3) -/

inductive MttfdBand where | low | medium | high deriving DecidableEq, Repr
inductive DCBand where | none | low | medium | high deriving DecidableEq, Repr

def MttfdBand.toString : MttfdBand → String | .low => "low" | .medium => "medium" | .high => "high"
def DCBand.toString : DCBand → String | .none => "none" | .low => "low" | .medium => "medium" | .high => "high"

/-- Per-channel MTTFd cap (4.5.2): 100 years for categories B, 1, 2, 3; 2500 years for category 4. -/
def mttfdCap : Category → Nat
  | .four => 2500
  | _ => 100

/-- MTTFd band of a channel (4.5.2). Below 3 years the value is not acceptable (`none`). -/
def mttfdBand? (years : Nat) : Option MttfdBand :=
  if years < 3 then none
  else if years < 10 then some .low
  else if years < 30 then some .medium
  else some .high

/-- DCavg band (4.5.3), DC given in per mille (0‥1000). -/
def dcBand (permille : Nat) : DCBand :=
  if permille < 600 then .none
  else if permille < 900 then .low
  else if permille < 990 then .medium
  else .high

def MttfdBand.step : MttfdBand → Nat | .low => 0 | .medium => 1 | .high => 2

/-! ## Simplified procedure (4.5.4) -/

/-- Result of the simplified procedure: a PL, or a reason the combination is not covered. -/
inductive Simplified where
  | ok (pl : PL)
  | notCovered (why : String)
  deriving Repr

/-- PL from category, DCavg band and MTTFd band (ISO 13849-1:2015, 4.5.4).

    Rule form of the relation:
    * Category B: a for low MTTFd, b otherwise (category B never exceeds PL b; 6.2.3).
    * Category 1: only with high MTTFd, giving c (6.2.4).
    * Categories 2 and 3 need DCavg ≥ low. Each (category, DC) column has a base
      — (2, low) → a, (2, medium) and (3, low) → b, (3, medium) → c — and every
      better MTTFd band adds one PL step. A DCavg better than the column (high) is
      credited only as the column value (conservative).
    * Category 4: only with high MTTFd and high DCavg, giving e (6.2.7). -/
def simplifiedPL : Category → DCBand → MttfdBand → Simplified
  | .B, _, m => .ok (if m = .low then .a else .b)
  | .one, _, .high => .ok .c
  | .one, _, _ => .notCovered "category 1 requires MTTFd high (6.2.4)"
  | .two, .none, _ => .notCovered "category 2 requires DCavg at least low (6.2.5)"
  | .two, .low, m => .ok (PL.ofRank (0 + m.step))
  | .two, _, m => .ok (PL.ofRank (1 + m.step))
  | .three, .none, _ => .notCovered "category 3 requires DCavg at least low (6.2.6)"
  | .three, .low, m => .ok (PL.ofRank (1 + m.step))
  | .three, _, m => .ok (PL.ofRank (2 + m.step))
  | .four, .high, .high => .ok .e
  | .four, _, _ => .notCovered "category 4 requires MTTFd high and DCavg high (6.2.7)"

/-! Data checks: anchor points of the relation (verify against your copy of 4.5.4). -/
example : simplifiedPL .B .none .low = .ok .a := rfl
example : simplifiedPL .two .low .high = .ok .c := rfl
example : simplifiedPL .two .medium .high = .ok .d := rfl
example : simplifiedPL .three .low .low = .ok .b := rfl
example : simplifiedPL .three .medium .high = .ok .e := rfl
example : simplifiedPL .four .high .high = .ok .e := rfl

def Simplified.pl? : Simplified → Option PL
  | .ok p => some p
  | .notCovered _ => none

def allCats : List Category := [.B, .one, .two, .three, .four]
def allDC : List DCBand := [.none, .low, .medium, .high]
def allMttfd : List MttfdBand := [.low, .medium, .high]

/-- Category 2 never reaches PL e (6.2.5); checked exhaustively. -/
theorem cat2_atMost_d :
    (allDC.all fun dc => allMttfd.all fun m =>
      match (simplifiedPL .two dc m).pl? with
      | some p => PL.d.atLeast p
      | none => true) = true := by decide

/-- A better MTTFd band never lowers the PL, for every category and DC band; checked exhaustively. -/
theorem simplified_mono_mttfd :
    (allCats.all fun c => allDC.all fun dc =>
      match (simplifiedPL c dc .low).pl?, (simplifiedPL c dc .medium).pl?, (simplifiedPL c dc .high).pl? with
      | some l, some m, some h => m.atLeast l && h.atLeast m
      | _, some m, some h => h.atLeast m
      | _, _, _ => true) = true := by decide

/-! ## Subsystems -/

structure Designed where
  category : Category
  channels : Nat
  /-- components of one channel (channels assumed identical in schema v0) -/
  components : List Component
  dcPermille : Nat
  ccfScore : Nat
  wellTried : Bool
  testEquipment : Bool
  deriving Repr

inductive Realisation where
  /-- PL stated by the supplier of a certified subsystem (e.g. a safety relay). -/
  | declared (pl : PL) (reference : String)
  | designed (d : Designed)
  deriving Repr

structure Subsystem where
  id : String
  role : String
  realisation : Realisation
  deriving Repr

structure SubsystemResult where
  id : String
  role : String
  category : Option Category
  mttfdYears : Option Nat
  mttfdBand : Option MttfdBand
  dcBand : Option DCBand
  pl : Option PL
  findings : List Finding

def archFindings (id : String) (d : Designed) : List Finding :=
  let f (code clause msg : String) : Finding := { code, clause, subject := id, message := msg }
  (if (d.category = .three || d.category = .four) && d.channels < 2 then
    [f "ISO13849-ARCH-CHANNELS" "ISO 13849-1:2015, 6.2.6 / 6.2.7"
      s!"category {d.category} requires a redundant (two-channel) structure, model has {d.channels} channel(s)"]
   else []) ++
  (if d.category = .two && !d.testEquipment then
    [f "ISO13849-ARCH-TEST" "ISO 13849-1:2015, 6.2.5"
      "category 2 requires test equipment checking the safety function"]
   else []) ++
  (if d.category = .one && !d.wellTried then
    [f "ISO13849-ARCH-WELLTRIED" "ISO 13849-1:2015, 6.2.4"
      "category 1 requires well-tried components and well-tried safety principles"]
   else []) ++
  (if (d.category = .two || d.category = .three || d.category = .four) && d.ccfScore < 65 then
    [f "ISO13849-CCF" "ISO 13849-1:2015, Annex F"
      s!"categories 2, 3 and 4 require a CCF score of at least 65 points, model has {d.ccfScore}"]
   else [])

def evalDesigned (id role : String) (d : Designed) : SubsystemResult :=
  let raw := channelMttfd d.components
  let years := min raw (mttfdCap d.category)
  let band := mttfdBand? years
  let dc := dcBand d.dcPermille
  let arch := archFindings id d
  let (pl, procFindings) : Option PL × List Finding :=
    match band with
    | none => (none, [{ code := "ISO13849-MTTFD-LOW", clause := "ISO 13849-1:2015, 4.5.2", subject := id,
                        message := s!"channel MTTFd {raw} years is below 3 years and not acceptable" }])
    | some b =>
      match simplifiedPL d.category dc b with
      | .ok p => (some p, [])
      | .notCovered why => (none, [{ code := "ISO13849-SIMPLIFIED", clause := "ISO 13849-1:2015, 4.5.4", subject := id,
                                     message := s!"category {d.category}, DCavg {dc.toString}, MTTFd {b.toString}: {why}" }])
  let findings := arch ++ procFindings
  { id, role, category := some d.category, mttfdYears := some years, mttfdBand := band, dcBand := some dc,
    pl := if findings.isEmpty then pl else none, findings }

def evalSubsystem (s : Subsystem) : SubsystemResult :=
  match s.realisation with
  | .declared p _ => { id := s.id, role := s.role, category := none, mttfdYears := none, mttfdBand := none,
                       dcBand := none, pl := some p, findings := [] }
  | .designed d => evalDesigned s.id s.role d

/-! ## Series combination (6.3) -/

/-- Maximum number of subsystems at the lowest PL before the overall PL drops one step
    (ISO 13849-1:2015, 6.3, simplified alternative to summing PFH_D). -/
def nLowLimit : PL → Nat
  | .a => 3 | .b => 2 | .c => 2 | .d => 3 | .e => 3

def lowest (p : PL) (ps : List PL) : PL :=
  ps.foldl (fun m x => if x.rank < m.rank then x else m) p

/-- Overall PL of subsystems in series; `none` if the combination is not permitted. -/
def combineSeries : List PL → Option PL
  | [] => none
  | p :: ps =>
    let low := lowest p ps
    let n := ((p :: ps).filter fun x => x.rank == low.rank).length
    if n > nLowLimit low then
      (if low = .a then none else some (PL.ofRank (low.rank - 1)))
    else some low

/-- The series combination never exceeds its weakest subsystem; checked for all
    chains of up to three subsystems (the input / logic / output pattern). -/
theorem combine_le_weakest_upto3 :
    (PL.all.all fun x => PL.all.all fun y => PL.all.all fun z =>
      [[x], [x, y], [x, y, z]].all fun l =>
        match combineSeries l with
        | some r => l.all fun q => q.atLeast r
        | none => true) = true := by decide

/-! ## Safety function verdict -/

structure SafetyFunction where
  id : String
  name : String
  risk : RiskParams
  subsystems : List Subsystem
  deriving Repr

structure SFResult where
  id : String
  plr : PL
  subsystems : List SubsystemResult
  achieved : Option PL
  findings : List Finding

/-- Pass iff there are no findings and the achieved PL is at least PLr (4.5.1 / 4.7). -/
def SFResult.pass (r : SFResult) : Bool :=
  r.findings.isEmpty &&
    match r.achieved with
    | some pa => pa.atLeast r.plr
    | none => false

def evaluate (sf : SafetyFunction) : SFResult :=
  let plr := requiredPL sf.risk
  let subs := sf.subsystems.map evalSubsystem
  let subFindings := subs.flatMap (·.findings)
  let pls := subs.filterMap (·.pl)
  let achieved := if subs.isEmpty || pls.length != subs.length then none else combineSeries pls
  let emptyF : List Finding := if subs.isEmpty then
      [{ code := "ISO13849-NO-SUBSYSTEM", clause := "ISO 13849-1:2015, 4.5.1", subject := sf.id,
         message := "safety function has no subsystems" }] else []
  let combF : List Finding :=
    if !subs.isEmpty && pls.length == subs.length && achieved.isNone then
      [{ code := "ISO13849-COMBINATION", clause := "ISO 13849-1:2015, 6.3", subject := sf.id,
         message := "series combination of the subsystems is not permitted (too many subsystems at PL a)" }]
    else []
  let verdictF : List Finding :=
    match achieved with
    | some pa => if pa.atLeast plr then [] else
        [{ code := "ISO13849-PL-BELOW-PLR", clause := "ISO 13849-1:2015, 4.5.1 / 4.7", subject := sf.id,
           message := s!"PL achieved {pa} is below PLr {plr} (risk graph {sf.risk.toString})" }]
    | none => []
  { id := sf.id, plr, subsystems := subs, achieved, findings := subFindings ++ emptyF ++ combF ++ verdictF }

/-- Soundness of the verdict: a passing result really carries an achieved PL ≥ PLr
    and no open findings. -/
theorem pass_sound (r : SFResult) (h : r.pass = true) :
    r.findings = [] ∧ ∃ pa, r.achieved = some pa ∧ pa.atLeast r.plr = true := by
  unfold SFResult.pass at h
  cases hf : r.findings with
  | cons x xs => simp [hf] at h
  | nil =>
    refine ⟨rfl, ?_⟩
    cases ha : r.achieved with
    | none => simp [hf, ha] at h
    | some pa => exact ⟨pa, rfl, by simpa [hf, ha] using h⟩

end OpenSafety.ISO13849

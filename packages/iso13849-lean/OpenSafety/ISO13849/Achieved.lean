/-
  open-safety · ISO 13849-1 kernel · PL achieved by an SRP/CS (PFH method)

  The quantitative method SISTEMA implements, computed with exact rationals
  (clause references: 2015 edition / 2023 edition via `Clause.ref`):

  * Annex C    B10d → n_op, MTTFd = B10d / (0.1·n_op), T10d = B10d / n_op.
  * Annex D    channel MTTFd by parts count (failure rates add); unequal
               channels are symmetrised (D.2) after capping each channel.
  * 4.5.2 / 6.1.4  MTTFd caps (100 y; 2500 y for category 4), < 3 y not acceptable.
  * Annex E    DCavg = Σ(DC_i / MTTFd_i) / Σ(1 / MTTFd_i), or a declared DCavg.
  * Annex F    CCF score from the measures applied (or declared), ≥ 65 points
               required for categories 2, 3, 4.
  * Annex K    PFH per subsystem from the Markov models in PFH.lean (proved
               upper bound), category 2 test-rate factor 1.1 for 25× ≤ rate < 100×.
  * 6.2.3–6.2.7 / 6.1.3.2  architectural constraints visible in the model,
               and the maximum PL per category.
  * 6.3 / 6.2  series combination: PFH of the subsystems add up; the safety
               function's PL is the lower of the PL from the total PFH and the
               lowest subsystem PL.

  NOT encoded (open items): mission times other than 20 years (+15 % per
  5 years for categories 2–4), the alternative method without MTTFd
  (2023, 6.1.9), fault exclusions, DC limitation by test rate (2023 Annex E),
  software (clause 7 in 2023), systematic failures, ISO 13849-2 validation.
-/
import OpenSafety.ISO13849.Basic
import OpenSafety.ISO13849.Hazard
import OpenSafety.ISO13849.PFH

namespace OpenSafety.ISO13849

/-! ## Reliability data (Annex C, D, E) -/

structure Usage where
  daysPerYear : Rat
  hoursPerDay : Rat
  cycleSeconds : Rat
  deriving Repr

inductive Reliability where
  | mttfd (years : Rat)
  | b10d (cycles : Rat) (usage : Usage)
  deriving Repr

structure Component where
  id : String
  reliability : Reliability
  /-- diagnostic coverage of this component as a fraction, if given (Annex E) -/
  dc : Option Rat := none
  deriving Repr

/-- n_op: mean number of operations per year (Annex C). -/
def Usage.nopPerYear (u : Usage) : Rat :=
  if u.cycleSeconds ≤ 0 then 0 else u.daysPerYear * u.hoursPerDay * 3600 / u.cycleSeconds

/-- MTTFd in years; 0 means "unusable data". -/
def Reliability.mttfdYears : Reliability → Rat
  | .mttfd y => y
  | .b10d c u => let n := u.nopPerYear; if n ≤ 0 then 0 else c / (n / 10)

/-- T10d in years for wear-dependent components (Annex C). -/
def Reliability.t10dYears : Reliability → Option Rat
  | .mttfd _ => none
  | .b10d c u => let n := u.nopPerYear; if n ≤ 0 then none else some (c / n)

def sumR (xs : List Rat) : Rat := xs.foldl (· + ·) 0

/-- Channel MTTFd by parts count (Annex D.1). 0 if a component has no usable MTTFd. -/
def channelMttfd (cs : List Component) : Rat :=
  let ys := cs.map (·.reliability.mttfdYears)
  if cs.isEmpty || ys.any (· ≤ 0) then 0 else 1 / sumR (ys.map (1 / ·))

/-- Symmetrisation of two unequal channels (Annex D, eq. D.2). -/
def symmetrise (a b : Rat) : Rat :=
  if a ≤ 0 || b ≤ 0 then 0 else 2 / 3 * (a + b - 1 / (1 / a + 1 / b))

example : symmetrise 100 100 = 100 := by decide +kernel
example : symmetrise 30 100 < 100 ∧ 30 < symmetrise 30 100 := by decide +kernel

/-- DCavg over components (Annex E); `none` if a component has no DC. -/
def dcAvg (cs : List Component) : Option Rat :=
  if cs.isEmpty || cs.any (·.dc.isNone) || cs.any (·.reliability.mttfdYears ≤ 0) then none
  else
    let num := sumR (cs.map fun c => c.dc.getD 0 / c.reliability.mttfdYears)
    let den := sumR (cs.map fun c => 1 / c.reliability.mttfdYears)
    some (num / den)

/-! ## Common cause failure (Annex F) -/

/-- Measures against CCF (paraphrased) with their Annex F points. -/
inductive CCFMeasure where
  | separation | diversity | designProtection | wellTried | fmea | competence | emcContamination | environment
  deriving DecidableEq, Repr

def CCFMeasure.points : CCFMeasure → Nat
  | .separation => 15 | .diversity => 20 | .designProtection => 15 | .wellTried => 5
  | .fmea => 5 | .competence => 5 | .emcContamination => 25 | .environment => 10

def CCFMeasure.all : List CCFMeasure :=
  [.separation, .diversity, .designProtection, .wellTried, .fmea, .competence, .emcContamination, .environment]

/-- Score: every measure counts once, all-or-nothing. -/
def ccfScore (ms : List CCFMeasure) : Nat :=
  (CCFMeasure.all.filter (ms.contains ·)).foldl (fun s m => s + m.points) 0

theorem ccf_max_100 : ccfScore CCFMeasure.all = 100 := by decide

/-! ## Subsystems -/

structure Designed where
  category : Category
  channels : Nat
  /-- components of channel A (and of B when `channelB` is empty) -/
  channelA : List Component
  channelB : List Component := []
  dcDeclared : Option Rat := none
  ccfMeasures : List CCFMeasure := []
  ccfDeclared : Option Nat := none
  wellTried : Bool := false
  testEquipment : Bool := false
  /-- category 2: test rate / demand rate -/
  testRateRatio : Option Rat := none
  testOnDemand : Bool := false
  /-- category 2: MTTFd of the test channel (TE + OTE) -/
  testChannelMttfd : Option Rat := none
  deriving Repr

inductive Realisation where
  /-- PL (and PFH, if known) stated by the supplier of a certified subsystem -/
  | declared (pl : PL) (pfh : Option Rat) (reference : String)
  | designed (d : Designed)
  deriving Repr

structure Subsystem where
  id : String
  role : String
  realisation : Realisation
  deriving Repr

def MttfdBand (y : Rat) : String :=
  if y < 3 then "not acceptable" else if y < 10 then "low" else if y < 30 then "medium" else "high"

structure SubsystemResult where
  id : String
  role : String
  category : Option Category := none
  mttfdYears : Option Rat := none
  dc : Option Rat := none
  dcBand : Option DCBand := none
  ccf : Option Nat := none
  pfhLo : Option Rat := none
  pfhHi : Option Rat := none
  pl : Option PL := none
  findings : List Finding := []

def PL.min (x y : PL) : PL := if x.rank ≤ y.rank then x else y

def evalDesigned (ed : Edition) (id role : String) (d : Designed) : SubsystemResult :=
  let cl := Clause.ref ed
  let err (code : String) (c : Clause) (msg : String) : Finding :=
    { code, clause := cl c, subject := id, message := msg }
  let cap := d.category.mttfdCap
  let a := min (channelMttfd d.channelA) cap
  let b := if d.channelB.isEmpty then a else min (channelMttfd d.channelB) cap
  let mttfd := if d.channels ≥ 2 && !d.channelB.isEmpty then symmetrise a b else a
  let dc := match d.dcDeclared with
    | some x => x
    | none => (dcAvg (d.channelA ++ d.channelB)).getD 0
  let band := dcBand dc
  let ccf := d.ccfDeclared.getD (ccfScore d.ccfMeasures)
  let cat := d.category
  let multi := cat = .two || cat = .three || cat = .four
  let fs : List Finding :=
    (if mttfd < 3 then [err "ISO13849-MTTFD-LOW" .mttfd s!"channel MTTFd below 3 years is not acceptable"] else []) ++
    (if (cat = .three || cat = .four) && d.channels < 2 then
      [err "ISO13849-ARCH-CHANNELS" (if cat = .three then .cat3 else .cat4)
        s!"category {cat} requires a redundant (two-channel) structure, model has {d.channels} channel(s)"] else []) ++
    (if cat = .one && !d.wellTried then
      [err "ISO13849-ARCH-WELLTRIED" .cat1 "category 1 requires well-tried components and well-tried safety principles"] else []) ++
    (if cat = .one && mttfd < 30 then
      [err "ISO13849-CAT1-MTTFD" .cat1 "category 1 requires MTTFd high (at least 30 years)"] else []) ++
    (if cat = .two && !d.testEquipment then
      [err "ISO13849-ARCH-TEST" .cat2 "category 2 requires test equipment checking the safety function"] else []) ++
    (if multi && ccf < 65 then
      [err "ISO13849-CCF" .annexF s!"categories 2, 3 and 4 require a CCF score of at least 65 points, model has {ccf}"] else []) ++
    (if (cat = .two || cat = .three) && band = .none then
      [err "ISO13849-DC-NONE" .dc s!"category {cat} requires DCavg of at least 60 %"] else []) ++
    (if cat = .four && band != .high then
      [err "ISO13849-CAT4-DC" .cat4 "category 4 requires DCavg high (at least 99 %)"] else []) ++
    (if cat = .four && mttfd < 30 then
      [err "ISO13849-CAT4-MTTFD" .cat4 "category 4 requires MTTFd high (at least 30 years)"] else [])
  -- category 2 test rate (factor 1.1 between 25× and 100×)
  let (factor, fs2) : Rat × List Finding :=
    if cat != .two || d.testOnDemand then (1, []) else
    match d.testRateRatio with
    | none => (1, [err "ISO13849-CAT2-TESTRATE" .cat2 "category 2: declare test_rate_ratio (test rate / demand rate) or test_on_demand"])
    | some r => if r ≥ 100 then (1, []) else if r ≥ 25 then (11 / 10, [])
        else (1, [err "ISO13849-CAT2-TESTRATE" .cat2 "category 2: test rate must be at least 25 × (factor 1.1) or 100 × the demand rate"])
  let fs3 : List Finding :=
    if cat != .two then [] else
    match d.testChannelMttfd with
    | none => [err "ISO13849-CAT2-TE" .cat2 "category 2: declare the MTTFd of the test channel (test_channel_mttfd_years)"]
    | some te => if te * 2 < mttfd then [err "ISO13849-CAT2-TE" .cat2 "category 2: test channel MTTFd must be at least half the functional channel MTTFd"] else []
  -- wear: T10d shorter than the mission time means scheduled replacement
  let fsWear : List Finding := (d.channelA ++ d.channelB).filterMap fun c =>
    match c.reliability.t10dYears with
    | some t => if t < missionYears then
        some { severity := "warning", code := "ISO13849-T10D", clause := cl .annexC, subject := id,
               message := s!"component {c.id}: T10d below the 20-year mission time; replacement interval must be stated in the instructions" }
      else none
    | none => none
  let findings := fs ++ fs2 ++ fs3 ++ fsWear
  let errors := findings.filter (·.isError)
  if !errors.isEmpty then
    { id, role, category := some cat, mttfdYears := some mttfd, dc := some dc, dcBand := some band, ccf := some ccf, findings }
  else
    let (lo, hi) := pfhBounds cat mttfd band
    let lo := lo * factor
    let hi := hi * factor
    match plOfPFH hi with
    | none => { id, role, category := some cat, mttfdYears := some mttfd, dc := some dc, dcBand := some band, ccf := some ccf,
                pfhLo := some lo, pfhHi := some hi,
                findings := findings ++ [err "ISO13849-PFH-HIGH" .general "PFH is 1e-4 per hour or more; no PL can be claimed"] }
    | some p => { id, role, category := some cat, mttfdYears := some mttfd, dc := some dc, dcBand := some band, ccf := some ccf,
                  pfhLo := some lo, pfhHi := some hi, pl := some (PL.min p cat.maxPL), findings }

def evalSubsystem (ed : Edition) (s : Subsystem) : SubsystemResult :=
  match s.realisation with
  | .declared p pfh _ =>
    let v := pfh.getD p.maxPFH
    let bad := match pfh with
      | some x => match plOfPFH x with | some q => !q.atLeast p | none => true
      | none => false
    { id := s.id, role := s.role, pfhLo := some v, pfhHi := some v, pl := some p,
      findings := if bad then [{ code := "ISO13849-DECLARED-PFH", clause := Clause.ref ed .general, subject := s.id,
                                 message := s!"declared PFH lies outside the band of the declared PL {p}" }] else [] }
  | .designed d => evalDesigned ed s.id s.role d

/-! ## Safety function verdict -/

structure SafetyFunction where
  id : String
  name : String
  /-- Risk graph parameters as declared by the manufacturer; `none` = derive them from the hazards. -/
  risk : Option RiskParams := none
  /-- The hazards the safety function reduces, with their initial ISO 12100 estimate. -/
  hazards : List Hazard := []
  occurrenceLow : Bool := false
  subsystems : List Subsystem
  deriving Repr

/-- Risk graph parameters used for PLr: the declared ones, or the parameter-wise
    worst case over the addressed hazards (`joinAll`). -/
def SafetyFunction.params (sf : SafetyFunction) : RiskParams := sf.risk.getD (joinAll sf.hazards)

/-- PLr of a safety function (ISO 13849-1, Annex A; 2023: optional reduction for low occurrence). -/
def sfPLr (ed : Edition) (sf : SafetyFunction) : PL := requiredPLEd ed sf.params sf.occurrenceLow

/-- Consistency between the declared risk graph and the hazard estimates
    (ISO 13849-1 Annex A.2 ↔ ISO 12100 5.5.2). Every finding is an error. -/
def paramFindings (ed : Edition) (sf : SafetyFunction) : List Finding :=
  let cl := Clause.ref ed
  let dom : List Finding := match sf.risk with
    | none => []
    | some r => sf.hazards.filterMap fun h =>
        if r.dominates (hazardParams h) then none else
        some { code := "ISO13849-A-PARAM", clause := cl .annexA ++ "; ISO 12100:2010, 5.5.2", subject := sf.id, related := h.id,
               message := s!"risk graph {r.toString} is milder than {(hazardParams h).toString} derived from the estimate of {h.id}; PLr would be underestimated ({requiredPL r} < {hazardPLr h})" }
  let occ : List Finding := if !sf.occurrenceLow || ed = .e2015 then [] else
    sf.hazards.filterMap fun h =>
      if h.initial.occurrence = .low then none else
      some { code := "ISO13849-A-OCCURRENCE-HAZARD", clause := cl .annexA ++ "; ISO 12100:2010, 5.5.2.3.2", subject := sf.id, related := h.id,
             message := s!"occurrence_low lowers PLr by one level, but {h.id} is estimated with occurrence of the hazardous event other than low" }
  dom ++ occ

theorem paramFindings_errors (ed : Edition) (sf : SafetyFunction) : (paramFindings ed sf).all (·.isError) = true := by
  unfold paramFindings
  simp only [List.all_append, Bool.and_eq_true, List.all_eq_true]
  constructor
  · cases sf.risk <;> simp [List.mem_filterMap] <;> intros <;> subst_vars <;> rfl
  · split <;> simp [List.mem_filterMap] <;> intros <;> subst_vars <;> rfl

structure SFResult where
  id : String
  plr : PL
  subsystems : List SubsystemResult
  pfhLo : Option Rat
  pfhHi : Option Rat
  achieved : Option PL
  findings : List Finding

/-- Pass iff there is no error finding and the achieved PL is at least PLr. -/
def SFResult.pass (r : SFResult) : Bool :=
  r.findings.all (!·.isError) &&
    match r.achieved with
    | some pa => pa.atLeast r.plr
    | none => false

def evaluate (ed : Edition) (sf : SafetyFunction) : SFResult :=
  let cl := Clause.ref ed
  let plr := sfPLr ed sf
  let subs := sf.subsystems.map (evalSubsystem ed)
  let subFindings := subs.flatMap (·.findings)
  let complete := !subs.isEmpty && subs.all fun s => s.pl.isSome && s.pfhHi.isSome
  let lo := if complete then some (sumR (subs.map (·.pfhLo.getD 0))) else none
  let hi := if complete then some (sumR (subs.map (·.pfhHi.getD 0))) else none
  let lowest := subs.foldl (fun m s => match m, s.pl with
    | some x, some y => some (PL.min x y) | none, some y => some y | m, none => m) none
  let achieved : Option PL := match hi, lowest with
    | some h, some l => (plOfPFH h).map (PL.min · l)
    | _, _ => none
  let occF : List Finding := if sf.occurrenceLow && ed = .e2015 then
      [{ code := "ISO13849-A-OCCURRENCE", clause := cl .annexA, subject := sf.id,
         message := "PLr reduction for low probability of occurrence is defined in the 2023 edition; select iso13849-1: 2023 or remove occurrence_low" }]
    else []
  let emptyF : List Finding := if subs.isEmpty then
      [{ code := "ISO13849-NO-SUBSYSTEM", clause := cl .general, subject := sf.id, message := "safety function has no subsystems" }] else []
  let verdictF : List Finding := match achieved with
    | some pa => if pa.atLeast plr then [] else
        [{ code := "ISO13849-PL-BELOW-PLR", clause := cl .verification, subject := sf.id,
           message := s!"PL achieved {pa} is below PLr {plr} (risk graph {sf.params.toString})" }]
    | none => if complete then
        [{ code := "ISO13849-PFH-HIGH", clause := cl .combination, subject := sf.id,
           message := "total PFH of the safety function is 1e-4 per hour or more" }] else []
  { id := sf.id, plr, subsystems := subs, pfhLo := lo, pfhHi := hi, achieved,
    findings := subFindings ++ paramFindings ed sf ++ occF ++ emptyF ++ verdictF }

/-- Soundness of the verdict: a passing result carries an achieved PL ≥ PLr and no error finding. -/
theorem pass_sound (r : SFResult) (h : r.pass = true) :
    r.findings.all (!·.isError) = true ∧ ∃ pa, r.achieved = some pa ∧ pa.atLeast r.plr = true := by
  unfold SFResult.pass at h
  cases ha : r.achieved with
  | none => simp [ha] at h
  | some pa =>
    simp only [ha, Bool.and_eq_true] at h
    exact ⟨h.1, pa, rfl, h.2⟩


/-! ## Hazard coverage: a passing safety function covers the PLr of every hazard it addresses -/

theorem evaluate_plr (ed : Edition) (sf : SafetyFunction) : (evaluate ed sf).plr = sfPLr ed sf := rfl

theorem paramFindings_sub (ed : Edition) (sf : SafetyFunction) :
    ∀ f ∈ paramFindings ed sf, f ∈ (evaluate ed sf).findings := by
  intro f hf
  dsimp only [evaluate]
  simp only [List.mem_append]
  exact Or.inl (Or.inl (Or.inl (Or.inr hf)))

theorem nil_of_all_error {l : List Finding} (h1 : l.all (·.isError) = true) (h2 : l.all (!·.isError) = true) : l = [] := by
  cases l with
  | nil => rfl
  | cons x t => simp_all

/-- **Soundness of the hazard → PLr chain.** If the kernel accepts a safety function
    (`pass`) and no low-occurrence reduction is applied, its PLr is at least the PLr
    derived from the ISO 12100 estimate of every hazard it addresses. -/
theorem pass_covers_hazards (ed : Edition) (sf : SafetyFunction) (hp : (evaluate ed sf).pass = true)
    (hocc : sf.occurrenceLow = false ∨ ed = .e2015) :
    ∀ h ∈ sf.hazards, (evaluate ed sf).plr.atLeast (hazardPLr h) = true := by
  intro h hm
  have hplr : (evaluate ed sf).plr = requiredPL sf.params := by
    rw [evaluate_plr]; unfold sfPLr requiredPLEd
    rcases hocc with h0 | h0 <;> simp [h0]
  rw [hplr]
  have hno : (paramFindings ed sf).all (!·.isError) = true := by
    have := (pass_sound _ hp).1
    rw [List.all_eq_true] at this ⊢
    exact fun f hf => this f (paramFindings_sub ed sf f hf)
  have hnil := nil_of_all_error (paramFindings_errors ed sf) hno
  unfold SafetyFunction.params
  cases hr : sf.risk with
  | none => exact joinAll_PLr_covers sf.hazards h hm
  | some r =>
    simp only [Option.getD_some]
    apply requiredPL_mono
    unfold paramFindings at hnil
    rw [hr] at hnil
    have hdom := (List.append_eq_nil_iff.mp hnil).1
    rw [List.filterMap_eq_nil_iff] at hdom
    have := hdom h hm
    split at this
    · assumption
    · simp at this

end OpenSafety.ISO13849

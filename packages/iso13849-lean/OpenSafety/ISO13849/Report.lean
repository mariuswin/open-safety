/-
  open-safety · ISO 13849-1 kernel · machine-readable report

  Prints one JSON line prefixed with `OPEN_SAFETY_JSON `, which the CLI parses.
  Rational values are printed with 3 significant digits, rounded outward
  (lower bounds down, upper bounds up), plus the exact fraction for PFH.
-/
import OpenSafety.ISO13849.Achieved

namespace OpenSafety.ISO13849.Report
open OpenSafety.ISO13849

def esc (c : Char) : String :=
  if c = '"' then "\\\"" else if c = '\\' then "\\\\" else if c = '\n' then "\\n"
  else if c.toNat < 32 then " " else c.toString

def str (s : String) : String := "\"" ++ s.foldl (fun acc c => acc ++ esc c) "" ++ "\""
def arr (xs : List String) : String := "[" ++ ",".intercalate xs ++ "]"
def obj (kvs : List (String × String)) : String :=
  "{" ++ ",".intercalate (kvs.map fun (k, v) => str k ++ ":" ++ v) ++ "}"
def opt {α} (f : α → String) : Option α → String | some x => f x | none => "null"

def pow10 (e : Int) : Rat := if e ≥ 0 then ((10 ^ e.toNat : Nat) : Rat) else 1 / ((10 ^ (-e).toNat : Nat) : Rat)

/-- 3 significant digits, rounded up (`up`) or down. -/
def sci (q : Rat) (up : Bool) : String :=
  if q ≤ 0 then "0" else
  let rec findE : Nat → Int → Int
    | 0, e => e
    | f+1, e => if q ≥ pow10 (e + 1) then findE f (e + 1) else if q < pow10 e then findE f (e - 1) else e
  let e := findE 400 0
  let m := q / pow10 e * 100
  let mi : Int := if up then m.ceil else m.floor
  let (mi, e) := if mi ≥ 1000 then (100, e + 1) else (mi, e)
  let d := mi.toNat
  s!"{d / 100}.{(d % 100) / 10}{d % 10}e{e}"

/-- Decimal with one digit after the point, rounded down. -/
def dec1 (q : Rat) : String :=
  let t := (q * 10).floor.toNat
  s!"{t / 10}.{t % 10}"

def finding (f : Finding) : String :=
  obj [("severity", str f.severity), ("code", str f.code), ("clause", str f.clause), ("subject", str f.subject), ("related", str f.related), ("message", str f.message)]

def mttfdBandStr (y : Rat) : String := MttfdBand y

def subsystem (s : SubsystemResult) : String :=
  obj [("id", str s.id), ("role", str s.role),
       ("category", opt (fun c => str (toString c)) s.category),
       ("mttfd_years", opt (fun y => str (dec1 y)) s.mttfdYears),
       ("mttfd_band", opt (fun y => str (mttfdBandStr y)) s.mttfdYears),
       ("dc_percent", opt (fun d => str (dec1 (d * 100))) s.dc),
       ("dc_band", opt (fun b => str b.toString) s.dcBand),
       ("ccf", opt toString s.ccf),
       ("pfh_lo", opt (fun x => str (sci x false)) s.pfhLo),
       ("pfh_hi", opt (fun x => str (sci x true)) s.pfhHi),
       ("pl", opt (fun p => str (toString p)) s.pl),
       ("findings", arr (s.findings.map finding))]

def sfResult (sf : SafetyFunction) (r : SFResult) : String :=
  obj [("id", str r.id), ("risk", str sf.params.toString), ("risk_declared", if sf.risk.isSome then "true" else "false"), ("occurrence_low", if sf.occurrenceLow then "true" else "false"),
       ("plr", str (toString r.plr)),
       ("pfh_lo", opt (fun x => str (sci x false)) r.pfhLo),
       ("pfh_hi", opt (fun x => str (sci x true)) r.pfhHi),
       ("achieved", opt (fun p => str (toString p)) r.achieved),
       ("pass", if r.pass then "true" else "false"),
       ("subsystems", arr (r.subsystems.map subsystem)),
       ("findings", arr (r.findings.map finding))]

def emit (ed : Edition) (sfs : List SafetyFunction) : IO Unit :=
  IO.println ("OPEN_SAFETY_JSON " ++ arr (sfs.map fun sf => sfResult sf (evaluate ed sf)))

/-! ## PLr derivation (pass 1 of the runner: cheap, no PFH evaluation) -/

def sevStr : Severity → String | .S1 => "S1" | .S2 => "S2"
def freqStr : Frequency → String | .F1 => "F1" | .F2 => "F2"
def avStr : Avoidance → String | .P1 => "P1" | .P2 => "P2"

def params (r : RiskParams) : String :=
  obj [("s", str (sevStr r.s)), ("f", str (freqStr r.f)), ("p", str (avStr r.p))]

def emitPLr (ed : Edition) (hs : List Hazard) (sfs : List SafetyFunction) : IO Unit :=
  IO.println ("OPEN_SAFETY_PLR_JSON " ++ obj [
    ("hazards", arr (hs.map fun h => obj [("id", str h.id), ("params", params (hazardParams h)), ("plr", str (toString (hazardPLr h)))])),
    ("safety_functions", arr (sfs.map fun sf => obj [("id", str sf.id), ("params", params sf.params),
        ("declared", if sf.risk.isSome then "true" else "false"), ("plr", str (toString (sfPLr ed sf)))]))])

end OpenSafety.ISO13849.Report

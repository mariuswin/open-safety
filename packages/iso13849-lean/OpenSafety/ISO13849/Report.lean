/-
  open-safety · ISO 13849-1 kernel · machine-readable report

  Prints one JSON line per evaluation, prefixed with `OPEN_SAFETY_JSON `,
  which the CLI parses. Pure string building, no dependencies.
-/
import OpenSafety.ISO13849.Achieved

namespace OpenSafety.ISO13849.Report
open OpenSafety.ISO13849

def esc (c : Char) : String :=
  if c = '"' then "\\\""
  else if c = '\\' then "\\\\"
  else if c = '\n' then "\\n"
  else if c.toNat < 32 then " "
  else c.toString

def str (s : String) : String := "\"" ++ s.foldl (fun acc c => acc ++ esc c) "" ++ "\""

def arr (xs : List String) : String := "[" ++ ",".intercalate xs ++ "]"

def obj (kvs : List (String × String)) : String :=
  "{" ++ ",".intercalate (kvs.map fun (k, v) => str k ++ ":" ++ v) ++ "}"

def opt {α} (f : α → String) : Option α → String
  | some x => f x
  | none => "null"

def finding (f : Finding) : String :=
  obj [("code", str f.code), ("clause", str f.clause), ("subject", str f.subject), ("message", str f.message)]

def subsystem (s : SubsystemResult) : String :=
  obj [("id", str s.id), ("role", str s.role),
       ("category", opt (fun c => str (toString c)) s.category),
       ("mttfd_years", opt toString s.mttfdYears),
       ("mttfd_band", opt (fun b => str b.toString) s.mttfdBand),
       ("dc_band", opt (fun b => str b.toString) s.dcBand),
       ("pl", opt (fun p => str (toString p)) s.pl),
       ("findings", arr (s.findings.map finding))]

def sfResult (sf : SafetyFunction) (r : SFResult) : String :=
  obj [("id", str r.id), ("risk", str sf.risk.toString), ("plr", str (toString r.plr)),
       ("achieved", opt (fun p => str (toString p)) r.achieved),
       ("pass", if r.pass then "true" else "false"),
       ("subsystems", arr (r.subsystems.map subsystem)),
       ("findings", arr (r.findings.map finding))]

def emit (sfs : List SafetyFunction) : IO Unit :=
  IO.println ("OPEN_SAFETY_JSON " ++ arr (sfs.map fun sf => sfResult sf (evaluate sf)))

end OpenSafety.ISO13849.Report

// TypeScript view of the intermediate representation (IR).
// The JSON Schema in ../schema is the normative shape of the *input* blocks;
// these types mirror it and add `source` locations added by the loader.

export interface Source {
  /** path relative to the machine project root */
  file: string;
  line: number;
  heading?: string | null;
  prose?: string;
}

export type Severity = 'error' | 'warning' | 'info';

export interface Diagnostic {
  severity: Severity;
  /** stable code, e.g. ISO12100-6.1-ORDER */
  code: string;
  /** clause reference, e.g. "ISO 12100:2010, 6.1" */
  clause: string;
  message: string;
  subject?: string;
  related?: string;
  source?: Source;
  /** which reasoner produced it: loader | clingo | lean | pack:<name> */
  origin: string;
}

export type LifecyclePhase =
  | 'transport' | 'assembly' | 'installation' | 'commissioning' | 'setting' | 'teaching_programming'
  | 'process_changeover' | 'operation' | 'cleaning' | 'maintenance' | 'fault_finding' | 'decommissioning' | 'dismantling';

export interface MachineFile {
  schema: 'open-safety/v0';
  machine: {
    id: string; name: string; type: string; manufacturer: string;
    model?: string; serial_range?: string; description?: string;
  };
  characteristics: {
    drive: 'electric' | 'pneumatic' | 'hydraulic' | 'combustion' | 'manual';
    has_moving_parts: boolean;
    has_control_system: boolean;
    hand_held?: boolean;
    mobile?: boolean;
    lifting_function?: boolean;
    self_evolving_safety_behaviour?: boolean;
    estop_exemption?: string;
    rated_power_kw?: number;
    supply?: string;
    mass_kg?: number;
  };
  editions: { 'iso13849-1': 2015 | 2023 };
  regulations?: 'eu-2023-1230'[];
  standards?: { ref: string; scope?: string }[];
  packs?: PackRef[];
  include: string[];
}

export interface PackRef { name: string; source: string; version?: string }

export interface Zone { id: string; name: string }

export interface Limits {
  intended_use: string;
  foreseeable_misuse: string[];
  users: string[];
  space?: string;
  time?: string;
  phases: LifecyclePhase[];
  zones: Zone[];
  source: Source;
}

export interface RiskElements {
  severity: 'slight' | 'serious' | 'fatal';
  exposure: 'rare' | 'frequent';
  occurrence: 'low' | 'medium' | 'high';
  avoidance: 'possible' | 'impossible';
  rationale?: string;
}

export interface Hazard {
  id: string; title: string;
  group: string; kind: string;
  zones: string[]; phases: LifecyclePhase[];
  consequence?: string;
  estimation: RiskElements;
  residual?: RiskElements;
  residual_accepted?: string;
  steps_1_2_impracticable?: string;
  source: Source;
}

export type MeasureStep = 'inherent_design' | 'safeguarding' | 'complementary' | 'information';

export interface Measure {
  id: string; title: string;
  step: MeasureStep; kind: string;
  mitigates: string[];
  safety_function?: string;
  ehsr?: string[];
  requires_evidence?: EvidenceKind[];
  description?: string;
  source: Source;
}

export interface Usage { days_per_year: number; hours_per_day: number; cycle_seconds: number }

export interface Component { id: string; description?: string; mttfd_years?: number; b10d?: number; dc_percent?: number; source?: string }

export type PLetter = 'a' | 'b' | 'c' | 'd' | 'e';

export interface Subsystem {
  id: string;
  role: 'input' | 'logic' | 'output';
  description?: string;
  device?: string;
  pl_declared?: PLetter;
  pfh_declared?: number;
  reference?: string;
  supplier_doc?: string;
  category?: 'B' | 1 | 2 | 3 | 4;
  channels?: number;
  components?: Component[];
  components_b?: Component[];
  usage?: Usage;
  dc_avg_percent?: number;
  ccf_score?: number;
  ccf_measures?: string[];
  well_tried?: boolean;
  test_equipment?: boolean;
  test_rate_ratio?: number;
  test_on_demand?: boolean;
  test_channel_mttfd_years?: number;
}

export interface SafetyFunction {
  id: string; name: string; kind: string;
  hazards: string[];
  description?: string;
  /** Declared risk graph parameters. Omitted: the Lean kernel derives them from the hazards' estimates. */
  plr_inputs?: { S: 'S1' | 'S2'; F: 'F1' | 'F2'; P: 'P1' | 'P2'; rationale: string; occurrence_low?: string };
  subsystems: Subsystem[];
  source: Source;
}

export type EvidenceKind = 'document' | 'manual' | 'drawing' | 'declaration' | 'certificate' | 'calculation'
  | 'test_report' | 'measurement' | 'validation_report' | 'other';

export interface Evidence {
  id: string; title: string; kind: EvidenceKind;
  addresses?: string[];
  /** model ids this evidence supports (measures, safety functions, ...) */
  supports?: string[];
  /** path relative to the machine project */
  ref: string;
  sha256: string;
  /** issuer of the evidence (YAML key `source`) */
  issuer: string;
  issued?: string;
  /** YYYY-MM-DD or 'indefinite' */
  valid_until: string;
  status: 'draft' | 'released';
  /** computed by the loader: does the file exist, and its actual SHA-256 */
  integrity: { exists: boolean; sha256: string | null };
  source: Source;
}

export interface PackDataKind { description: string; schema: Record<string, unknown> }

export interface PackManifest {
  name: string; version: string; engine: string; description: string;
  standards?: string[]; machine_types?: string[]; rules: string[];
  /** machine-specific data kinds, authored in `yaml os:pack-data` blocks */
  data?: Record<string, PackDataKind>;
}

export type PackScalar = string | number | boolean;

/** One `yaml os:pack-data` block. */
export interface PackData {
  id: string; pack: string; kind: string;
  values: Record<string, PackScalar | PackScalar[]>;
  source: Source;
}

export interface ResolvedPack {
  manifest: PackManifest;
  /** absolute directory */
  dir: string;
  /** absolute rule file paths */
  ruleFiles: string[];
}

/** The IR: everything the compilers consume. */
export interface Model {
  /** absolute path of the machine project directory */
  root: string;
  machine: MachineFile;
  limits: Limits | null;
  hazards: Hazard[];
  measures: Measure[];
  safetyFunctions: SafetyFunction[];
  evidence: Evidence[];
  packData: PackData[];
  packs: ResolvedPack[];
  /** model source files (relative) in load order */
  files: string[];
}

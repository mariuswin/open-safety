% open-safety · Regulation (EU) 2023/1230 · applicability rules
%
% Input:  core facts (iso12100-engine/src/facts.ts), iso12100.lp derived
%         predicates (needs_reduction/1, primary/1, risk/4, engine_error/1),
%         Lean verdicts (sf_verified/1, sf_failed/1).
% Output: in_scope/0, annex_i/2, route/3, ehsr_applies/1, ehsr_addressed/2, diag/6

declared_eu :- regulation("eu-2023-1230").

% ---------------------------------------------------------------- scope (Art. 2, Art. 3(1))
% "machinery": an assembly with a drive system other than directly applied
% human or animal effort, with linked parts at least one of which moves.
powered :- characteristic(drive,D), D != "manual".
in_scope :- declared_eu, powered, feature(has_moving_parts).

eu_diag(info,"EU2023/1230-SCOPE","Regulation (EU) 2023/1230, Art. 3(1); Art. 54",M,"",
     "in scope as machinery; the Regulation applies from 20 January 2027 (Directive 2006/42/EC until then)")
  :- in_scope, machine(M).
eu_diag(warning,"EU2023/1230-SCOPE","Regulation (EU) 2023/1230, Art. 2 / Art. 3",M,"",
     "regulation declared but the machine is not recognised as machinery (no non-manual drive with moving parts); check scope and exclusions")
  :- declared_eu, not in_scope, machine(M).

% ---------------------------------------------------------------- Annex I and route (Art. 25)
annex_i(E,P) :- in_scope, machine_type(T), annex_i_type(E,T), annex_i_entry(E,P,_).
annex_i(self_evolving_ml_safety,a) :- in_scope, feature(self_evolving_safety_behaviour).
annex_i_listed :- annex_i(_,_).
annex_i_part_a :- annex_i(_,a).

route(module_a,"Regulation (EU) 2023/1230, Art. 25; Annex VI",
      "internal production control (module A) by the manufacturer; no notified body")
  :- in_scope, not annex_i_listed.
route(module_a_if_harmonised,"Regulation (EU) 2023/1230, Art. 25; Annex VI",
      "Annex I Part B: module A only if harmonised standards / common specifications covering all relevant EHSR are applied in full")
  :- in_scope, annex_i_listed, not annex_i_part_a.
route(notified_body,"Regulation (EU) 2023/1230, Art. 25; Annexes VII-X",
      "notified body involvement required (EU-type examination + conformity to type, full quality assurance, or unit verification)")
  :- in_scope, annex_i_listed.

eu_diag(info,"EU2023/1230-ROUTE",Cl,M,"",T) :- route(_,Cl,T), machine(M).

% Components that are Annex I / Annex II products need the supplier's EU declaration of conformity.
eu_diag(error,"EU2023/1230-ANNEXI-COMPONENT","Regulation (EU) 2023/1230, Annex I Part B; Art. 25",SS,SF,
     "this subsystem is an Annex I product when placed on the market separately; record its supplier EU declaration of conformity (supplier_doc)")
  :- in_scope, subsystem(SF,SS), subsystem_device(SS,D), annex_i_device(_,D), not supplier_doc(SS).
eu_diag(warning,"EU2023/1230-SAFETY-COMPONENT","Regulation (EU) 2023/1230, Annex II",SS,SF,
     "safety component (Annex II indicative list): record its supplier declaration (supplier_doc)")
  :- in_scope, subsystem(SF,SS), subsystem_device(SS,D), safety_component_device(D), not annex_i_device(_,D), not supplier_doc(SS).

% ---------------------------------------------------------------- Annex III applicability
ehsr_applies("1.1.2")   :- in_scope.
ehsr_applies("1.2.1")   :- in_scope, feature(has_control_system).
ehsr_applies("1.2.4.3") :- in_scope, not feature(hand_held), not estop_exemption.
ehsr_applies("1.3.7")   :- in_scope, feature(has_moving_parts).
ehsr_applies("1.3.8")   :- in_scope, feature(has_moving_parts).
guard_kind(fixed_guard; interlocked_movable_guard; adjustable_guard).
ehsr_applies("1.4.1")   :- in_scope, measure_kind(_,K), guard_kind(K).
ehsr_applies("1.4.1")   :- in_scope, measure_kind(_,protective_device).
ehsr_applies("1.4.2.1") :- in_scope, measure_kind(_,fixed_guard).
ehsr_applies("1.4.2.2") :- in_scope, measure_kind(_,interlocked_movable_guard).
ehsr_applies("1.5.1")   :- in_scope, characteristic(drive,"electric").
ehsr_applies("1.7.2")   :- in_scope, risk(_,residual,_,L), L != low.
ehsr_applies("1.7.2")   :- in_scope, measure_step(_,information).
ehsr_applies("1.7.3")   :- in_scope.
ehsr_applies("1.7.4")   :- in_scope.

eu_diag(info,"EU2023/1230-1.2.4.3-EXEMPT","Regulation (EU) 2023/1230, Annex III 1.2.4.3",M,"",
     "emergency stop not required: exemption justified in machine.yaml (estop_exemption) or hand-held machinery")
  :- in_scope, machine(M), not ehsr_applies("1.2.4.3").

% ---------------------------------------------------------------- Annex III: how a requirement is addressed
% explicit citations
ehsr_addressed(E,M) :- measure_ehsr(M,E).
% evidence counts only while it is intact and not expired (packages/iso12100-engine/asp/evidence.lp)
ehsr_addressed(E,Ev) :- evidence_addresses(Ev,E), evidence_valid(Ev).

% derived from the verified model
ehsr_addressed("1.1.2","risk assessment ISO 12100 (open-safety engine, no errors)") :- hazard(_), not engine_error(iso12100).

sf_not_verified(S) :- sf(S), not sf_verified(S).
any_sf_not_verified :- sf_not_verified(_).
ehsr_addressed("1.2.1","all safety functions verified against PLr (ISO 13849-1, Lean kernel)") :- sf(_), not any_sf_not_verified.

ehsr_addressed("1.2.4.3",S) :- sf_kind(S,emergency_stop), sf_verified(S).

unprotected_moving_parts_hazard(H) :- hazard_group(H,mechanical), needs_reduction(H), not primary(H).
any_unprotected_mech :- unprotected_moving_parts_hazard(_).
ehsr_addressed("1.3.7","all mechanical hazards reduced by design or safeguarding (ISO 12100 engine)") :- feature(has_moving_parts), not any_unprotected_mech.
ehsr_addressed("1.3.8","all mechanical hazards reduced by design or safeguarding (ISO 12100 engine)") :- feature(has_moving_parts), not any_unprotected_mech.

interlock_not_verified(M) :- measure_kind(M,interlocked_movable_guard), measure_sf(M,S), not sf_verified(S).
interlock_not_verified(M) :- measure_kind(M,interlocked_movable_guard), not measure_sf(M,_).
any_interlock_not_verified :- interlock_not_verified(_).
ehsr_addressed("1.4.2.2","interlocking function verified (ISO 13849-1, Lean kernel)") :- measure_kind(_,interlocked_movable_guard), not any_interlock_not_verified.

ehsr_is_addressed(E) :- ehsr_addressed(E,_).

eu_diag(error,"EU2023/1230-EHSR","Regulation (EU) 2023/1230, Annex III",E,"",
     "applicable essential health and safety requirement is not addressed by any verified function, measure (ehsr: [...]) or evidence (addresses: [...])")
  :- ehsr_applies(E), not ehsr_is_addressed(E).

eu_diag(warning,"EU2023/1230-EVIDENCE-DRAFT","Regulation (EU) 2023/1230, Annex IV",Ev,E,
     "evidence used to address an applicable EHSR is still a draft")
  :- ehsr_applies(E), evidence_addresses(Ev,E), evidence_status(Ev,draft).

eu_diag(warning,"EU2023/1230-EHSR-NOT-APPLICABLE","Regulation (EU) 2023/1230, Annex III",E,X,
     "model cites an EHSR that the engine does not consider applicable (or does not encode yet); check the reference")
  :- ehsr_addressed(E,X), not ehsr_applies(E), in_scope, measure_ehsr(X,E).
eu_diag(warning,"EU2023/1230-EHSR-NOT-APPLICABLE","Regulation (EU) 2023/1230, Annex III",E,X,
     "model cites an EHSR that the engine does not consider applicable (or does not encode yet); check the reference")
  :- ehsr_addressed(E,X), not ehsr_applies(E), in_scope, evidence_addresses(X,E).

diag(S,C,Cl,Su,R,M) :- eu_diag(S,C,Cl,Su,R,M).

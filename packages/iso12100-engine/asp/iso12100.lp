% open-safety · ISO 12100 engine · risk assessment & 3-step-method auditor
%
% Input:  facts emitted by packages/iso12100-engine/src/facts.ts
% Output: risk/4, needs_reduction/1, diag/6
%   diag(Severity, Code, Clause, Subject, Related, Message)
%
% Clause references are to ISO 12100:2010 unless stated otherwise. The rules
% encode the logic of the referenced clauses; they do not reproduce the text.

% ---------------------------------------------------------------- estimation
has_est(H,W) :- est(H,W,_,_,_,_).

risk(H,W,S,L) :- est(H,W,Sev,Exp,Occ,Avd),
                 sev_points(Sev,A), exp_points(Exp,B), occ_points(Occ,C), avd_points(Avd,D),
                 S = A+B+C+D, risk_level_of(S,L).

% 5.6 risk evaluation: anything above "low" needs risk reduction
needs_reduction(H) :- risk(H,initial,_,L), L != low.

% ---------------------------------------------------------------- 5.4 identification
phase_has_hazard(P) :- hazard_phase(_,P).
iso_diag(warning,"ISO12100-5.4-PHASE","ISO 12100:2010, 5.4",P,"",
     "life-cycle phase is within the limits of the machine but no hazard was identified for it; confirm the phase was analysed")
  :- phase_considered(P), not phase_has_hazard(P).

% ---------------------------------------------------------------- 6.1 3-step method
mitigated(H) :- mitigates(_,H).
uses_step(H,St) :- mitigates(M,H), measure_step(M,St).
primary(H) :- uses_step(H,inherent_design).
primary(H) :- uses_step(H,safeguarding).

iso_diag(error,"ISO12100-6.1-NOMEASURE","ISO 12100:2010, 5.6 / 6.1",H,"",
     "risk is not low but no protective measure mitigates this hazard")
  :- needs_reduction(H), not mitigated(H).

iso_diag(error,"ISO12100-6.1-ORDER","ISO 12100:2010, 6.1",H,"",
     "risk reduced by information for use only; apply inherently safe design (6.2) or safeguarding (6.3) first, or justify in steps_1_2_impracticable why they are not practicable")
  :- needs_reduction(H), mitigated(H), not primary(H), not uses_step(H,complementary),
     not steps_1_2_impracticable(H).

iso_diag(error,"ISO12100-6.3.5-COMPLEMENTARY","ISO 12100:2010, 6.3.5.1; ISO 13850:2015, 4.1",H,"",
     "complementary protective measures (e.g. emergency stop) do not replace inherently safe design or safeguarding")
  :- needs_reduction(H), uses_step(H,complementary), not primary(H), not steps_1_2_impracticable(H).

% ---------------------------------------------------------------- 5.6 residual risk
iso_diag(error,"ISO12100-5.6-NORESIDUAL","ISO 12100:2010, 5.6",H,"",
     "risk reduction was required but no residual risk estimation is given")
  :- needs_reduction(H), not has_est(H,residual).

iso_diag(error,"ISO12100-5.6-RESIDUAL-HIGH","ISO 12100:2010, 5.6.1",H,"",
     "residual risk is still high; adequate risk reduction has not been achieved")
  :- risk(H,residual,_,high).

iso_diag(error,"ISO12100-5.6-RESIDUAL-UNJUSTIFIED","ISO 12100:2010, 5.6.1 / 5.6.2",H,"",
     "residual risk is medium; reduce it further or document why it is adequately reduced in residual_accepted")
  :- risk(H,residual,_,medium), not residual_accepted(H).

iso_diag(error,"ISO12100-5.6-RESIDUAL-WORSE","ISO 12100:2010, 5.5",H,"",
     "residual risk is estimated higher than the initial risk")
  :- risk(H,initial,A,_), risk(H,residual,B,_), B > A.

% Only inherently safe design changes the hazard itself (6.2); guards and
% information act on probability. A lower residual severity without a 6.2
% measure is suspicious.
iso_diag(warning,"ISO12100-5.5.2-SEVERITY","ISO 12100:2010, 5.5.2.2 / 6.2",H,"",
     "residual severity is lower than initial severity but no inherently safe design measure is applied")
  :- est(H,initial,S1,_,_,_), est(H,residual,S2,_,_,_), sev_rank(S1,A), sev_rank(S2,B), B < A,
     not uses_step(H,inherent_design).

% ---------------------------------------------------------------- 6.2.11 control systems
control_dependent(interlocked_movable_guard; protective_device; two_hand_control; emergency_stop).

iso_diag(error,"ISO12100-6.2.11-SRPCS","ISO 12100:2010, 6.2.11.1; ISO 13849-1",M,"",
     "this protective measure depends on the control system; link it to a safety function (safety_function: SF-..)")
  :- measure_kind(M,K), control_dependent(K), not measure_sf(M,_).

iso_diag(warning,"ISO12100-6.2.11-SF-HAZARD","ISO 12100:2010, 6.2.11.1",M,SF,
     "the measure mitigates a hazard that its safety function does not list under hazards")
  :- measure_sf(M,SF), mitigates(M,H), not sf_hazard(SF,H).

sf_used(SF) :- measure_sf(_,SF).
iso_diag(warning,"MODEL-SF-UNUSED","open-safety model schema v0",SF,"",
     "safety function is not referenced by any protective measure")
  :- sf(SF), not sf_used(SF).

% ---------------------------------------------------------------- ISO 13849-1 Annex A consistency
% open-safety convention linking ISO 12100 risk elements to the ISO 13849-1
% risk graph: the SF parameters must not be milder than the estimate of any
% hazard the SF addresses (estimate taken WITHOUT the safety function).
param_floor(H,s,s2) :- est(H,initial,Sev,_,_,_), Sev != slight.
param_floor(H,f,f2) :- est(H,initial,_,frequent,_,_).
param_floor(H,p,p2) :- est(H,initial,_,_,_,impossible).
milder(s,s1,s2). milder(f,f1,f2). milder(p,p1,p2).

iso_diag(error,"ISO13849-A-PARAM","ISO 13849-1:2015, Annex A.2; ISO 12100:2010, 5.5.2",SF,H,
     "risk graph parameter is milder than the risk estimation of the addressed hazard; PLr would be underestimated")
  :- sf_hazard(SF,H), sf_param(SF,K,V), param_floor(H,K,F), milder(K,V,F).

engine_error(iso12100) :- iso_diag(error,_,_,_,_,_).

% all ISO 12100 findings are reported through the common diag/6 channel
diag(S,C,Cl,Su,R,M) :- iso_diag(S,C,Cl,Su,R,M).

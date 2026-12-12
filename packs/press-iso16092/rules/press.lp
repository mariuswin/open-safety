% press-iso16092 · Type-C rules for manually loaded presses (cold working of metal)
%
% Contract (docs/pack-contract.md): reads the core vocabulary, the Lean kernel
% results (sf_plr/2, sf_pl/2, sf_verified/1, pl_rank/2) and pack data
% (pack_data/3, pack_value/3); reports through pack_check/5, pack_diag/7 and
% pack_requires_evidence/4; adds annex_i_type/2 for its machine type.
% Helper predicates are prefixed xpress_.
%
% Clause references: logic only, no standard text. TODO(verify) marks every
% reference and value that still has to be checked against a licensed copy.

xpress_applies :- machine_type("press_cold_metal_manual").

% ---------------------------------------------------------------- EU 2023/1230 Annex I
% Manually loaded presses for the cold working of metal are listed in Annex I
% Part B; the core derives the conformity route from this mapping.
annex_i_type(presses_cold_metal, "press_cold_metal_manual").

% ---------------------------------------------------------------- press data
xpress_press(P) :- pack_data("press-iso16092",press,P).
xpress_has_press :- xpress_press(_).
xpress_tool_zone(Z) :- xpress_press(P), pack_value(P,"tool_zone",Z).
xpress_restraint(M) :- xpress_press(P), pack_value(P,"slide_restraint",M).

pack_diag("press-iso16092",error,"PRESS-DATA","press-iso16092 pack contract",M,"",
          "press machine type needs exactly one os:pack-data block of kind press (tool_zone, stroke_mm, closing_speed_mm_s, slide_restraint)")
  :- xpress_applies, machine(M), not xpress_has_press.
pack_diag("press-iso16092",error,"PRESS-DATA","press-iso16092 pack contract",P,"",
          fmt("tool_zone {} is not a zone declared in os:limits", Z))
  :- xpress_press(P), pack_value(P,"tool_zone",Z), not zone(Z).

% Scope of ISO 16092-1: presses whose slide stroke exceeds 6 mm and whose
% closing speed exceeds 30 mm/s. TODO(verify) thresholds against ISO 16092-1:2017, 1.
xpress_in_scope :- xpress_press(P), pack_value(P,"stroke_mm",S), pack_value(P,"closing_speed_mm_s",V), S > 6, V > 30.
pack_diag("press-iso16092",warning,"PRESS-SCOPE","ISO 16092-1:2017, 1 (TODO(verify))",P,"",
          "stroke or closing speed is below the ISO 16092-1 scope thresholds; check whether the Type-C standard applies")
  :- xpress_applies, xpress_press(P), not xpress_in_scope.

% ---------------------------------------------------------------- PRESS-1 hazard identification
% The crushing hazard between the closing tools must be identified for the tool area
% (ISO 16092-1:2017, clause 4 list of significant hazards; ISO 12100:2010, Annex B).
xpress_crush(H) :- xpress_tool_zone(Z), hazard_zone(H,Z), hazard_kind(H,crushing).
xpress_has_crush :- xpress_crush(_).

pack_check("press-iso16092","PRESS-1","ISO 16092-1:2017, 4 (TODO(verify))",
           "crushing at the closing tools is identified as a hazard of the tool area", pass)
  :- xpress_applies, xpress_has_crush.
pack_check("press-iso16092","PRESS-1","ISO 16092-1:2017, 4 (TODO(verify))",
           "crushing at the closing tools is identified as a hazard of the tool area", fail)
  :- xpress_applies, xpress_has_press, not xpress_has_crush.
pack_diag("press-iso16092",error,"PRESS-1","ISO 16092-1:2017, 4 (TODO(verify))",M,"",
          "no hazard of kind crushing is identified in the tool zone of the press")
  :- xpress_applies, xpress_has_press, not xpress_has_crush, machine(M).

% ---------------------------------------------------------------- PRESS-2 minimum PL for the tool area
% Safety functions protecting the tool area must achieve at least the PL the
% Type-C standard sets, even where the risk graph gives less.
% TODO(verify): level (PL d assumed) and clause in ISO 16092-1:2017 / -3:2017.
xpress_floor(d).
xpress_floor_rank(R) :- xpress_floor(F), pl_rank(F,R).
xpress_tool_sf(S) :- xpress_crush(H), sf_hazard(S,H).
xpress_any_tool_sf :- xpress_tool_sf(_).
xpress_pl_low(S,P) :- xpress_tool_sf(S), sf_pl(S,P), pl_rank(P,R), xpress_floor_rank(RF), R < RF.
xpress_plr_low(S,P) :- xpress_tool_sf(S), sf_plr(S,P), pl_rank(P,R), xpress_floor_rank(RF), R < RF.
xpress_any_pl_low :- xpress_pl_low(_,_).

pack_check("press-iso16092","PRESS-2","ISO 16092-1:2017 (TODO(verify) clause, PL d assumed)",
           "safety functions protecting the tool area achieve at least PL d", pass)
  :- xpress_applies, xpress_any_tool_sf, not xpress_any_pl_low.
pack_check("press-iso16092","PRESS-2","ISO 16092-1:2017 (TODO(verify) clause, PL d assumed)",
           "safety functions protecting the tool area achieve at least PL d", fail)
  :- xpress_applies, xpress_any_pl_low.
pack_diag("press-iso16092",error,"PRESS-2","ISO 16092-1:2017 (TODO(verify) clause, PL d assumed)",S,"",
          fmt("safety function protecting the tool area achieves PL {}; the Type-C minimum is PL d", P))
  :- xpress_applies, xpress_pl_low(S,P).
pack_diag("press-iso16092",info,"PRESS-2-PLR","ISO 16092-1:2017 (TODO(verify) clause, PL d assumed)",S,"",
          fmt("the risk graph gives PLr {}; the Type-C minimum PL d for the tool area applies instead", P))
  :- xpress_applies, xpress_plr_low(S,P).

% ---------------------------------------------------------------- PRESS-3 ESPE safety distance (ISO 13855)
% S = K * T + C for a perpendicular approach (ISO 13855:2010, 6.2; TODO(verify) clause):
%   detection capability d <= 40 mm: K = 2000 mm/s, C = 8 (d - 14) mm (not below 0);
%     S not below 100 mm; if S > 500 mm, recompute with K = 1600 mm/s, S not below 500 mm.
%   40 mm < d <= 70 mm: K = 1600 mm/s, C = 850 mm (TODO(verify)).
% Integer arithmetic in mm with T in ms: 2000 mm/s * T = 2 T; 1600 mm/s * T = 1.6 T,
% rounded up.
xpress_espe(E) :- pack_data("press-iso16092",espe,E).
xpress_d(E,D) :- xpress_espe(E), pack_value(E,"detection_capability_mm",D).
xpress_t(E,T) :- xpress_espe(E), pack_value(E,"stopping_performance_ms",T).
xpress_dist(E,X) :- xpress_espe(E), pack_value(E,"distance_mm",X).
xpress_espe_measure(E,M) :- xpress_espe(E), pack_value(E,"measure",M).

xpress_c(E,C) :- xpress_d(E,D), D <= 40, D >= 14, C = 8*(D-14).
xpress_c(E,0) :- xpress_d(E,D), D < 14.
xpress_s1(E,S) :- xpress_t(E,T), xpress_c(E,C), S = 2*T + C.
xpress_req(E,100) :- xpress_s1(E,S), S < 100.
xpress_req(E,S) :- xpress_s1(E,S), S >= 100, S <= 500.
xpress_s2(E,S2) :- xpress_s1(E,S), S > 500, xpress_t(E,T), xpress_c(E,C), S2 = (16*T + 9)/10 + C.
xpress_req(E,S2) :- xpress_s2(E,S2), S2 >= 500.
xpress_req(E,500) :- xpress_s2(E,S2), S2 < 500.
xpress_req(E,S) :- xpress_d(E,D), D > 40, D <= 70, xpress_t(E,T), S = (16*T + 9)/10 + 850.

xpress_too_close(E) :- xpress_dist(E,X), xpress_req(E,S), X < S.
xpress_any_too_close :- xpress_too_close(_).
xpress_has_espe :- xpress_espe(_).

pack_check("press-iso16092","PRESS-3","ISO 13855:2010, 6.2 (TODO(verify))",
           "light curtains are installed at least at the minimum distance S = K T + C", pass)
  :- xpress_has_espe, not xpress_any_too_close.
pack_check("press-iso16092","PRESS-3","ISO 13855:2010, 6.2 (TODO(verify))",
           "light curtains are installed at least at the minimum distance S = K T + C", fail)
  :- xpress_any_too_close.
pack_diag("press-iso16092",error,"PRESS-ESPE-DISTANCE","ISO 13855:2010, 6.2 (TODO(verify))",E,M,
          fmt("installed at {} mm; ISO 13855 requires at least {} mm for T = {} ms and d = {} mm", X, S, T, D))
  :- xpress_too_close(E), xpress_dist(E,X), xpress_req(E,S), xpress_t(E,T), xpress_d(E,D), xpress_espe_measure(E,M).
pack_diag("press-iso16092",error,"PRESS-ESPE-RESOLUTION","ISO 13855:2010, 6.2 (TODO(verify))",E,"",
          "detection capability above 70 mm is not supported by this pack (approach from above or reaching over must be assessed separately)")
  :- xpress_d(E,D), D > 70.
pack_diag("press-iso16092",error,"PRESS-ESPE-MEASURE","press-iso16092 pack contract",E,M,
          "the referenced measure must be an os:measure of kind protective_device")
  :- xpress_espe_measure(E,M), not measure_kind(M,protective_device).

% ---------------------------------------------------------------- PRESS-4 stopping performance is measured
% T must be determined by measurement on the press, and kept current
% (ISO 13855:2010, 5 / ISO 16092-1:2017, TODO(verify) clauses). The evidence
% rules of the core check that a released, intact, unexpired measurement
% report supports the ESPE measure.
pack_requires_evidence("press-iso16092",M,measurement,"ISO 13855:2010, 5; ISO 16092-1:2017 (TODO(verify))")
  :- xpress_espe_measure(_,M).

% ---------------------------------------------------------------- PRESS-5 gravity fall of the slide (hydraulic presses)
% Hydraulic presses need a mechanical restraint device that holds the slide
% during die change and maintenance (ISO 16092-3:2017, TODO(verify) clause).
xpress_hydraulic :- xpress_applies, characteristic(drive,"hydraulic").
xpress_restraint_ok :- xpress_restraint(M), measure(M), mitigates(M,H), xpress_crush(H), hazard_phase(H,P), xpress_slide_phase(P).
xpress_slide_phase(setting; maintenance).

pack_check("press-iso16092","PRESS-5","ISO 16092-3:2017 (TODO(verify))",
           "a mechanical restraint device protects against gravity fall of the slide during setting and maintenance", pass)
  :- xpress_hydraulic, xpress_restraint_ok.
pack_check("press-iso16092","PRESS-5","ISO 16092-3:2017 (TODO(verify))",
           "a mechanical restraint device protects against gravity fall of the slide during setting and maintenance", fail)
  :- xpress_hydraulic, xpress_has_press, not xpress_restraint_ok.
pack_diag("press-iso16092",error,"PRESS-5","ISO 16092-3:2017 (TODO(verify))",M,"",
          "the slide_restraint measure must mitigate a crushing hazard of the tool zone in the setting or maintenance phase")
  :- xpress_hydraulic, xpress_restraint(M), not xpress_restraint_ok.

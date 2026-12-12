% example-drill-pack · illustrative Type-C-style rules for drill presses
%
% Contract (docs/pack-contract.md):
%   * read the core input vocabulary (machine_type/1, hazard_kind/2, ...) and
%     core derived predicates (needs_reduction/1, risk/4, sf_verified/1, ...)
%   * read the Lean kernel results (hazard_plr/2, sf_plr/2, sf_pl/2, pl_rank/2)
%   * report ONLY through
%       pack_check(Pack, Id, Clause, Text, Status)        Status: pass | fail
%       pack_diag(Pack, Severity, Code, Clause, Subject, Related, Message)
%       pack_requires_evidence(Pack, Subject, Kind, Clause)  checked by the core
%   * prefix every helper predicate with the pack slug (here: xdrill_)
%   * no #script / #include / #external / #const / #show

xdrill_applies :- machine_type("drill_press").

% EX-DRILL-1: a spindle entanglement hazard must be safeguarded by a guard.
xdrill_guard(fixed_guard; interlocked_movable_guard; adjustable_guard).
xdrill_ent(H) :- hazard_kind(H,entanglement), hazard_zone(H,"spindle").
xdrill_guarded(H) :- xdrill_ent(H), mitigates(M,H), measure_kind(M,K), xdrill_guard(K).
xdrill_fail(1,H) :- xdrill_applies, xdrill_ent(H), not xdrill_guarded(H).
xdrill_any_fail(1) :- xdrill_fail(1,_).

pack_check("example-drill-pack","EX-DRILL-1","example-drill-pack §1 (illustrative)",
           "spindle entanglement hazards are safeguarded by a guard", pass)
  :- xdrill_applies, not xdrill_any_fail(1).
pack_check("example-drill-pack","EX-DRILL-1","example-drill-pack §1 (illustrative)",
           "spindle entanglement hazards are safeguarded by a guard", fail)
  :- xdrill_applies, xdrill_any_fail(1).
pack_diag("example-drill-pack",error,"EX-DRILL-1","example-drill-pack §1 (illustrative)",H,"",
          "drill press: entanglement at the spindle must be safeguarded by a guard (fixed, interlocked or adjustable)")
  :- xdrill_fail(1,H).

% EX-DRILL-2: the interlocked chuck guard function needs at least PL c
% (illustrative floor on top of the risk graph result). Uses the PLr the Lean
% kernel proved (sf_plr/2), compared via pl_rank/2.
xdrill_interlock_sf(S) :- xdrill_applies, sf_kind(S,guard_interlock), sf_hazard(S,H), hazard_zone(H,"spindle").
xdrill_weak(S) :- xdrill_interlock_sf(S), sf_plr(S,P), pl_rank(P,R), R < 2.
xdrill_has_interlock :- xdrill_interlock_sf(_).

pack_check("example-drill-pack","EX-DRILL-2","example-drill-pack §2 (illustrative)",
           "spindle guard interlock is designed for PLr >= c", pass)
  :- xdrill_has_interlock, not xdrill_weak(_).
pack_check("example-drill-pack","EX-DRILL-2","example-drill-pack §2 (illustrative)",
           "spindle guard interlock is designed for PLr >= c", fail)
  :- xdrill_weak(_).
pack_diag("example-drill-pack",error,"EX-DRILL-2","example-drill-pack §2 (illustrative)",S,"",
          "spindle guard interlock must not be designed below PL c")
  :- xdrill_weak(S).

% EX-DRILL-3: an interlocked movable guard is only complete with a function
% test report (illustrative Type-C-style evidence requirement). The core
% evidence rules check that a released, intact, unexpired test_report lists
% the measure under `supports`.
pack_requires_evidence("example-drill-pack",M,test_report,"example-drill-pack §3 (illustrative)")
  :- xdrill_applies, measure_kind(M,interlocked_movable_guard).

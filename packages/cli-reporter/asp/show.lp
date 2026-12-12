% open-safety · what the CLI reads back from the answer set.

% input vocabulary may legitimately be empty for a given machine
#defined machine/1. #defined machine_type/1. #defined characteristic/2. #defined feature/1.
#defined estop_exemption/0. #defined regulation/1. #defined standard/1. #defined pack/1.
#defined phase_considered/1. #defined zone/1.
#defined hazard/1. #defined hazard_group/2. #defined hazard_kind/2. #defined hazard_zone/2. #defined hazard_phase/2.
#defined est/6. #defined residual_accepted/1. #defined steps_1_2_impracticable/1.
#defined measure/1. #defined measure_step/2. #defined measure_kind/2. #defined mitigates/2. #defined measure_sf/2. #defined measure_ehsr/2.
#defined sf/1. #defined sf_kind/2. #defined sf_hazard/2. #defined sf_param/3.
#defined subsystem/2. #defined subsystem_role/2. #defined subsystem_device/2. #defined subsystem_declared/1. #defined supplier_doc/1.
#defined evidence/1. #defined evidence_addresses/2. #defined evidence_status/2. #defined evidence_kind/2. #defined evidence_supports/2.
#defined evidence_valid_until/2. #defined evidence_days_left/2. #defined evidence_file_missing/1. #defined evidence_checksum_mismatch/1.
#defined as_of/1. #defined edition/2. #defined measure_requires_evidence/2. #defined pack_requires_evidence/4.
#defined sf_verified/1. #defined sf_failed/1. #defined sf_param_declared/1.
#defined pl_rank/2. #defined hazard_plr/2. #defined sf_plr/2. #defined sf_pl/2.
#defined pack_diag/7. #defined pack_check/5. #defined pack_data/3. #defined pack_value/3.

#show diag/6.
#show pack_diag/7.
#show pack_check/5.
#show evidence_gap/6.
#show evidence_required/4.
#show evidence_usable/1.
#show evidence_valid/1.
#show risk/4.
#show needs_reduction/1.
#show in_scope/0.
#show annex_i/2.
#show route/3.
#show ehsr/2.
#show ehsr_applies/1.
#show ehsr_addressed/2.

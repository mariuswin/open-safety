% open-safety · Regulation (EU) 2023/1230 · reference data
%
% EU legislation is not subject to copyright restrictions on reuse
% (Commission Decision 2011/833/EU); titles below are nevertheless short
% paraphrases. Section numbers follow Annex III of Regulation (EU) 2023/1230
% (OJ L 165, 29.6.2023). TODO(verify): every entry against the OJ text
% before relying on it.

% ---- Annex III essential health and safety requirements (subset encoded in v0)
ehsr("1.1.2",   "Principles of safety integration").
ehsr("1.2.1",   "Safety and reliability of control systems").
ehsr("1.2.4.3", "Emergency stop").
ehsr("1.3.7",   "Risks related to moving parts").
ehsr("1.3.8",   "Choice of protection against risks arising from moving parts").
ehsr("1.4.1",   "Guards and protective devices: general requirements").
ehsr("1.4.2.1", "Fixed guards").
ehsr("1.4.2.2", "Interlocking movable guards").
ehsr("1.5.1",   "Electricity supply").
ehsr("1.7.2",   "Warning of residual risks").
ehsr("1.7.3",   "Marking of machinery and related products").
ehsr("1.7.4",   "Instructions").

% ---- Annex I categories (subset; item numbers deliberately not encoded yet)
% annex_i_entry(Slug, Part, Title)
annex_i_entry(safety_software_ai,          a, "Software ensuring safety functions, including AI systems").
annex_i_entry(self_evolving_ml_safety,     a, "Machinery embedding self-evolving (machine learning) systems that ensure safety functions").
annex_i_entry(logic_units_safety,          b, "Logic units to ensure safety functions").
annex_i_entry(person_detection_devices,    b, "Protective devices designed to detect the presence of persons").
annex_i_entry(circular_saws_woodworking,   b, "Circular saws for working wood and material with similar physical characteristics").
annex_i_entry(presses_cold_metal,          b, "Presses for the cold working of metals with manual loading and/or unloading").
annex_i_entry(vehicle_servicing_lifts,     b, "Vehicle servicing lifts").
annex_i_entry(lifting_persons,             b, "Devices for the lifting of persons or of persons and goods with a hazard of falling from a vertical height of more than three metres").

% Machine types that fall under an Annex I entry: annex_i_type(Slug, MachineTypeString).
% The sector pack that provides a machine type states this mapping itself
% (e.g. packs/press-iso16092 maps "press_cold_metal_manual" to presses_cold_metal);
% a pack can only add listings, never remove one. Entries without a pack yet:
annex_i_type(circular_saws_woodworking, "circular_saw_woodworking").
annex_i_type(vehicle_servicing_lifts, "vehicle_servicing_lift").

% Devices inside the machine that are themselves Annex I products when placed
% on the market separately.
annex_i_device(logic_units_safety, safety_logic_unit).
annex_i_device(person_detection_devices, espe).

% Devices that are safety components (Annex II, indicative list) — v0 subset.
safety_component_device(interlock_switch; estop_device; safety_logic_unit; espe).

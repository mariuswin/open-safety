% open-safety · evidence as code
%
% Evidence blocks (os:evidence) carry a file reference, its SHA-256, the
% issuer, a validity date and a status. The loader recomputes the checksum;
% this program decides which evidence is usable and whether every evidence
% requirement is met.
%
% Input:  evidence/1 evidence_kind/2 evidence_supports/2 evidence_status/2
%         evidence_valid_until/2 evidence_days_left/2 evidence_file_missing/1
%         evidence_checksum_mismatch/1 as_of/1 edition/2 sf/1
%         measure_requires_evidence/2 pack_requires_evidence/4 (from packs)
% Output: evidence_valid/1 evidence_usable/1 evidence_required/4
%         evidence_gap/6 and diag/6

% ---------------------------------------------------------------- state of each piece of evidence
evidence_expired(E) :- evidence_valid_until(E,D), as_of(T), D < T.
% intact: the file is in the project and its content is the one that was reviewed
evidence_intact(E) :- evidence(E), not evidence_file_missing(E), not evidence_checksum_mismatch(E).
% valid: intact and not expired (may still be a draft)
evidence_valid(E) :- evidence_intact(E), not evidence_expired(E).
% usable to satisfy a requirement: valid and released
evidence_usable(E) :- evidence_valid(E), evidence_status(E,released).

unusable_reason(E,file) :- evidence_file_missing(E).
unusable_reason(E,checksum) :- evidence_checksum_mismatch(E).
unusable_reason(E,expired) :- evidence_expired(E).
unusable_reason(E,draft) :- evidence(E), evidence_status(E,draft).

diag(error,"EVIDENCE-FILE","open-safety evidence integrity",E,"",
     "the evidence file referenced by ref does not exist in the machine project")
  :- evidence_file_missing(E).
diag(error,"EVIDENCE-CHECKSUM","open-safety evidence integrity",E,"",
     "the evidence file changed since it was recorded: its SHA-256 differs from sha256; review the file and update the checksum")
  :- evidence_checksum_mismatch(E).
diag(error,"EVIDENCE-EXPIRED","open-safety evidence validity",E,"",
     "the evidence is past its valid_until date (as of the evaluation date)")
  :- evidence_expired(E).
diag(warning,"EVIDENCE-EXPIRING","open-safety evidence validity",E,"",
     "the evidence expires within 90 days of the evaluation date")
  :- evidence_days_left(E,N), N >= 0, N < 90.

% ---------------------------------------------------------------- requirements
% evidence_required(Subject, Kind, Clause, Origin)

% Every safety function must be validated (ISO 13849-2); the report is evidence.
validation_clause("ISO 13849-1:2015, 8; ISO 13849-2:2012, 4") :- edition(iso13849_1,2015).
validation_clause("ISO 13849-1:2023, 10; ISO 13849-2:2012, 4") :- edition(iso13849_1,2023).
evidence_required(SF,validation_report,Cl,core) :- sf(SF), validation_clause(Cl).

% A measure can declare the evidence it is not complete without.
evidence_required(M,K,"open-safety model: requires_evidence",model) :- measure_requires_evidence(M,K).

% Sector packs (Type-C standards) state requirements with their clause.
evidence_required(S,K,Cl,pack(P)) :- pack_requires_evidence(P,S,K,Cl).

evidence_candidate(S,K,E) :- evidence_required(S,K,_,_), evidence_supports(E,S), evidence_kind(E,K).
evidence_satisfied(S,K) :- evidence_candidate(S,K,E), evidence_usable(E).

% evidence_gap(Subject, Kind, Clause, Origin, Reason, Evidence): Reason is
% missing (no evidence of that kind supports the subject) or the reason why a
% candidate cannot be used (file, checksum, expired, draft).
evidence_gap(S,K,Cl,O,missing,"") :- evidence_required(S,K,Cl,O), not evidence_candidate(S,K,_).
evidence_gap(S,K,Cl,O,R,E) :- evidence_required(S,K,Cl,O), not evidence_satisfied(S,K),
                              evidence_candidate(S,K,E), unusable_reason(E,R).

% open-safety · ISO 12100 engine · default risk estimation method
%
% ISO 12100:2010, 5.5.2 requires risk to be estimated from the elements of
% risk (severity of harm; probability of occurrence, itself a function of
% exposure, occurrence of the hazardous event and possibility of avoidance)
% but does not prescribe a scoring scheme. The additive index below is
% open-safety's own, deliberately simple, default method. It is METHOD data,
% not machine data: a machine project never edits this file. Alternative
% methods (e.g. from ISO/TR 14121-2-style matrices) can be added as packs.

sev_points(slight,1;  serious,2; fatal,3).
exp_points(rare,0;    frequent,1).
occ_points(low,0;     medium,1;  high,2).
avd_points(possible,0; impossible,1).

% score range 1..7
risk_level_of(S,low)    :- S = 1..3.
risk_level_of(S,medium) :- S = 4..5.
risk_level_of(S,high)   :- S = 6..7.

% ordinal ranks used to compare estimates
sev_rank(slight,1; serious,2; fatal,3).

import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export { compileFacts, dateInt, daysBetween, q, type FactOptions, type LeanFacts } from './facts.ts';

const here = dirname(fileURLToPath(import.meta.url));
/** Rule files of the ISO 12100 engine, in load order. */
export const ISO12100_RULES = [join(here, '..', 'asp', 'method.lp'), join(here, '..', 'asp', 'iso12100.lp')];
/** Evidence integrity, validity and requirement rules (engine-wide, not ISO 12100 specific). */
export const EVIDENCE_RULES = [join(here, '..', 'asp', 'evidence.lp')];

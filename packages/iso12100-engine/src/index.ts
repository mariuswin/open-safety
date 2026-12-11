import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export { compileFacts, q, type SfVerdict } from './facts.ts';

const here = dirname(fileURLToPath(import.meta.url));
/** Rule files of the ISO 12100 engine, in load order. */
export const ISO12100_RULES = [join(here, '..', 'asp', 'method.lp'), join(here, '..', 'asp', 'iso12100.lp')];

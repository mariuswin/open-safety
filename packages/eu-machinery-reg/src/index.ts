import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
/** Rule files for Regulation (EU) 2023/1230, in load order. */
export const EU_MACHINERY_RULES = [join(here, '..', 'asp', 'annexes.lp'), join(here, '..', 'asp', 'regulation.lp')];

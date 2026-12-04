/**
 * The whole job: timing belt, water pump and the oil side (oil pan, front sealing flange, oil pump,
 * oil-bath belt) on a VW Golf VII 1.6 TDI (EA288, CLHA).
 *
 * Decisions where the research differed or left room:
 * - Engine stays cold for the whole job (needed for the belt tension); the oil is drained cold too.
 * - Cam lock is 3359, high pressure pump pin is T10492.
 * - Crank, cam and pump are locked before the engine support and mount work.
 * - The oil side sits between the new water pump and the new idlers/belt; 3359 and T10492 stay in.
 * - Flange bolts 1–6 are tightened before the oil pan goes on; the four lower flange screws are four
 *   of the 18 oil pan screws.
 * - Fuel lines stay closed, so no priming is needed (explained in a knowledge check).
 * - Tensioner is the variant with locking pin T10265.
 * - Replacing the oil pump belt is preventive, not mandatory.
 */
import type { Procedure } from '../core/types';
import { BLOCKED_BY } from './blockedBy';
import { SOURCES } from './sources';
import { ACCESS_STEPS } from './steps/access';
import { ASSEMBLY_STEPS } from './steps/assembly';
import { OIL_STEPS } from './steps/oil';
import { PREPARE_STEPS } from './steps/prepare';
import { REMOVAL_STEPS } from './steps/removal';
import { TIMING_STEPS } from './steps/timing';
import { TOOLS } from './tools';

export const PROCEDURE: Procedure = {
  vehicle: {
    name: 'VW Golf VII 1.6 TDI',
    engine: 'EA288 · CLHA · 77 kW · Schaltgetriebe',
    note: 'Lernspiel, keine Reparaturanleitung. Prüfe immer den Motorkennbuchstaben. Die Angaben stammen teils aus dem Škoda-Octavia-Leitfaden für denselben Motor, von Teile- und Werkzeugherstellern und aus Zweitquellen. Vor echter Arbeit zählt der aktuelle VW-Reparaturleitfaden.',
  },
  phases: [
    { id: 'vorbereitung', title: 'Vorbereitung' },
    { id: 'ablassen', title: 'Unterbau & Ablassen' },
    { id: 'zugang', title: 'Zugang & Nebenantrieb' },
    { id: 'abstecken', title: 'OT & Motorlager' },
    { id: 'ausbau', title: 'Riemen & Wasserpumpe' },
    { id: 'oelAus', title: 'Ölseite: Ausbau' },
    { id: 'oelEin', title: 'Ölseite: Einbau' },
    { id: 'riemenNeu', title: 'Neuer Riemen' },
    { id: 'zusammenbau', title: 'Zusammenbau' },
    { id: 'abschluss', title: 'Befüllen & Abschluss' },
  ],
  steps: [...PREPARE_STEPS, ...ACCESS_STEPS, ...REMOVAL_STEPS, ...OIL_STEPS, ...TIMING_STEPS, ...ASSEMBLY_STEPS],
  tools: TOOLS,
  sources: SOURCES,
  blockedBy: BLOCKED_BY,
};

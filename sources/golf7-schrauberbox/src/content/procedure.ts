import type { Procedure } from '../core/types';
import { BLOCKED_BY } from './blockedBy';
import { SOURCES } from './sources';
import { ACCESS_STEPS } from './steps/access';
import { ASSEMBLY_STEPS } from './steps/assembly';
import { PREPARE_STEPS } from './steps/prepare';
import { REMOVAL_STEPS } from './steps/removal';
import { TIMING_STEPS } from './steps/timing';
import { TOOLS } from './tools';

// The accessory drive comes off for access. Its original belt goes back on.
const steps = [...PREPARE_STEPS, ...ACCESS_STEPS, ...REMOVAL_STEPS, ...TIMING_STEPS, ...ASSEMBLY_STEPS];

export const PROCEDURE: Procedure = {
  vehicle: {
    name: 'VW Golf VII 1.6 TDI',
    engine: 'EA288 · CLHA · 77 kW',
    note: 'Das Spiel zeigt einen Golf VII mit EA288, Schaltgetriebe und einer Spannrolle mit Absteckbohrung. Die Drehmomente im Spiel sind teilweise Beispielwerte. Prüfe für ein konkretes Fahrzeug die Herstellervorgaben anhand der Fahrgestellnummer.',
  },
  phases: [
    { id: 'vorbereitung', title: 'Vorbereitung' },
    { id: 'ablassen', title: 'Rad und Unterboden' },
    { id: 'zugang', title: 'Zugang & Nebenantrieb' },
    { id: 'abstecken', title: 'Oberen Totpunkt einstellen' },
    { id: 'ausbau', title: 'Riemen und Rollen ausbauen' },
    { id: 'riemenNeu', title: 'Neuer Riemen' },
    { id: 'zusammenbau', title: 'Zusammenbau' },
    { id: 'abschluss', title: 'Probelauf und Abschluss' },
  ],
  steps,
  resumeSteps: {
    check: 'check', secure: 'secure', wheelLoosen: 'wheelLoosen', wheelOff: 'wheelOff',
    coolantDrain: 'undertrayOff', oilDrain: 'room', oilFilter: 'room',
    room: 'room', sensors: 'sensors', auxBelt: 'auxBelt', damper: 'damper', tdc: 'tdc',
    mountOff: 'mountOff', sprockets: 'sprockets', relax: 'relax', beltOff: 'beltOff',
    waterPump: 'rollers', crankSprocketOff: 'rollers', sumpOff: 'rollers', flangeOff: 'rollers',
    oilPumpOff: 'rollers', clean: 'rollers', oilPumpOn: 'rollers', flangeOn: 'rollers',
    sumpOn: 'rollers', sumpTorque: 'rollers', sumpFinish: 'rollers', crankSprocketOn: 'rollers',
    rollers: 'rollers', beltOn: 'beltOn', tension: 'tension', preTorque: 'preTorque',
    turnCheck: 'turnCheck', finalTorque: 'finalTorque', finalCheck: 'finalCheck',
    mountOn: 'mountOn', coversDamper: 'coversDamper', auxOn: 'auxOn',
    wheelOn: 'wheelOn', bayOn: 'bayOn', topOn: 'topOn', fillCoolant: 'undertrayOn',
    fillOil: 'undertrayOn', firstStart: 'firstStart', leakCheck: 'handover', handover: 'handover',
  },
  tools: TOOLS,
  sources: SOURCES,
  blockedBy: BLOCKED_BY,
};

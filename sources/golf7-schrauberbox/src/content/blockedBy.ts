/**
 * Physical obstructions: `part: [blockers]` means every blocker has to be out of the way before the
 * part can come off – and, the other way round, the part has to be back before a blocker is refitted.
 *
 * Special tools only appear as blockers of the parts they sit in or on, which also means: the tool
 * cannot be set before that part is fitted. "Tool must be in before you loosen X" cannot be written
 * here; the task order guarantees it (see tests/content.test.ts).
 */
import type { PartId } from '../core/types';
import { numbered } from './helpers';

const each = (parts: PartId[], blockers: PartId[]): Record<PartId, PartId[]> =>
  Object.fromEntries(parts.map((p) => [p, blockers]));

const GEARBOX_BOLTS = numbered('bottom.gearboxBolt', 3);
const SUMP_BOLTS = numbered('bottom.sumpBolt', 18);
const FLANGE_BOLTS = numbered('bottom.flangeBolt', 6);
const PUMP_BOLTS = numbered('bottom.pumpBolt', 3);
const WHEEL_BOLTS = numbered('car.wheelBolt', 5);
const LINER_SCREWS = numbered('car.linerScrew', 6);
const DAMPER_BOLTS = numbered('timing.damperBolt', 4);
const LOWER_COVER_BOLTS = numbered('timing.lowerCoverBolt', 4);
const MOUNT_BOLTS = numbered('timing.mountBolt', 5);
const BRACKET_BOLTS = numbered('timing.bracketBolt', 3);
const PUMP_BOLTS_WATER = numbered('timing.waterPumpBolt', 3);
const COVER_CLIPS = numbered('timing.coverClip', 3);
const FILTER_SCREWS = ['car.fuelFilterBolt1', 'car.fuelFilterBolt2', 'car.fuelFilterNut'];

export const BLOCKED_BY: Record<PartId, PartId[]> = {
  // ---- engine bay -------------------------------------------------------------
  'car.batteryClamp': ['car.hood'],
  'car.engineCover': ['car.hood'],
  'car.coolantCap': ['car.hood'],
  'timing.oilFillCap': ['car.hood'],
  'car.washerNeck': ['car.hood'],
  ...each(FILTER_SCREWS, ['car.engineCover']),
  'car.fuelFilter': ['car.fuelLineB', ...FILTER_SCREWS],
  'car.coolantTank': ['car.engineCover', 'car.coolantTankPlug', 'car.fuelLineA'],
  'timing.g495': ['car.engineCover'],
  ...each(['timing.g505Plug', 'timing.g505Screw', 'timing.g505PipeScrew'], ['car.engineCover']),
  'timing.g505': ['timing.g505Plug', 'timing.g505Screw', 'timing.g505PipeScrew'],
  ...each(COVER_CLIPS, ['car.engineCover']),
  'timing.upperCover': ['car.engineCover', ...COVER_CLIPS, 'timing.g505', 'car.fuelFilter'],

  // ---- wheel arch and auxiliary drive -----------------------------------------
  'car.wheelFR': WHEEL_BOLTS,
  ...each(LINER_SCREWS, ['car.wheelFR']),
  'car.liner': ['car.wheelFR', ...LINER_SCREWS],
  'timing.auxBelt': ['car.liner', 'bottom.undertray'],
  ...each(DAMPER_BOLTS, ['timing.auxBelt']),
  'timing.damper': ['timing.auxBelt', ...DAMPER_BOLTS],
  ...each(numbered('timing.auxBracketBolt', 2), ['timing.auxBelt']),
  'timing.auxBracket': ['timing.auxBelt', ...numbered('timing.auxBracketBolt', 2)],
  ...each(LOWER_COVER_BOLTS, ['timing.damper']),
  'timing.lowerCover': ['timing.damper', 'timing.auxBracket', ...LOWER_COVER_BOLTS],

  // ---- engine mount -----------------------------------------------------------
  ...each(MOUNT_BOLTS, ['car.coolantTank']),
  'timing.engineMount': [...MOUNT_BOLTS, 'car.coolantTank', 'car.washerNeck'],
  ...each(BRACKET_BOLTS, ['timing.engineMount']),
  'timing.mountBracket': ['timing.engineMount', ...BRACKET_BOLTS],

  // ---- timing drive -----------------------------------------------------------
  'timing.belt': ['timing.upperCover', 'timing.lowerCover', 'timing.mountBracket'],
  'timing.tensionerNut': ['timing.belt'],
  'timing.tensioner': ['timing.belt', 'timing.tensionerNut'],
  'timing.lowerIdlerNut': ['timing.belt'],
  'timing.lowerIdler': ['timing.belt', 'timing.lowerIdlerNut'],
  'timing.upperIdlerBolt': ['timing.belt'],
  'timing.upperIdler': ['timing.belt', 'timing.upperIdlerBolt'],
  ...each(PUMP_BOLTS_WATER, ['timing.belt', 'car.coolantHose']),
  'timing.waterPump': ['timing.belt', 'timing.valvePlug', ...PUMP_BOLTS_WATER, 'car.coolantHose'],
  'timing.crankBolt': ['timing.belt', 'timing.crankLock'],
  'timing.crankSprocket': ['timing.belt', 'timing.crankBolt', 'timing.crankLock'],

  // ---- coolant and oil, underside ---------------------------------------------
  'bottom.undertray': numbered('bottom.undertrayScrew', 6),
  'car.coolantHoseClip': ['bottom.undertray'],
  'car.coolantHose': ['car.coolantHoseClip'],
  'bottom.drainPlug': ['bottom.undertray'],
  'bottom.filterDrainScrew': ['bottom.undertray'],
  'bottom.filterCap': ['bottom.undertray', 'bottom.filterDrainScrew'],
  'bottom.filterElement': ['bottom.filterCap'],
  'bottom.filterORing': ['bottom.filterCap'],

  // ---- oil pan, sealing flange, oil pump --------------------------------------
  'bottom.sensorPlug': ['bottom.undertray'],
  'bottom.sumpInsulation': ['bottom.undertray'],
  ...each(GEARBOX_BOLTS, ['bottom.undertray', 'bottom.sumpInsulation']),
  ...each(SUMP_BOLTS, ['bottom.undertray']),
  'bottom.sump': ['bottom.sensorPlug', 'bottom.sumpInsulation', ...GEARBOX_BOLTS, ...SUMP_BOLTS, 'bottom.drainPlug'],
  'bottom.baffle': ['bottom.sump'],
  ...each(FLANGE_BOLTS, ['timing.crankSprocket']),
  'bottom.frontFlange': [
    'timing.crankSprocket',
    'timing.crankLock',
    'timing.lowerCover',
    'bottom.sump',
    ...FLANGE_BOLTS,
  ],
  ...each(PUMP_BOLTS, ['bottom.sump', 'bottom.baffle']),
  'bottom.oilPump': [...PUMP_BOLTS, 'bottom.sump', 'bottom.baffle'],
  'bottom.dowelSleeves': ['bottom.oilPump'],
  'bottom.pumpGasket': ['bottom.oilPump'],
  'bottom.oilBelt': ['bottom.oilPump', 'bottom.frontFlange'],
  'bottom.residueBlock': ['bottom.sump', 'bottom.frontFlange'],
  'bottom.residueSump': ['bottom.sump'],
};

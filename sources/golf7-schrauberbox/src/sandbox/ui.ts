import type { CameraPreset } from '../core/types';
import type { FreeInfo } from './parts';
import type { Finish } from './finishOptions';

export type SandboxPreset = 'stock' | 'engine' | 'brakes' | 'timing' | 'strip';
export type FreeCamera = CameraPreset | 'rear' | 'side' | 'interior';

export interface FreeRow extends FreeInfo {
  id: string;
  removed: boolean; // open if a hinge
  before: string[]; // extra ids an assisted operation would handle first
  action: string; // e.g. 'Abnehmen', 'Einbauen', 'Öffnen'
}
export interface SlotView {
  plate: string;
  paint: string;
  altered: number;
  thumbnail: string;
}

export interface SandboxView {
  slots: (SlotView | null)[];
  rows: FreeRow[];
  selected: string | null;
  lift: 'down' | 'mid' | 'up';
  engine: boolean;
  xray: boolean;
  muted: boolean;
  busy: boolean;
  canUndo: boolean;
  canRedo: boolean;
  finish: Finish;
  photo: boolean;
  spin: boolean;
  camera: FreeCamera | null;
  presets: {id:SandboxPreset; title:string; detail:string}[];
  /** A short message on progress of multi-part actions. */
  progress: string | null;
  /** Reason engine is unavailable. */
  engineBlock: string | null;
}
export type SandboxCommand =
  | { type: 'select'; id: string | null; focus?: boolean }
  | { type: 'toggle' | 'assembly' | 'focus' | 'inspect'; id: string }
  | { type: 'lift'; to: SandboxView['lift'] }
  | { type: 'camera'; to: FreeCamera }
  | { type: 'preset'; id: SandboxPreset }
  | { type: 'park' | 'retrieve' | 'vacate'; index: number }
  | { type: 'finish'; finish: Finish }
  | { type: 'doors' | 'engine' | 'undo' | 'redo' | 'xray' | 'mute' | 'home' | 'reset' | 'photo' | 'capture' | 'spin' | 'rev' | 'crank' | 'cancel' | 'complete' };

import type { CreateSound, SoundId } from '../core/types';
import { Synth, type CueId } from './synth';

let shared: Synth | null = null;
const synth = (): Synth => (shared ??= new Synth());

export const createSound: CreateSound = () => {
  const s = synth();
  return {
    play: (id) => s.play(id),
    loop: (id, on) => s.loop(id, on),
    setMuted: (muted) => s.setMuted(muted),
    engineSpeed: (rpm) => s.engineSpeed(rpm),
  };
};

/** Feedback inside the minigames; shares context and mute state with the game sound. */
export function cue(id: SoundId | CueId): void {
  synth().play(id);
}

export { readMute } from './prefs';

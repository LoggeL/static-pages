/** Remembered mute preference, shared by the synth and the UI. */
const KEY = 'golf7.muted';

export function readMute(): boolean | null {
  try {
    const value = localStorage.getItem(KEY);
    return value === null ? null : value === '1';
  } catch {
    return null;
  }
}

export function writeMute(muted: boolean): void {
  try {
    localStorage.setItem(KEY, muted ? '1' : '0');
  } catch {
    // Storage may be blocked (private mode); the preference then only lasts for this visit.
  }
}

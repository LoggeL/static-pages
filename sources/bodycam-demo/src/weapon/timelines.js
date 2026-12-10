// Waffendaten und Choreografien (Zeiten aus der Vermessung, research/STYLE.md §7).
// pose: [t, [x,y,z], [pitch,yaw,roll]°] relativ zur Grundhaltung
// hand: [t, Ziel]  mag: [t, 'gun'|'hand'|'gone'|'drop']  nod: [t, Grad Kameraneigung]
export const SPECS = {
  rifle: {
    magSize: 30, spareMags: 4, rpm: 660, modes: ["auto", "semi"], spread: 0.09,
    damage: 55, penetration: 1.0,
    recoil: { pitch: 1.5, pitchRand: 0.7, yaw: 0.8, back: 0.03, roll: 1.6, camPitch: 0.55, camYaw: 0.45 },
    loud: 1,
  },
  pistol: {
    magSize: 17, spareMags: 3, rpm: 430, modes: ["semi"], spread: 0.32,
    damage: 36, penetration: 0.45,
    recoil: { pitch: 4.2, pitchRand: 1.0, yaw: 1.3, back: 0.022, roll: 2.4, camPitch: 0.5, camYaw: 0.4 },
    loud: 0.8,
  },
};

const Z = [0, 0, 0];

export const TIMELINES = {
  rifle: {
    reload: {
      duration: 3.7, commit: 2.67,
      pose: [[0, Z, Z], [0.42, [-0.075, 0.07, 0.045], [14, 16, -36]], [0.9, [-0.07, 0.055, 0.05], [10, 20, -46]],
        [1.28, [-0.066, 0.046, 0.054], [7, 21, -50]], [1.62, [-0.072, 0.062, 0.05], [12, 19, -42]],
        [1.9, [-0.07, 0.055, 0.05], [10, 20, -44]], [2.62, [-0.07, 0.065, 0.045], [13, 17, -35]],
        [2.75, [-0.065, 0.082, 0.045], [17, 15, -32]], [2.95, [-0.065, 0.065, 0.045], [12, 16, -30]], [3.62, Z, Z], [3.7, Z, Z]],
      hand: [[0, "fore"], [0.46, "mag"], [0.62, "mag"], [0.92, "magLow"], [1.3, "pouch"], [1.5, "pouch"], [2.2, "magLow"],
        [2.67, "mag"], [2.85, "mag"], [3.4, "fore"]],
      mag: [[0, "gun"], [0.56, "hand"], [1.3, "gone"], [1.5, "hand"], [2.67, "gun"]],
      sounds: [[0.05, "cloth"], [0.56, "mag_out"], [1.33, "mag_stow"], [2.67, "mag_in"], [3.55, "gear"]],
      nod: [[0, 0], [0.8, -3], [1.5, -5], [2.7, -2], [3.7, 0]],
    },
    reloadEmpty: {
      duration: 2.9, commit: 1.66,
      pose: [[0, Z, Z], [0.24, [-0.07, 0.085, 0.05], [18, 14, -42]], [0.9, [-0.07, 0.07, 0.05], [14, 18, -48]],
        [1.62, [-0.07, 0.07, 0.045], [14, 16, -36]], [1.75, [-0.065, 0.09, 0.045], [19, 14, -32]],
        [2.1, [-0.06, 0.065, 0.045], [10, 20, 18]], [2.55, [-0.06, 0.07, 0.045], [12, 18, 16]], [2.9, Z, Z]],
      hand: [[0, "fore"], [0.22, "mag"], [0.62, "pouch"], [1.12, "pouch"], [1.44, "magLow"], [1.66, "mag"], [1.9, "mag"],
        [2.42, "bolt"], [2.62, "bolt"], [2.9, "fore"]],
      mag: [[0, "gun"], [0.26, "drop"], [1.1, "hand"], [1.66, "gun"]],
      sounds: [[0.02, "cloth"], [0.26, "mag_out"], [0.7, "gear"], [1.66, "mag_in"], [2.55, "bolt_release"]],
      nod: [[0, 0], [0.45, -15], [0.95, -19], [1.55, -3], [2.9, 0]],
    },
    magCheck: {
      duration: 2.0,
      pose: [[0, Z, Z], [0.45, [-0.08, 0.09, 0.06], [20, 22, -52]], [1.35, [-0.08, 0.095, 0.065], [22, 22, -54]], [2.0, Z, Z]],
      hand: [[0, "fore"], [0.42, "mag"], [0.82, "magLow"], [1.22, "magLow"], [1.52, "mag"], [1.62, "mag"], [2.0, "fore"]],
      mag: [[0, "gun"], [0.46, "hand"], [1.55, "gun"]],
      sounds: [[0.46, "mag_out"], [1.55, "mag_in"]],
      nod: [[0, 0], [0.8, -7], [1.4, -7], [2.0, 0]],
    },
  },
  pistol: {
    reload: {
      duration: 2.35, commit: 1.66,
      pose: [[0, Z, Z], [0.28, [-0.05, 0.06, 0.04], [22, 12, -24]], [1.66, [-0.05, 0.06, 0.04], [22, 12, -22]],
        [1.8, [-0.05, 0.075, 0.04], [26, 12, -18]], [2.35, Z, Z]],
      hand: [[0, "fore"], [0.26, "mag"], [0.44, "magLow"], [0.8, "pouch"], [1.05, "pouch"], [1.44, "magLow"], [1.66, "mag"],
        [1.85, "mag"], [2.3, "fore"]],
      mag: [[0, "gun"], [0.3, "hand"], [0.8, "gone"], [1.0, "hand"], [1.66, "gun"]],
      sounds: [[0.3, "mag_out"], [0.8, "mag_stow"], [1.66, "mag_in"], [2.2, "gear"]],
      nod: [[0, 0], [0.7, -6], [1.4, -4], [2.35, 0]],
    },
    reloadEmpty: {
      duration: 2.1, commit: 1.36,
      pose: [[0, Z, Z], [0.2, [-0.05, 0.065, 0.04], [24, 12, -26]], [1.36, [-0.05, 0.06, 0.04], [22, 12, -22]],
        [1.5, [-0.05, 0.075, 0.04], [26, 12, -18]], [2.1, Z, Z]],
      hand: [[0, "fore"], [0.45, "pouch"], [0.8, "pouch"], [1.16, "magLow"], [1.36, "mag"], [1.5, "mag"], [1.72, "bolt"],
        [1.84, "bolt"], [2.1, "fore"]],
      mag: [[0, "gun"], [0.2, "drop"], [0.8, "hand"], [1.36, "gun"]],
      sounds: [[0.2, "mag_out"], [1.36, "mag_in"], [1.76, "slide_release"]],
      nod: [[0, 0], [0.4, -9], [1.0, -7], [2.1, 0]],
    },
    magCheck: {
      duration: 1.7,
      pose: [[0, Z, Z], [0.35, [-0.05, 0.07, 0.04], [24, 14, -34]], [1.15, [-0.05, 0.07, 0.04], [26, 14, -36]], [1.7, Z, Z]],
      hand: [[0, "fore"], [0.35, "mag"], [0.65, "magLow"], [1.0, "magLow"], [1.3, "mag"], [1.7, "fore"]],
      mag: [[0, "gun"], [0.38, "hand"], [1.32, "gun"]],
      sounds: [[0.38, "mag_out"], [1.32, "mag_in"]],
      nod: [[0, 0], [0.7, -5], [1.2, -5], [1.7, 0]],
    },
  },
};

// Schwierigkeitsstufen. Winkel in Radiant.
const DEG = Math.PI / 180;

export const DIFFICULTY = {
  normal: {
    reaction: 0.52, reactionVar: 0.18, // s vom Erkennen bis zum ersten Schuss (plus Anlegen)
    errStart: 6.5 * DEG, errMin: 2.9 * DEG, errTau: 1.8, // Streuung sinkt mit Sichtdauer
    freeMisses: 2, // so viele erste Schüsse eines Kontakts gehen sicher vorbei
    burst: [2, 4], pause: [0.45, 1.05],
    notice: 1.0, hearing: 1.0, aggression: 0.9,
    accurate: 2, // wie viele gleichzeitig "scharf" schießen
  },
  hard: {
    reaction: 0.34, reactionVar: 0.1,
    errStart: 5 * DEG, errMin: 1.4 * DEG, errTau: 1.1,
    freeMisses: 1,
    burst: [2, 5], pause: [0.28, 0.75],
    notice: 1.4, hearing: 1.25, aggression: 1.25,
    accurate: 3,
  },
};

// Schaden je Zone als Faktor auf den Rumpfwert, den die Engine übergibt.
export const ZONE_DAMAGE = { head: 3.5, torso: 1, arm: 0.55, leg: 0.65 };

export const ENEMY = {
  health: 100,
  radius: 0.28,
  magazine: 30,
  shotInterval: 0.1, // 600/min
  reloadTime: 2.7,
  walk: 1.15, search: 1.0, jog: 2.4, run: 3.9, strafe: 1.55, back: 1.45, crouch: 0.95,
};

// Farbvarianten der Uniform (linear, multipliziert die Texturen des Modells).
export const SKINS = [
  // Standard
  { mat_outfit: [0.200, 0.215, 0.135], mat_pants: [0.215, 0.175, 0.115], mat_gear: [0.255, 0.250, 0.175], mat_boots: [0.78, 0.70, 0.60] },
  // Dunkel
  { mat_outfit: [0.060, 0.062, 0.066], mat_pants: [0.110, 0.095, 0.070], mat_gear: [0.075, 0.075, 0.068], mat_boots: [0.36, 0.34, 0.32] },
  // Sand
  { mat_outfit: [0.360, 0.280, 0.170], mat_pants: [0.140, 0.150, 0.105], mat_gear: [0.400, 0.310, 0.180], mat_boots: [1.0, 0.90, 0.72] },
  // Graublau
  { mat_outfit: [0.150, 0.170, 0.195], mat_pants: [0.070, 0.072, 0.078], mat_gear: [0.120, 0.120, 0.105], mat_boots: [0.50, 0.45, 0.40] },
];

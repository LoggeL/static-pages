import type { Boss } from './bestiary'

// A victory, not just an intact refuge at the end of the wave, earns an echo.
// It occupies a single free slot. Only the active loadout is copied into a run.
export const echoes: Record<Boss, { name: string; desc: string }> = {
  bell: {
    name: 'Nachhall',
    desc: 'Jeder sechste besiegte Gegner lässt die Glocke erklingen. Sie stößt gewöhnliche Feinde in der Nähe zurück und betäubt sie für 1,5 s.',
  },
  widow: {
    name: 'Blutblüte',
    desc: 'Nach je zwölf besiegten Feinden heilt die Zuflucht um 1 Leben. Alle Zauberpausen verkürzen sich um 4 s.',
  },
  stag: {
    name: 'Raureif',
    desc: 'Sobald der erste Gegner die Wegmitte erreicht, frieren alle Feinde für 3,5 s ein. Bosse tauen nach 1,5 s auf. Einmal pro Welle.',
  },
  furnace: {
    name: 'Königsbrand',
    desc: 'Nach jedem Zauber trifft eine Flamme den Feind mit den meisten Lebenspunkten. Der Feuerschaden entspricht 16 % seines maximalen Lebens, bei Bossen 2 %.',
  },
  serpent: {
    name: 'Mondhaut',
    desc: 'Nach je zehn Elementreaktionen wehrt die Zuflucht den nächsten Durchbruch dieser Welle ab. Der Schutz ist nicht stapelbar. Die längste Zauberpause sinkt um 4 s.',
  },
  saint: {
    name: 'Heimkehr',
    desc: 'Beim ersten Lebensverlust jeder Welle stößt du alle Feinde ein Viertel des Weges zurück. Alle Zauber sind sofort bereit.',
  },
}

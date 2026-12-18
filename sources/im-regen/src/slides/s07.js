export default function (s) {
  const sitting = s.sitting ?? false;
  const proto = s.proto ?? 'window';
  const observations = {
    window: sitting
      ? 'Das Fenster liegt zu hoch. Lea sieht den Bus nicht mehr.'
      : 'Durch das Fenster sieht Lea den Bus. Und im Sitzen?',
    back: sitting
      ? 'Lea kann sitzen bleiben und sieht den Bus.'
      : 'Der Fahrplan hängt hinten. Lea hat freie Sicht.',
    roof: 'Trotz des breiteren Dachs verdeckt der Fahrplan den Bus.',
  };

  return {
    title: 'Sieht Lea den Bus?',
    kicker: 'Test im Modell',
    line: observations[proto],
    scene: 'test',
    options: [
      { label: 'Sitzend', active: sitting, patch: { sitting: true } },
      { label: 'Stehend', active: !sitting, patch: { sitting: false } },
      { label: 'Breiteres Dach', active: proto === 'roof', patch: { proto: 'roof' } },
      { label: 'Sichtfenster', active: proto === 'window', patch: { proto: 'window' } },
      { label: 'Fahrplan versetzen', active: proto === 'back', patch: { proto: 'back' } },
    ],
    notes: {
      role: 'Prototypentest',
      time: 75,
      say: 'Heben Sie bitte die Hand, wenn Sie den Bus sehen. Jetzt setzt sich Lea. Wer sieht ihn noch? Beim Sichtfenster macht die Augenhöhe den Unterschied. Wenn wir nur im Stehen getestet hätten, hätten wir das übersehen. Was könnten wir am Entwurf ändern, damit Lea auch auf der Bank sitzen bleiben kann?',
      do: 'Gewählten Entwurf erst stehend, dann sitzend zeigen. Den Wechsel am Sichtfenster wiederholen. Bei Stille den Fahrplan an die Rückwand versetzen und beide Höhen erneut prüfen. Das Modell zeigt nur die Sichtlinie an zwei Positionen.',
      handoff: 'Wie prüfen wir mit den Wartenden, ob sich diese Änderung im Alltag bewährt?',
      sources: ['fall', 'dt', 'hpi'],
    },
  };
}

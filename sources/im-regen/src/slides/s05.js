export default function (s) {
  const phases = [
    ['Verstehen', 'Lea und der Fahrdienst klären, wann Sichtkontakt zählt.'],
    ['Beobachten', 'Lea tritt vor. Was sieht sie von der Bank?'],
    ['Sichtweise', 'Lea möchte ihren Bus früh genug erkennen.'],
    ['Ideen', 'Was würden Sie am Wartehäuschen verändern?'],
    ['Prototyp', 'Ein Stück Karton steht im Modell für den Fahrplan.'],
    ['Testen', 'Sicht von der Bank versperrt? Zurück zu „Beobachten“.'],
  ];
  const phase = Number.isInteger(s.phase) && phases[s.phase] ? s.phase : 0;

  return {
    title: 'Wie sieht Lea den Bus und bleibt trocken?',
    kicker: 'Design Thinking',
    line: phases[phase][1],
    scene: 'method',
    options: phases.map(([label], index) => ({
      label,
      active: index === phase,
      patch: { phase: index },
    })),
    notes: {
      role: 'Design Thinking',
      time: 65,
      say: 'Hätten wir gleich gefragt, wie breit das Dach sein muss, hätten wir uns schon für einen Umbau entschieden. Mit Lea und dem Fahrdienst stellen wir die Frage anders. Wie sieht Lea den Bus und bleibt trocken? Im Design Thinking der HPI d-school können wir zwischen sechs Phasen wechseln. Stellen Sie sich vor, unser Entwurf funktioniert im Stehen. Dann setzt sich Lea hin und sieht wieder nichts. Wo würden Sie jetzt weitermachen?',
      do: 'Die Phasen bis zum Test anklicken. Eine Antwort abwarten. Bei Stille auf die Bank zeigen. Zurück auf „Beobachten“ klicken und die Sichtlinie im Sitzen besprechen. Auch ein Rücksprung zu den Ideen ist möglich.',
      handoff: 'Welche Idee würden Sie mit Lea als Erstes ausprobieren?',
      sources: ['hpi', 'dt', 'fall'],
    },
  };
}

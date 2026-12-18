export default function (s) {
  const questions = [
    { key: 'leading', label: 'Ein größeres Dach hilft, oder?', answer: '„Na ja, schaden würde es wohl nicht.“' },
    { key: 'open', label: 'Warum stehen Sie vorne?', answer: '„Ich will den Bus rechtzeitig sehen und dabei trocken bleiben.“' },
  ];
  const asked = questions.find(({ key }) => key === s.question);

  return {
    title: 'Was fragen Sie Lea?',
    kicker: 'Design Thinking',
    line: asked?.answer ?? 'Bis jetzt haben wir Lea nur beobachtet.',
    scene: 'interview',
    options: questions.map(({ key, label }) => ({
      label,
      active: key === s.question,
      patch: { question: key },
    })),
    notes: {
      role: 'Gespräch mit Lea',
      time: 65,
      say: 'Welche Frage würden Sie Lea stellen? Probieren wir beide aus. Wenn wir ein größeres Dach vorschlagen, erfahren wir, was Lea von unserer Idee hält. Fragen wir sie nach ihrem Platz, erzählt sie uns, worauf es ihr ankommt. Sie möchte den Bus rechtzeitig sehen und trocken bleiben. Hier zeigt sich Design-Thinking-Kompetenz. Wir beziehen Lea schon ein, wenn wir das Problem beschreiben.',
      do: 'Die gewählte Frage anklicken. Eine zweite Person liest Leas fiktive Antwort vor. Die andere Frage ausprobieren. Bei Stille mit dem Dach beginnen. Zum Schluss die offene Frage zeigen und die beiden Wünsche benennen lassen.',
      handoff: 'Wie würden Sie die Aufgabe gemeinsam mit Lea und dem Fahrdienst formulieren?',
      sources: ['dt', 'hpi', 'fall'],
    },
  };
}

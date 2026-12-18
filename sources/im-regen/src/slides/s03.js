export default function (s) {
  const outside = Boolean(s.outside);
  const hint = {
    wet: 'Ob die Bank nass ist, wissen wir noch immer nicht.',
    space: 'Wie viel Platz Lea braucht, wissen wir noch immer nicht.',
    view: 'Ihre Vermutung mit der freien Sicht klingt jetzt plausibel.',
  }[s.guess] ?? 'Jetzt haben wir eine mögliche Erklärung für Leas Verhalten.';

  return {
    title: outside ? 'Da ist der Bus!' : 'Sehen Sie den Bus?',
    kicker: 'Durch Leas Augen',
    line: outside
      ? 'Im Trockenen verdeckt der Fahrplan den Bus. Steht Lea deshalb hier?'
      : 'Gehen Sie einen Schritt nach vorn in den Regen.',
    scene: 'pov',
    options: [
      { label: 'Unterm Dach', active: !outside, patch: { outside: false } },
      { label: 'Im Regen', active: outside, patch: { outside: true } },
    ],
    notes: {
      role: 'Beobachtung',
      time: 45,
      say: `Stellen Sie sich unter das Dach und schauen Sie die Straße hinunter. Sehen Sie den Werksbus? Jetzt gehen wir einen Schritt vor. Da sind die Scheinwerfer. Einen Schritt zurück und sie verschwinden hinter dem Fahrplan. ${hint} Was wir selbst sehen können, ist der Unterschied zwischen den beiden Standorten. Warum Lea draußen wartet, kann sie uns selbst erzählen.`,
      do: 'Unter dem Dach beginnen. Nach der Frage kurz warten, dann „Im Regen“ wählen. Bei Stille auf die Scheinwerfer zeigen. Zu „Unterm Dach“ wechseln und zum Schluss noch einmal „Im Regen“ zeigen.',
      handoff: 'Wie fragen wir Lea, ohne ihr unsere Erklärung in den Mund zu legen?',
      sources: ['hpi', 'fall'],
    },
  };
}

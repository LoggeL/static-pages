export default function (s) {
  const guesses = [
    { key: 'wet', label: 'Nasse Sitzbank', followUp: 'Die Bank ist leer. Woran erkennen wir, ob sie nass ist?' },
    { key: 'view', label: 'Freie Sicht', followUp: 'Was könnte Lea von draußen besser sehen?' },
    { key: 'space', label: 'Zu wenig Platz', followUp: 'Lea ist allein. Wofür könnte ihr der Platz fehlen?' },
  ];
  const chosen = guesses.find(({ key }) => key === s.guess);

  return {
    title: 'Was vermuten Sie?',
    kicker: 'An der Haltestelle',
    line: chosen?.followUp ?? 'Die Bank ist frei. Lea wartet draußen im Regen.',
    scene: 'guess',
    options: guesses.map(({ key, label }) => ({
      label,
      active: key === s.guess,
      patch: { guess: key },
    })),
    notes: {
      role: 'Abstimmung',
      time: 50,
      say: 'Die Bank ist frei. Lea wartet draußen. So viel können wir sehen. Was bringt sie dazu? Zeigen Sie bitte gleichzeitig Ihren Tipp. Einen Finger für eine nasse Bank, zwei für den freien Blick auf die Straße, drei für zu wenig Platz. Wer mag uns sagen, welches Detail im Bild für die eigene Vermutung spricht?',
      do: 'Kurz warten, dann den häufigsten Tipp anklicken und die eingeblendete Frage aufgreifen. Bei Stille eine Vermutung als Beispiel wählen. Eine Beobachtung aus dem Publikum wiederholen und die Deutung ausdrücklich als Vermutung stehen lassen.',
      handoff: 'Stellen wir uns dorthin, wo Lea im Trockenen warten könnte.',
      sources: ['fall', 'hpi'],
    },
  };
}

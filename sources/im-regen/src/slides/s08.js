export default function (s) {
  const criteria = [
    { key: 'approval', label: 'Zustimmung', line: 'Lea kann den neuen Platz gut finden und den Bus trotzdem zu spät sehen.' },
    { key: 'sight', label: 'Bus rechtzeitig sehen', line: 'Wie viele erkennen den Bus rechtzeitig vom Trockenen aus, sitzend und stehend?' },
    { key: 'read', label: 'Fahrplan lesen', line: 'Der Plan muss lesbar bleiben. Sieht Lea von der Bank auch den Bus?' },
  ];
  const chosen = criteria.find(({ key }) => key === s.criterion);

  return {
    title: 'Woran messen wir den Erfolg?',
    kicker: 'Innovationskompetenz',
    line: chosen?.line ?? 'Für eine Spätschicht soll der Fahrplan an die Rückwand.',
    scene: 'pilot',
    options: criteria.map(({ key, label }) => ({
      label,
      active: key === s.criterion,
      patch: { criterion: key },
    })),
    notes: {
      role: 'Pilotversuch',
      time: 70,
      say: 'Für einen Abend könnte der Fahrdienst den Plan mit Klemmen an der Rückwand befestigen. Wie würden Sie entscheiden, ob er dort bleibt? Lea und der Fahrdienst legen gemeinsam fest, an welchem Punkt der Strecke die Wartenden den Bus spätestens erkennen müssen. Vor und nach dem Umhängen zählen sie, wie vielen das vom Trockenen aus gelingt, getrennt nach Sitzenden und Stehenden. Innovationskompetenz heißt hier, dass der Fahrdienst den Versuch ermöglicht und mit den Pendelnden auswertet. Was passiert, wenn der neue Platz für einige schlechter ist? Auch das darf bei einem Versuch herauskommen. Wir halten fest, für wen es hakt, und testen einen anderen Platz.',
      do: 'Nach der Frage per Handzeichen abstimmen lassen und die Wahl anklicken. Bei Stille mit „Zustimmung“ beginnen. Zu „Bus rechtzeitig sehen“ wechseln. Dann „Fahrplan lesen“ prüfen. Wenn eine Gruppe schlechter sieht oder den Plan nicht lesen kann, hängt der Fahrdienst ihn wieder zurück und testet mit den Betroffenen einen anderen Platz.',
      handoff: 'Welche dieser Handlungen kennen Sie aus Ihrem Arbeitsalltag bei RENOLIT?',
      sources: ['inno', 'fall'],
    },
  };
}

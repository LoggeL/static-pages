export default function (s) {
  const designs = [
    { key: 'roof', label: 'Breiteres Dach', detail: 'Das Dach ragt seitlich weiter hinaus.' },
    { key: 'window', label: 'Sichtfenster', detail: 'Im Stehen hat Lea den Glasstreifen genau auf Augenhöhe.' },
    { key: 'back', label: 'Fahrplan versetzen', detail: 'Der Fahrplan hängt jetzt an der Rückwand hinter der Bank.' },
  ];
  const chosen = designs.find(({ key }) => key === s.proto) ?? designs[1];

  return {
    title: 'Was bauen wir zuerst um?',
    kicker: 'Prototypen',
    line: chosen.detail,
    scene: 'design',
    options: designs.map(({ key, label }) => ({
      label,
      active: key === chosen.key,
      patch: { proto: key, sitting: false },
    })),
    notes: {
      role: 'Entwurf',
      time: 65,
      say: 'Lea möchte den Bus rechtzeitig sehen und dabei trocken bleiben. Was würden Sie am Häuschen ändern? Wir können das Dach seitlich verbreitern, ein Sichtfenster einsetzen oder den Fahrplan versetzen. Wählen Sie per Handzeichen einen Entwurf für den ersten Test. Was erwarten Sie, wenn Lea morgen wieder hier steht? Genau diese Vermutung können wir am Prototyp prüfen.',
      do: 'Jeden Entwurf kurz anklicken und die Änderung am Modell zeigen. Die Variante mit den meisten Stimmen auswählen und eine Vorhersage sammeln. Bei Stille das Sichtfenster wählen und fragen, was Lea dadurch sehen müsste.',
      handoff: 'Schauen wir jetzt durch Leas Augen, ob unsere Vermutung stimmt.',
      sources: ['hpi', 'dt', 'fall'],
    },
  };
}

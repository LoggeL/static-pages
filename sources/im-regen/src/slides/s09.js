export default function (s) {
  const examples = [
    {
      label: 'Lea fragen',
      title: 'Kundenorientierung',
      line: 'Im Design Thinking lassen wir uns von Lea zeigen, wo ihr die Sicht fehlt.',
    },
    {
      label: 'Plan umhängen',
      title: 'Veränderungsbereitschaft',
      line: 'Innovationskompetenz zeigt sich, wenn der Fahrdienst einen Versuch ermöglicht.',
    },
    {
      label: 'Wirkung prüfen',
      title: 'Ergebnisorientierung',
      line: 'Sieht Lea den Bus jetzt auch von der Bank aus rechtzeitig?',
    },
  ];
  const index = examples[s.transfer] ? s.transfer : 0;
  const { title, line } = examples[index];

  return {
    title,
    kicker: 'RENOLIT aus unserer Sicht',
    line,
    scene: 'transfer',
    options: examples.map(({ label }, transfer) => ({
      label,
      active: index === transfer,
      patch: { transfer },
    })),
    notes: {
      role: 'Kompetenztransfer',
      time: 55,
      say: 'Das ist unsere Zuordnung zum Kompetenzmodell von RENOLIT. Lea nutzt den Werksbus als interne Kundin. Mit Design Thinking klären wir gemeinsam mit ihr, was sie beim Warten braucht. Darin sehen wir Kundenorientierung. Innovationskompetenz kommt ins Spiel, wenn der Fahrdienst den gewohnten Platz des Plans infrage stellt und einen Versuch ermöglicht. Das passt für uns zur Veränderungsbereitschaft. Ergebnisorientierung zeigt sich an der Frage, ob Lea den Bus jetzt auch im Sitzen rechtzeitig sieht.',
      do: 'Die genannte Handlung auswählen und nach der passenden Kompetenz fragen. Bei Stille mit „Lea fragen“ beginnen. Dann die übrigen Handlungen zeigen und bei einer anderen Zuordnung nach einem Beispiel fragen.',
      handoff: 'Wo machen Menschen in Ihrem Arbeitsalltag so einen kleinen Umweg wie Lea?',
      sources: ['transfer', 'dt', 'inno', 'fall'],
    },
  };
}

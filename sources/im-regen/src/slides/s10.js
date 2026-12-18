export default function ({ closing = false }) {
  return {
    title: closing ? 'Lea wartet im Trockenen' : 'Wo macht Ihr Team einen Umweg?',
    kicker: closing ? 'Werksbus um 22:10 Uhr' : 'Ihr Arbeitsalltag',
    line: closing
      ? 'Wessen Umweg gehen Sie morgen einmal mit?'
      : 'Wer kennt ihn am besten? Was könnten Sie morgen gemeinsam ausprobieren?',
    scene: 'finale',
    options: closing ? [] : [
      { label: 'Bus ankommen lassen', active: false, patch: { closing: true } },
    ],
    notes: {
      role: 'Transfer und Schluss',
      time: 90,
      say: 'Denken Sie an die letzte Schicht oder den letzten Bürotag. Wann mussten Sie etwas zweimal machen? Vielleicht haben Sie dieselbe Auftragsnummer in zwei Listen eingetragen. Tauschen Sie sich kurz zu zweit aus. Wählen Sie einen solchen Umweg. Mit wem würden Sie ihn sich morgen ansehen? Was könnten Sie gemeinsam für einen Tag ändern, und woran würden Sie merken, ob es hilft?',
      do: '30 Sekunden zu zweit, dann ein Beispiel aus der Jury hören. Bei Stille die doppelte Eingabe aufgreifen und nach der Person fragen, die die zweite Liste braucht. „Bus ankommen lassen“ wählen. Kurz warten, bis der Bus hält.',
      handoff: 'Seit der Fahrplan an der Rückwand hängt, sieht Lea den Bus auch von der Bank aus.',
      sources: ['kurs', 'dt', 'inno', 'fall'],
    },
  };
}

"""Redaktionelle Noten. Die Zeitmarken sind Szenenschlüssel aus scenes.txt."""

rubric = ('Die Noten sind eine redaktionelle Einschätzung der im Video sichtbaren Leistung. '
          'Entscheidend sind die Aufgabe im Team, die Entscheidungen am Ball und das Verhalten ohne Ball. '
          'Die Skala reicht in halben Schritten von 1 (sehr gut) bis 6 (ungenügend). '
          'Wer ab der 78. Minute ins Spiel kam, bleibt wegen der kurzen Einsatzzeit ohne Note (o. N.).')

# Mannschaft, Rückennummer -> Note, Begründung, Beispielsequenzen
reviews = {
    ('H', 26): (3, 'Leitet den Ausgleich ein. Limperts Schuss kann er nur bremsen. Nach Bekers Freistoß sichert er den Ball im zweiten Anlauf.', [1468, 1724, 5198]),
    ('H', 3): (2.5, 'Hilft Maurer gegen Beker an der Grundlinie. Beim 1:2 kommt er mit Naainiaa am Pfosten an. Später rettet er gegen Samesch per Grätsche.', [1724, 2105, 5198]),
    ('H', 4): (2.5, 'Blockt Limpert am Fünfer und zweimal Dech. Sein Heber auf Mirschberger eröffnet spät noch eine Chance.', [2178, 3996, 4257, 6255]),
    ('H', 9): (3.5, 'Flankt nach dem Diagonalball zu weit. Per Doppelpass bringt er Gagliardi bis an den Fünfer.', [4413, 4448]),
    ('H', 10): (2, 'Bindet Samesch und spielt Artan im richtigen Moment frei. Stoppt im Rückwärtssprint Schlischka. Sein später Freistoß zwingt Mayer zur Parade.', [1475, 3833, 6501]),
    ('H', 13): (3.5, 'Gerät bei hohen Zuspielen gegen Gaschott in Bedrängnis. Kurz vor der Pause ist er vor dem eigenen Tor zurück und verhindert das 1:3.', [701, 1382, 2851]),
    ('H', 19): (4, 'Hilft Horchheim beim Seitenwechsel. Im direkten Duell mit Beker hat er Mühe. Zweimal kommt Obersülzen danach frei über außen.', [2168, 2638, 4696]),
    ('H', 21): (3, 'Kommt rechts hinter Gehrmann, doch ein zweiter Gegner blockt die Flanke. Auch links setzt er sich durch. Bei Schneiders Querpass fehlt ihm ein Schritt.', [2877, 4448, 6435]),
    ('H', 27): (2.5, 'Dech zieht ihm einmal davon. Später klärt er dessen Querpass am Fünfer. Rechts spielt er Schneider in den Lauf.', [4696, 5507, 6435]),
    ('H', 29): (3.5, 'Setzt sich früh gegen zwei Gegner durch, scheitert aber aus kurzer Distanz. Vor dem eigenen Strafraum verspringt ihm der Ball zu Naainiaa.', [599, 4081]),
    ('H', 36): (2, 'Erzwingt mit seinem Anlaufen Mayers Fehlpass vor Freeses Großchance. Beim 1:1 behauptet er sich gegen Samesch und trifft aus spitzem Winkel.', [599, 1475]),
    ('H', 8): (3.5, 'Bedrängt Limpert mit Gagliardi. Beim Angriff über Braun rückt er nach, kann den Abpraller am Fünfer aber nicht kontrollieren.', [5065, 6023]),
    ('H', 22): (2.5, 'Geht außen an Gehrmann vorbei und verfehlt den langen Pfosten knapp. Holt mit dem Rücken zum Tor den Freistoß für Voll heraus.', [4875, 5332, 6463]),
    ('H', 15): (None, 'Läuft bei Schneiders Querpass mit ein. Mayer ist vor ihm am Ball.', [6435]),
    ('H', 12): (None, 'Nimmt Fleischers Zuspiel mit dem Oberkörper mit und schießt aus der Drehung über die Latte.', [6255]),
    ('H', 16): (None, 'Spielt flach durch den Fünfer. Beim nächsten Versuch hält Gehrmann ihn außen.', [6435, 6601]),

    ('O', 1): (2, 'Bringt Freese mit einem Fehlpass ins Spiel, rettet dann im Spagat. Sichert weit vor dem Tor ab und lenkt Volls Freistoß um den Pfosten.', [599, 939, 6501]),
    ('O', 3): (3.5, 'Lässt Braun außen vorbei und verursacht gegen ihn den Freistoß für Voll. Gegen Schneider hält er danach die Innenseite und verhindert die Flanke.', [5332, 6463, 6601]),
    ('O', 4): (2, 'Klärt per Kopf vor Blaser. Als Braun und später Schneider im Strafraum zum Abschluss kommen, blockt er beide Male im letzten Moment.', [2066, 4875, 6231]),
    ('O', 9): (3, 'Setzt den frühen Abpraller direkt neben das Tor. Im eigenen Strafraum klärt er nach Müsels Kopfball und fängt eine Flanke vor Artan ab.', [189, 2066, 2372]),
    ('O', 10): (3, 'Spielt von links zweimal gefährlich quer. Als er selbst vor Hechler zum Zug kommt, verpasst er das 1:3 knapp.', [4696, 4994, 5507]),
    ('O', 18): (2.5, 'Zieht nach Bekers Drehung sofort ab und ermöglicht Naainiaas Siegtor. Klärt hinten vor Gagliardi und legt vorn für Samesch auf.', [1720, 1959, 2248]),
    ('O', 19): (3, 'Steht beim 1:1 allein gegen Voll und Artan. Schießt selbst über die Latte, bringt aber Bekers abgewehrten Freistoß gefährlich zurück vors Tor.', [1475, 2248, 5198]),
    ('O', 20): (1.5, 'Holt den Freistoß zum 0:1 heraus und köpft selbst ein. Am eigenen Tor kommt er Rheinheimer zuvor. Vor der Pause fehlt wenig zum zweiten Treffer.', [1382, 1413, 2003, 2851]),
    ('O', 22): (2, 'Schlägt den Freistoß vor dem 0:1. Dreht sich vor dem 1:2 aus der Umklammerung. Später schirmt er den Ball ab, bis Dech gestartet ist.', [1413, 1720, 4696]),
    ('O', 27): (2, 'Köpft am langen Pfosten knapp vorbei. Beim 1:2 läuft er schon vor Hechlers Abwehr los. Auch aus der Distanz beschäftigt er den Keeper.', [1549, 1724, 5796]),
    ('O', 47): (2.5, 'Findet Naainiaa am zweiten Pfosten. Sein Nachsetzen gegen Seibert und Hechler erzwingt einen Fehlpass. Beim Konter holt ihn Voll noch ein.', [1549, 1658, 3833]),
    ('O', 23): (None, 'Löst Schlischka in der Schlussphase ab. Der Wechsel ist an der Seitenlinie zu sehen.', [5985]),
    ('O', 2): (None, 'Kommt für Gaschott. In den letzten Minuten lassen sich ihm zu wenige Aktionen sicher zuordnen.', []),
    ('O', 5): (None, 'Ersetzt Naainiaa in der Nachspielzeit. Für eine Einzelbewertung bleibt zu wenig Zeit.', []),
}


def ratings_for(lineups, subs, byid):
    teams, lookup = {}, {}
    for club, _, _, starters in lineups:
        teams[club] = []
        squad = [(nr, name, None) for nr, name, _ in starters]
        squad.extend((nr, name, minute) for minute, side, nr, name, _ in subs if side == club)
        for nr, name, minute in squad:
            key = club, nr
            grade, reason, refs = reviews[key]
            assert key not in lookup and reason and set(refs) <= byid.keys(), key
            assert grade is None or (1 <= grade <= 6 and grade * 2 % 1 == 0 and len(set(refs)) >= 2), key
            mark = f'{grade:.1f}'.replace('.', ',') if grade is not None else 'o. N.'
            row = dict(nr=nr, name=name, minute=minute, grade=grade, mark=mark, reason=reason, refs=refs)
            teams[club].append(row)
            lookup[key] = row
    assert lookup.keys() == reviews.keys()
    return teams, lookup

/**
 * Every tool of the job. `icon` is the `d` attribute of a 24x24 stroke icon. Long `short` names carry
 * soft hyphens (\u00AD): that is where they may break under their icon in the tool dock.
 */
import type { KnownToolId } from '../core/manifest';
import type { ToolDef } from '../core/types';

type Def = Omit<ToolDef, 'id'>;

const DEFS: Record<KnownToolId, Def> = {
  hand: {
    name: 'Hand mit Handschuh',
    short: 'Hand',
    icon: 'M8 13V5.5a1.5 1.5 0 013 0V11M11 10V3.8a1.5 1.5 0 013 0V11M14 11V5.5a1.5 1.5 0 013 0V13M17 10a1.5 1.5 0 013 0v5a6 6 0 01-6 6h-2c-2.600 0-4-1-5.500-3L3.800 14.500a1.600 1.600 0 012.600-1.800L8 15',
    description: 'Abziehen, abclipsen, ausstecken, ansetzen und kontrollieren.',
  },
  ratchet: {
    name: 'Ratsche mit Nüssen',
    short: 'Ratsche',
    icon: 'M16 3a5 5 0 100 10 5 5 0 000-10zM14.500 6.500h3v3h-3zM12.500 11.500L3.500 20.500M3 18l3 3M5.500 15.500l3 3',
    description: 'Umschaltknarre mit Stecknüssen und Verlängerung zum Lösen und Beidrehen.',
  },
  torx: {
    name: 'Torx-Einsatz',
    short: 'Torx',
    icon: 'M12 3c2 0 2 3 3.200 3.700s4-.700 5 1-1.400 3-1.400 4.300 2.400 2.600 1.400 4.300-3.800.3-5 1S14 21 12 21s-2-3-3.200-3.700-4 .700-5-1 1.400-3 1.400-4.300-2.400-2.600-1.400-4.300 3.800-.300 5-1S10 3 12 3z',
    description: 'Innen- und Außen-Torx für Verkleidungen, Flansch und Pumpe. Größe je nach Schraube.',
  },
  xzn: {
    name: 'Vielzahn-Nuss (19 mm)',
    short: 'Vielzahn',
    icon: 'M12 3L13.810 5.240L16.500 4.210L16.950 7.050L19.790 7.500L18.760 10.190L21 12L18.760 13.810L19.790 16.500L16.950 16.950L16.500 19.790L13.810 18.760L12 21L10.190 18.760L7.500 19.790L7.050 16.950L4.210 16.500L5.240 13.810L3 12L5.240 10.190L4.210 7.500L7.050 7.050L7.500 4.210L10.190 5.240z',
    description: 'Zwölfzahn-Nuss für die Zentralschraube der Kurbelwelle.',
  },
  allen: {
    name: 'Langer Innensechskant',
    short: 'Inbus',
    code: 'T10058',
    icon: 'M5 3h4v12a1 1 0 001 1h11v4H10a5 5 0 01-5-5z',
    description: 'Langer Innensechskant für die drei Schrauben zwischen Ölwanne und Getriebe.',
  },
  spanner: {
    name: 'Ring-/Maulschlüssel',
    short: 'Schlüssel',
    icon: 'M6 14.500a3.500 3.500 0 100 7 3.500 3.500 0 000-7zM8.500 15.500l6-6M14.500 9.500a4.800 4.800 0 015-7l-2.800 2.800.500 2 2 .500 2.800-2.800a4.800 4.800 0 01-7 5',
    description: 'Für Spannarm, Geber, Klemmen und überall, wo keine Nuss hinpasst.',
  },
  impact: {
    name: 'Akku-Schlagschrauber',
    short: 'Schlag\u00ADschr.',
    icon: 'M3 5h11a3 3 0 013 3v1.500a3 3 0 01-3 3h-4L9 18H4.500L6 12.500H3zM3 15v6h8v-3H9M17 8.800h4M21 7v3.500M6.500 5v7.500',
    description: 'Löst bereits angelöste Radschrauben zügig. Nie zum Festziehen mit Vorgabe.',
  },
  torqueWrench: {
    name: 'Drehmomentschlüssel mit Winkelscheibe',
    short: 'Dreh\u00ADmoment',
    icon: 'M6 3a3.500 3.500 0 100 7 3.500 3.500 0 000-7zM8.500 9l7 7M15.500 13.500l6 6-2 2-6-6zM12.500 9a7 7 0 012.500-5.500M13 3.500h2.500V6',
    description: 'Zieht mit exaktem Moment an; die Winkelscheibe misst den anschließenden Drehwinkel.',
  },
  counterHold: {
    name: 'Gegenhalter für Riemenräder',
    short: 'Gegen\u00ADhalter',
    code: 'T10172 · T10051 · 3415',
    icon: 'M5 3a2 2 0 100 4 2 2 0 000-4zM19 3a2 2 0 100 4 2 2 0 000-4zM6.500 6.500L12 12l5.500-5.500M12 12v9M9.500 21h5M10 15h4',
    description: 'Hält Nockenwellen-, Pumpen- oder Kurbelwellenrad. Absteckwerkzeuge sind dafür tabu.',
  },
  crankSocket: {
    name: 'Kurbelwelle von Hand drehen',
    short: 'KW drehen',
    icon: 'M20 12a8 8 0 11-2.500-5.800M19 2v5h-5M12 8.500l3 1.750v3.500l-3 1.750-3-1.750v-3.500z',
    description: 'Dreht den Motor an der Zentralschraube – nur in Motordrehrichtung.',
  },
  lockSet: {
    name: 'Arretier- und Absteckwerkzeuge',
    short: 'Ab­stecken',
    code: 'T10490 · 3359 · T10492 · T10265 · T10060 A',
    icon: 'M8 3h8v4H8zM10.500 7v11l1.500 3 1.500-3V7M7 11h10M7 9.500v3M17 9.500v3',
    description: 'Kurbelwellenstopp, Nockenwellendorn, Pumpenstift und Stifte für beide Riemenspanner.',
  },
  tensionerKey: {
    name: 'Spannrollen-Schlüssel',
    short: 'Spann\u00ADschl.',
    code: 'T10264 / T10409',
    icon: 'M12 3a9 9 0 100 18 9 9 0 000-18zM14.500 7.500l2.600 1.500v3l-2.600 1.500-2.600-1.500V9zM6.500 11a5.500 5.500 0 005 6.500M9.500 15.500l2.200 2-2.200 1.800',
    description: 'Verdreht den Exzenter der Spannrolle (T10264 für die Ausführung mit Absteckstift).',
  },
  clampPliers: {
    name: 'Schlauchschellenzange',
    short: 'Schellen\u00ADz.',
    icon: 'M7.500 3h-2v3c3 1 5 3 6.500 6M16.500 3h2v3c-3 1-5 3-6.500 6M12 10.500a1.500 1.500 0 100 3 1.500 1.500 0 000-3zM11 13c-3 2.500-5 5-5 8M13 13c3 2.500 5 5 5 8',
    description: 'Drückt Federbandschellen an Kühlmittelschläuchen zusammen.',
  },
  scraper: {
    name: 'Schaber und Dichtungsentferner',
    short: 'Schaber',
    icon: 'M3.500 20.500l6-6M8 13l3 3M9.500 11.500L16 5l3 3-6.500 6.500M16 5l2-2 3 3-2 2M12 21h9',
    description: 'Flachschaber, Kunststoffbürste und chemischer Entferner für alte Dichtmittelreste.',
  },
  sealantGun: {
    name: 'Silikon-Dichtmittel',
    short: 'Dicht\u00ADmittel',
    icon: 'M3 4v11M3 7h11v6H3M14 8.500l7 1.500-7 1.500M5.500 13L4 21h3.500L9 13M10 13c0 3 1.500 4 4 4',
    description: 'Flüssigdichtung aus der Tube mit auf 2 bis 3 mm zugeschnittener Düse.',
  },
  assemblyTool: {
    name: 'Führungshülse für den Dichtflansch',
    short: 'Führungs\u00ADhülse',
    code: 'T10053 / T10053/1',
    icon: 'M3 5h7v14H3zM10 8h4v8h-4M22 12h-5M19.500 9l-3 3 3 3M5.500 5v14',
    description: 'Führt die Dichtlippe unbeschädigt auf den Kurbelwellenzapfen.',
  },
  funnel: {
    name: 'Einfülltrichter',
    short: 'Trichter',
    icon: 'M3 4h18l-7 9v6l-4 2v-8zM7 7.500h10',
    description: 'Für Kühlmittel und Motoröl, ohne zu kleckern.',
  },
  tester: {
    name: 'Diagnosetester',
    short: 'Tester',
    code: 'VAS-Diagnosesystem o. Ä.',
    icon: 'M3 4h18v13H3zM6 11h2.500L10 8l3 6 1.500-3H18M8 21h8M12 17v4',
    description: 'Liest den Fehlerspeicher und startet geführte Funktionen wie die Kühlsystem-Entlüftung.',
  },
};

export const TOOLS: ToolDef[] = (Object.keys(DEFS) as KnownToolId[]).map((id) => ({ id, ...DEFS[id] }));

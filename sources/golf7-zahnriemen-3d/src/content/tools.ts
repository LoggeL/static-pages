/**
 * Every tool of the job. `icon` is the `d` attribute of a 24x24 stroke icon. Long `short` names carry
 * soft hyphens (\u00AD): that is where they may break under their icon in the tool dock.
 */
import { TOOL_IDS, type KnownToolId } from '../core/manifest';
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
    description: 'Für die Verkleidungen und Befestigungsschrauben. Die Größe richtet sich nach dem Schraubenkopf.',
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
    description: 'Mit dem eingestellten Drehmoment anziehen. Die Winkelscheibe zeigt den anschließenden Drehwinkel.',
  },
  counterHold: {
    name: 'Gegenhalter für Riemenräder',
    short: 'Gegen\u00ADhalter',
    code: 'T10051A',
    icon: 'M5 3a2 2 0 100 4 2 2 0 000-4zM19 3a2 2 0 100 4 2 2 0 000-4zM6.500 6.500L12 12l5.500-5.500M12 12v9M9.500 21h5M10 15h4',
    description: 'Hält Nockenwellenrad und Hochdruckpumpenrad gegen. Die Absteckstifte dienen nur zum Positionieren.',
  },
  crankSocket: {
    name: 'Kurbelwelle von Hand drehen',
    short: 'KW drehen',
    icon: 'M20 12a8 8 0 11-2.500-5.800M19 2v5h-5M12 8.500l3 1.750v3.500l-3 1.750-3-1.750v-3.500z',
    description: 'Dreht die Kurbelwelle an der Zentralschraube in Motordrehrichtung.',
  },
  lockSet: {
    name: 'Arretier- und Absteckwerkzeuge',
    short: 'Ab­stecken',
    code: 'T10490 · 2 × T10492 · T10265 · T10060 A',
    icon: 'M8 3h8v4H8zM10.500 7v11l1.500 3 1.500-3V7M7 11h10M7 9.500v3M17 9.500v3',
    description: 'Kurbelwellenstopp, Nockenwellendorn, Pumpenstift und Stifte für beide Riemenspanner.',
  },
  tensionerKey: {
    name: 'Spannrollen-Schlüssel',
    short: 'Spann\u00ADschl.',
    code: 'T10264',
    icon: 'M12 3a9 9 0 100 18 9 9 0 000-18zM14.500 7.500l2.600 1.500v3l-2.600 1.500-2.600-1.500V9zM6.500 11a5.500 5.500 0 005 6.500M9.500 15.500l2.200 2-2.200 1.800',
    description: 'Verdreht den Exzenter der Spannrolle (T10264 für die Ausführung mit Absteckstift).',
  },
};

export const TOOLS: ToolDef[] = TOOL_IDS.map((id) => ({ id, ...DEFS[id] }));

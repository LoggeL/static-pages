import type { Procedure } from '../core/types';

export const SOURCES: Procedure['sources'] = [
  {
    id: 'conti65',
    title: 'Continental TI 65 · Spannrollenausführungen beim Riemensatz CT1168',
    url: 'https://kunden.stahlgruber.de/artbilder/webdata/ArtPDF/31/ti65_ct1168__tensioners__de_.pdf',
  },
  {
    id: 'gk',
    title: 'GK 980316 · Ergänzende Montagewerte am Beispiel Octavia 1.6 TDI CLHB, S. 1 und 2',
    url: 'https://media.carooline.com/media/0181_DOC/980316-DE_SERVICE.PDF',
  },
  {
    id: 'ina',
    title: 'Schaeffler REPXPERT · Riemenspannung am EA288 und Beweglichkeit der Riemenräder',
    url: 'https://www.techtips.ie/REPXPERT/potential-tensioner-problem-on-vw-audi-ea288-engine.pdf',
  },
  {
    id: 'vwSpec',
    title: 'Volkswagen of America · Golf Quick Reference Specification Book (2014), Rad und Radhausschale',
    url: 'https://static.nhtsa.gov/odi/tsbs/2016/MC-10122270-9999.pdf',
  },
  { id: 'own', title: 'Vereinfachter Werkstattablauf im Modell' },
];

export const GK_EXAMPLE = { label: 'Drehmomente im Modell', value: 'GK, Beispiel Octavia 1.6 TDI CLHB. Am Golf die fahrzeugspezifische Montageübersicht heranziehen.' };

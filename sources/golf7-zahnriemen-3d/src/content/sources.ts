/** Where the content comes from. No complete VW repair manual for the Golf was available. */
import type { Procedure } from '../core/types';

export const SOURCES: Procedure['sources'] = [
  {
    id: 'skodaRlf',
    title: 'Škoda-Reparaturleitfaden Octavia III 1.6/2.0 TDI CR (07/2014) – gleicher Motor, nicht der Golf-Leitfaden',
  },
  { id: 'ssp', title: 'VW Selbststudienprogramm 820433: Dieselmotoren-Familie EA288' },
  {
    id: 'vwSpec',
    title: 'Volkswagen of America: Quick Reference Specification Book Golf (01/2014)',
    url: 'https://static.nhtsa.gov/odi/tsbs/2016/MC-10122270-9999.pdf',
  },
  {
    id: 'vwAt',
    title: 'Volkswagen Österreich: Zahnriemen wechseln',
    url: 'https://www.volkswagen.at/service-zubehoer/volkswagen-original-teile/volkswagen-original-teile-sortiment/zahnriemen-wechseln',
  },
  {
    id: 'conti81',
    title: 'ContiTech TI81: Wechsel des Ölpumpen-Zahnriemens',
    url: 'https://cdn.autoteile-markt.de/tecdoc/0031/TI81_INFO_OIL_PUMP_DE.pdf',
  },
  {
    id: 'conti65',
    title: 'ContiTech TI65: Spannrollen-Ausführungen im Riemensatz CT1168',
    url: 'https://docs.teilehaber.de/0031/TI65%20CT1168_%20TENSIONERS%20(DE).PDF',
  },
  {
    id: 'conti73',
    title: 'ContiTech TI73: Geräusche am Zahnriementrieb',
    url: 'https://www.kmotorshop.com/document/tecdoc/31/TI73-CT1168_NOISES%20(DE).PDF',
  },
  {
    id: 'ina',
    title: 'Schaeffler Service-Info 530 0650 10/30: Spannrolle am EA288',
    url: 'https://www.techtips.ie/REPXPERT/potential-tensioner-problem-on-vw-audi-ea288-engine.pdf',
  },
  {
    id: 'repx',
    title: 'Schaeffler REPXPERT: Zahnriemenwechsel EA288 1.6/2.0 TDI',
    url: 'https://www.techtips.ie/REPXPERT/timing-belt-replacement---vag-16-and-20-liter-tdi-ea288',
  },
  {
    id: 'skf',
    title: 'SKF Technische Info: Riemensatz mit Wasserpumpe VKMC 01278',
    url: 'https://media.carooline.com/media/0050_DOC/PTI_VKMC_01278_81278_EN.PDF',
  },
  {
    id: 'gk',
    title: 'GK Montagehinweise zur Wasserpumpe (TI 980316)',
    url: 'https://media.carooline.com/media/0181_DOC/980316-DE_SERVICE.PDF',
  },
  {
    id: 'sealey',
    title: 'Sealey VS5170: Anleitung zum Motor-Einstellwerkzeug',
    url: 'https://www.sitebox.ltd.uk/docs/sealey/pdf/instructions/vs5170%20instructions%2020240220%20(8)_dfc1576672.pdf',
  },
  {
    id: 'laser',
    title: 'Laser Tools 6809: Anleitung zum Arretiersatz',
    url: 'https://www.lasertools.co.uk/items/pdf/products/6809_Instructions.pdf',
  },
  {
    id: 'pmm',
    title: 'PMM Fachartikel: Timing belt fitting tips – VW Golf',
    url: 'https://pmmonline.co.uk/technical/timing-belt-fitting-tips-vw-golf/',
  },
  { id: 'secondary', title: 'Zubehör-, Händler- und Forenangaben (nicht vom Hersteller bestätigt)' },
  { id: 'own', title: 'Eigene Folgerung für das Spiel – ausdrücklich keine Werksvorgabe' },
];

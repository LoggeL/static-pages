import type { LearningUnit, ModuleArea, ProgressState } from '../types/curriculum.ts';

export const DEFAULT_PRIMARY_STARTER_ID = '15-sp2-bindung-beziehung-erziehungsstile';

export const FEATURED_STARTER_UNIT_IDS = [
  '15-sp2-bindung-beziehung-erziehungsstile',
  '23-sp3-wahrnehmung-beobachtung-doku',
  '33-sp4-sprache-literacy',
  '39-sp5-kindesschutz-8a-schutzkonzepte',
] as const;

const AREA_SORT_ORDER: Record<ModuleArea, number> = {
  'sp-pflicht': 0,
  'sp-wahlpflicht': 1,
  fue: 2,
  grundlagen: 3,
};

export function isOrientationUnit(unit: Pick<LearningUnit, 'unitRole' | 'moduleCode' | 'moduleArea'>): boolean {
  return (
    unit.unitRole === 'orientation' ||
    unit.moduleCode === 'LEITLINIEN' ||
    unit.moduleArea === 'grundlagen'
  );
}

/**
 * Bestimmt die zentrale Einstiegs-Einheit für den 1-Klick-Start.
 * - Bei Rückkehr zu einer fachlichen Kerneinheit wird dort weitergelernt (`isResuming: true`).
 * - Bei frischem Profil ODER wenn `lastVisitedUnitId` auf eine Orientierungseinheit (01–03 / LEITLINIEN)
 *   zeigt, startet der Haupt-CTA direkt in der empfohlenen fachlichen Kerneinheit (Bindung & Beziehung),
 *   damit der Einstieg nicht auf Ausbildungsorganisation/Stundentafel verengt.
 */
export function getPrimaryStarterUnit(
  units: LearningUnit[],
  state: ProgressState
): { unit: LearningUnit | undefined; isResuming: boolean } {
  if (state.lastVisitedUnitId) {
    const visited = units.find((u) => u.id === state.lastVisitedUnitId);
    if (visited && !isOrientationUnit(visited)) {
      return { unit: visited, isResuming: true };
    }
  }

  const preferred = units.find((u) => u.id === DEFAULT_PRIMARY_STARTER_ID);
  if (preferred) {
    return { unit: preferred, isResuming: false };
  }

  const firstCore = units.find((u) => !isOrientationUnit(u));
  return { unit: firstCore ?? units[0], isResuming: false };
}

/**
 * Liefert kuratierte fachliche Einstiegseinheiten für den 1-Klick-Start auf der Startseite.
 */
export function getFeaturedStarterUnits(units: LearningUnit[]): LearningUnit[] {
  const byId = new Map(units.map((u) => [u.id, u]));
  const picked: LearningUnit[] = [];

  for (const id of FEATURED_STARTER_UNIT_IDS) {
    const match = byId.get(id);
    if (match && !isOrientationUnit(match)) {
      picked.push(match);
    }
  }

  if (picked.length < 4) {
    for (const unit of units) {
      if (!isOrientationUnit(unit) && !picked.some((p) => p.id === unit.id)) {
        picked.push(unit);
        if (picked.length === 4) break;
      }
    }
  }

  return picked;
}

/**
 * Ordnet Module so, dass die fachlichen Lernmodule (Sozialpädagogik Pflicht,
 * Wahlpflicht, Fachrichtungsübergreifend) im Lernpfad voranstehen und
 * Orientierungseinheiten separat nachschlagbar eingeordnet werden.
 */
export function getOrderedModulesForLearningPath<
  T extends { code: string; area: ModuleArea }
>(modules: T[]): { coreModules: T[]; orientationModules: T[] } {
  const coreModules = modules
    .filter((m) => m.area !== 'grundlagen' && m.code !== 'LEITLINIEN')
    .sort((a, b) => AREA_SORT_ORDER[a.area] - AREA_SORT_ORDER[b.area]);
  const orientationModules = modules.filter(
    (m) => m.area === 'grundlagen' || m.code === 'LEITLINIEN'
  );
  return { coreModules, orientationModules };
}

/**
 * Ordnet Lerneinheiten exakt entlang des visuellen Lernpfads (Kernmodule
 * S-SP-1..9 vor S-FÜ-1..4, Orientierungseinheiten LEITLINIEN am Ende; innerhalb
 * jedes Moduls aufsteigend nach Einheiten-Nummer).
 */
export function getOrderedUnitsForLearningPath<
  U extends Pick<LearningUnit, 'id' | 'number' | 'moduleCode' | 'moduleArea' | 'unitRole'>,
  M extends { code: string; area: ModuleArea }
>(
  units: U[],
  modules: M[]
): { coreUnits: U[]; orientationUnits: U[]; orderedUnits: U[] } {
  const { coreModules, orientationModules } = getOrderedModulesForLearningPath(modules);
  const byModule = new Map<string, U[]>();

  for (const unit of units) {
    const list = byModule.get(unit.moduleCode) ?? [];
    list.push(unit);
    byModule.set(unit.moduleCode, list);
  }

  const sortAsc = (list: U[]) => [...list].sort((a, b) => a.number - b.number);
  const seen = new Set<string>();

  const collectForModules = (mods: M[]): U[] => {
    const result: U[] = [];
    for (const mod of mods) {
      for (const unit of sortAsc(byModule.get(mod.code) ?? [])) {
        seen.add(unit.id);
        result.push(unit);
      }
    }
    return result;
  };

  const coreUnits = collectForModules(coreModules);
  const orientationUnits = collectForModules(orientationModules);

  for (const unit of sortAsc(units)) {
    if (seen.has(unit.id)) continue;
    if (isOrientationUnit(unit)) {
      orientationUnits.push(unit);
    } else {
      coreUnits.push(unit);
    }
  }

  return {
    coreUnits,
    orientationUnits,
    orderedUnits: [...coreUnits, ...orientationUnits],
  };
}

export function getSafeExternalUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function getSourceHostname(rawUrl: string): string {
  try {
    return new URL(rawUrl.trim()).hostname.replace(/^www\./, '');
  } catch {
    return rawUrl;
  }
}

export function getCurriculumReferenceLabel(
  unit: Pick<LearningUnit, 'curriculumRef' | 'moduleCode' | 'hoursRef' | 'pdfPages'>,
  moduleTitle?: string
): string {
  if (unit.curriculumRef && unit.curriculumRef.trim()) {
    return unit.curriculumRef.trim();
  }
  const modPart = moduleTitle ? `${unit.moduleCode} – ${moduleTitle}` : unit.moduleCode;
  return `${modPart} (${unit.hoursRef}, Lehrplan RLP 2024, ${unit.pdfPages})`;
}

export function buildUnitHashLink(unitId: string): string {
  return `#/einheit/${encodeURIComponent(unitId)}`;
}

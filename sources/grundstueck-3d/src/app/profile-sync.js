// Das Höhenprofil gehört zur angewählten Strecke oder Höhenmessung. Das Modul dafür kommt erst
// beim ersten Profil; den Sampler liefert die Ansicht, sonst das Bodenmodell.
import { $ } from '../ui/toast.js';
import { siteHidden } from './drawing.js';

export function createProfileSync({ store, measures, manager, ground, drawing, measure }) {
  const { state } = store;
  let profile = null, loading = null;

  const groundSampler = {
    kind: 'ground',
    title: 'Geländeprofil (Bodenmodell, 0,5-m-Raster)',
    sampleMany: async (points) => points.map(([x, z]) => { const r = ground.sample(x, z); return r.error ? null : r; }),
  };

  function wanted() {
    const view = manager.view;
    const it = measures.items.find((i) => i.id === state.selected);
    if (!view || !it || (it.type !== 'dist' && it.type !== 'height') || it.points.length < 2) return null;
    const [a, b] = it.points;
    if (Math.hypot(b[0] - a[0], b[2] - a[2]) * measures.k < 0.5) return null;
    const isolated = siteHidden(state, view);
    const onHouse = it.src.every((s) => s === 'h');
    // Punkte nur am Haus (auch aus dem Grundriss): ein Gelände- oder Dachprofil darunter sagt nichts aus.
    // Ausnahme: der Scan mit „Nur Haus“ liefert ein Profil am Hausmodell selbst.
    const house = isolated ? view.houseSampler : null;
    if (onHouse ? !house : isolated) return null;
    if (measure.blocked() || state.profileClosed === it.id) return null;
    return { it, sampler: house || view.sampler || groundSampler };
  }

  async function load() {
    const { HeightProfile } = await import('../ui/profile.js');
    profile = new HeightProfile({
      card: $('profile'), svg: $('profile-svg'), info: $('profile-info'), title: $('profile-title'),
      onMarker: (p) => { if (state.marker !== p) { store.set({ marker: p }); drawing.dirty(); } },
    });
  }

  // force: dieselbe Messung neu abtasten (andere Ansicht oder Stufe)
  function sync(force = false) {
    if (!profile) {
      if (!wanted()) return;
      loading ??= load().then(() => sync(), (err) => { loading = null; console.error('Höhenprofil nicht geladen:', err); });
      return;
    }
    if (force) profile.key = null;
    const want = wanted();
    if (want) profile.show(want.it, measures.k, want.sampler);
    else profile.hide();
  }

  $('profile-close').addEventListener('click', () => {
    store.set({ profileClosed: state.selected });
    sync();
  });
  return { sync };
}

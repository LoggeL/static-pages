import { sprite } from './data.js';
const urls = {},
  pics = {};
export function url(key) {
  if (urls[key]) return urls[key];
  if (!ART[key]) throw Error('Fehlendes Bild ' + key);
  // The bundler replaces this flag. In web builds the atlas contains content-hashed URLs.
  if (import.meta.FABELHAIN_WEB) return ART[key];
  const encoded = atob(ART[key]),
    arr = new Uint8Array(encoded.length);
  for (let i = 0; i < encoded.length; i++) arr[i] = encoded.charCodeAt(i);
  return (urls[key] = URL.createObjectURL(new Blob([arr], { type: 'image/webp' })));
}
export function picture(key) {
  if (!pics[key]) {
    const pic = new Image();
    pic.src = url(key);
    pics[key] = pic;
  }
  return pics[key];
}
export const art = (id, star = 1) => url(sprite(id, star));
export const pic = (id, star = 1) => picture(sprite(id, star));
export function preload(keys) {
  return Promise.all(
    [...new Set(keys)].map((k) =>
      picture(k)
        .decode()
        .catch(() => {})
    )
  );
}
export const img = (id, star = 1, cls = '') =>
  `<img draggable="false" class="${cls}" src="${art(id, star)}" alt="">`;
export const relicImg = (id) => `<img draggable="false" class="relic-img" src="${url('r' + id)}" alt="">`;
export const $ = (id) => document.getElementById(id);
export const clamp = (n, a, b) => Math.max(a, Math.min(n, b));

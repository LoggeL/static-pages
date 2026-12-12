import * as THREE from 'three';
import { resolveAssetUrl } from './url';

/**
 * One linear sample at world.xz / mapSize + 0.5. R is contact occlusion and G
 * is the terrain height / 127.5 wherever R contributes. The first row is north.
 * The neutral pixel keeps the same shader usable before or without the bake.
 */
export function createGroundOcclusion(): THREE.Texture {
  const pixel = document.createElement('canvas');
  pixel.width = pixel.height = 1;
  const texture = new THREE.Texture(pixel);
  texture.name = 'KindenheimGroundOcclusion';
  texture.colorSpace = THREE.NoColorSpace;
  texture.flipY = false;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;

  if (import.meta.env.PROD) {
    const url = resolveAssetUrl('assets/terrain-fast/occlusion.webp');
    void fetch(url, { priority: 'low' }).then(async (response) => {
      if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
      const bitmap = await createImageBitmap(await response.blob(), {
        colorSpaceConversion: 'none', premultiplyAlpha: 'none',
      });
      // WebGL immutable storage must be recreated when dimensions change.
      texture.dispose();
      texture.image = bitmap;
      texture.needsUpdate = true;
    }).catch((error) => console.warn('[terrain] Optional ground occlusion unavailable', error));
  }
  return texture;
}

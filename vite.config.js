import { readFile } from "node:fs/promises";
import { defineConfig } from "vite";
import projects from "./projects.json";
import { catalog, renderGallery } from "./gallery/render.js";

const entries = catalog(projects);
const thumbnails = new Map();

export default defineConfig({
  base: "./",
  plugins: [{
    name: "static-gallery",
    // Development uses the originals. The build only ships thumbnail-sized images.
    async renderStart() {
      const { default: sharp } = await import("sharp");
      await Promise.all(entries.map(async ({ slug, preview }) => {
        if (!preview) return;
        const svg = preview.endsWith(".svg");
        const source = svg ? await readFile(preview) : await sharp(preview).rotate()
          .resize({ width: 800, withoutEnlargement: true })
          .webp({ quality: 82, smartSubsample: true }).toBuffer();
        const name = `${slug}.${svg ? "svg" : "webp"}`;
        const id = this.emitFile({ type: "asset", name, source });
        thumbnails.set(slug, `./${this.getFileName(id)}`);
      }));
    },
    transformIndexHtml: {
      order: "post",
      handler(html, { path, bundle }) {
        if (path !== "/index.html") return html;
        const cards = bundle
          ? entries.map(entry => ({ ...entry, preview: thumbnails.get(entry.slug) }))
          : catalog(projects);
        return renderGallery(html, cards);
      },
    },
  }],
  build: {
    outDir: "docs",
    emptyOutDir: true,
  },
});

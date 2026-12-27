import { existsSync, readdirSync } from "node:fs";

const types = new Map([
  ["Spiele", "gamepad"], ["3D", "cube"], ["Tools", "tools"],
  ["Wissen", "book"], ["Webdesign", "browser"], ["Storys", "stories"],
]);

const escape = (text) => text.replaceAll("&", "&amp;").replaceAll('"', "&quot;")
  .replaceAll("<", "&lt;").replaceAll(">", "&gt;");

function icon(name) {
  return `<svg class="icon" aria-hidden="true"><use href="#${name}"/></svg>`;
}

function category(label) {
  const name = types.get(label) ?? "spark";
  return `<span class="category ${name}">${icon(name)}${escape(label)}</span>`;
}

function validate({ slug, title, description, categories, url }, slugs) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug ?? "") || slugs.has(slug)) {
    throw new Error(`Invalid or duplicate project slug: ${slug}`);
  }
  slugs.add(slug);
  if (!title?.trim() || !description?.trim() || !Array.isArray(categories) || !categories.length ||
      !categories.every(label => label.trim() && !label.includes("|"))) {
    throw new Error(`Missing title, description or categories for ${slug}`);
  }
  if (url ? new URL(url).protocol !== "https:" : !existsSync(`public/${slug}/index.html`)) {
    throw new Error(`Expected public/${slug}/index.html or an HTTPS project URL`);
  }
}

// Never list a public directory automatically. Some pages are intentionally unlisted.
export function catalog(projects) {
  const slugs = new Set();
  const files = new Set(readdirSync("previews"));
  return projects.map(project => {
    validate(project, slugs);
    const file = ["webp", "svg", "jpg", "jpeg", "png", "avif"]
      .map(ext => `${project.slug}.${ext}`).find(name => files.has(name));
    return { ...project, preview: file && `./previews/${file}` };
  });
}

function renderProject(project, rank, isFirstRow) {
  const { slug, categories, url, preview } = project;
  const title = escape(project.title);
  const related = categories.length > 1
    ? `<span class="related">· ${escape(categories.slice(1).join(" · "))}</span>` : "";
  const number = String(rank).padStart(3, "0");
  const image = preview
    ? `<img src="${escape(preview)}" alt="" ${isFirstRow ? "" : 'loading="lazy" '}decoding="async" />`
    : `<span class="placeholder" aria-hidden="true">${icon(types.get(categories[0]) ?? "spark")}</span>`;

  return `<li class="project" data-slug="${slug}" data-categories="${escape(categories.join("|"))}" data-tags="${escape(project.tags ?? "")}">
          <div class="project-body">
            <div class="cover">${image}</div>
            <div class="project-copy">
              <div class="meta">${category(categories[0])}${related}<span class="serial">#${number}</span></div>
              <h3><a class="project-link" href="${escape(url || `./${slug}/`)}" aria-describedby="desc-${slug}">${title}</a></h3>
              <p id="desc-${slug}">${escape(project.description)}</p>
            </div>
          </div>
          <button type="button" class="save interactive" aria-label="Favorit: ${title}" aria-pressed="false">${icon("heart")}</button>
        </li>`;
}

export function renderGallery(html, projects) {
  const cards = projects.map((project, index) => renderProject(project, projects.length - index, index < 4));
  const labels = new Set(projects.flatMap(p => p.categories));
  const order = [...new Set([...types.keys(), ...labels])].filter(label => labels.has(label));
  const filters = order.map(label =>
    `<button type="button" data-category="${escape(label)}" aria-pressed="false">${category(label)}</button>`);
  return html.replace("<!-- project-count -->", String(cards.length))
    .replace("<!-- category-buttons -->", () => filters.join("\n            "))
    .replace("<!-- project-list -->", () => cards.join("\n        "));
}

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { catalog, renderGallery } from "./render.js";

const template = readFileSync("index.html", "utf8");
const projects = JSON.parse(readFileSync("projects.json", "utf8"));
const sample = {
  slug: "demo-without-artwork",
  title: "Test <A> & B",
  description: 'A "small" experiment',
  url: "https://example.org/demo/",
  categories: ["Experiment"],
};

test("the index includes each listed project exactly once in publication order", () => {
  const html = renderGallery(template, catalog(projects));
  const links = Array.from(html.matchAll(/class="project-link" href="([^"]+)"/g), m => m[1]);
  assert.deepEqual(links, projects.map(p => p.url ?? `./${p.slug}/`));
  assert.equal(new Set(links).size, links.length);
  for (const [, href] of html.matchAll(/<a class="spot [^"]+" href="([^"]+)"/g)) {
    assert.ok(links.includes(href), `Hero links to an unknown project: ${href}`);
  }
});

test("adding a project updates counts and filters and needs no thumbnail or tags", () => {
  const html = renderGallery(template, catalog([sample, projects[0]]));
  assert.match(html, /class="count">2</);
  assert.match(html, /data-category="Experiment"/);
  assert.match(html, /class="placeholder"/);
  assert.match(html, /#002[\s\S]*Test &lt;A&gt; &amp; B[\s\S]*#001/);
  assert.match(html, /A &quot;small&quot; experiment/);
  assert.equal((html.match(/class="project-link"/g) ?? []).length, 2);
});

test("reject duplicate identifiers, missing local pages and invalid links", () => {
  assert.throws(() => catalog([sample, sample]), /duplicate/);
  assert.throws(() => catalog([{ ...sample, url: undefined }]), /index.html/);
  assert.throws(() => catalog([{ ...sample, url: "javascript:void(0)" }]), /HTTPS/);
  assert.throws(() => catalog([{ ...sample, slug: "../bad" }]), /slug/);
});

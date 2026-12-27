import { mountWorld } from "./world.js";

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const list = $("#projects");
const search = $("#query");
const favoritesButton = $(".favorites");
const filters = $$("[data-category]");
const dialog = $("dialog");
const url = new URL(location.href);
const savedKey = "static-pages:favorites";
const viewKey = "static-pages:view";
const views = $$("[data-view]");

// Keep the gallery usable even when the browser blocks storage.
function read(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Session only. */ }
}

function normalize(text) {
  return text.toLowerCase().replaceAll("ß", "ss").normalize("NFD")
    .replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

const projects = $$(".project").map(card => {
  const {slug, categories, tags} = card.dataset;
  return {
    slug, card, save: card.querySelector(".save"),
    categories: categories.split("|"),
    text: normalize([slug, categories, tags, card.textContent].join(" ")),
  };
});

function readFavorites() {
  const ids = read(savedKey);
  if (!Array.isArray(ids)) return new Set();
  return new Set(projects.filter(p => ids.includes(p.slug)).map(p => p.slug));
}

let deck = [];
let last;
let favorites = readFavorites();
let favoritesOnly = url.searchParams.has("favoriten");
let category = filters.find(btn => btn.dataset.category === url.searchParams.get("kategorie"))?.dataset.category || "";
search.value = url.searchParams.get("q") || "";

function updateURL() {
  const params = url.searchParams;
  for (const [key, value] of [["q", search.value.trim()], ["kategorie", category], ["favoriten", favoritesOnly && "1"]]) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
  url.hash = location.hash;
  if (location.href !== url.href) history.replaceState(history.state, "", url);
}

function press(button, active) {
  button.setAttribute("aria-pressed", String(active));
}

function render() {
  deck = [];
  const words = normalize(search.value).split(" ");
  let visible = 0;
  for (const {slug, card, save, categories, text} of projects) {
    const saved = favorites.has(slug);
    press(save, saved);
    save.title = saved ? "Aus Favoriten entfernen" : "Als Favorit speichern";
    card.hidden = (favoritesOnly && !saved) || (category && !categories.includes(category))
      || !words.every(word => text.includes(word));
    if (!card.hidden) visible++;
  }

  for (const button of filters) press(button, button.dataset.category === category);
  press(favoritesButton, favoritesOnly);
  $(".favorite-count").hidden = !favorites.size;
  $(".favorite-count").textContent = favorites.size;
  $("#collection-title span").textContent = favoritesOnly ? "Favoriten" : "Projekte";
  $(".count").textContent = visible;
  $(".show-all").hidden = !favoritesOnly || !visible;
  $(".clear").hidden = !search.value;
  $(".search kbd").hidden = !!search.value;
  $("[role=status]").textContent = `${visible} ${visible === 1 ? "Projekt" : "Projekte"}`;
  $(".empty").hidden = visible > 0;
  if (!visible) {
    const firstSave = favoritesOnly && !favorites.size;
    $(".empty h3").textContent = firstSave ? "Noch keine Favoriten" : "Keine Treffer";
    $(".empty p").textContent = firstSave
      ? "Tippe auf das Herz an einem Projekt, um es hier wiederzufinden."
      : "Versuch einen anderen Suchbegriff oder setz die Filter zurück.";
  }
  updateURL();
}

function reset(showFavorites = false) {
  category = "";
  search.value = "";
  favoritesOnly = showFavorites;
  render();
}

function clearSearch() {
  search.value = "";
  render();
  search.focus();
}

function setView(view) {
  list.classList.toggle("is-list", view === "list");
  for (const button of views) press(button, button.dataset.view === view);
}

for (const button of views) {
  button.onclick = () => {
    setView(button.dataset.view);
    write(viewKey, button.dataset.view);
  };
}
for (const button of filters) {
  button.onclick = () => {
    category = button.dataset.category;
    render();
  };
}

favoritesButton.onclick = () => {
  reset(!favoritesOnly);
  $("#projekte").focus({preventScroll: true});
  $("#projekte").scrollIntoView();
};
$(".show-all").onclick = $(".reset").onclick = () => {
  reset();
  filters[0].focus();
};
$(".intro .secondary").onclick = () => reset();

for (const {slug, save, card} of projects) {
  save.onclick = () => {
    if (favorites.has(slug)) favorites.delete(slug);
    else favorites.add(slug);
    write(savedKey, [...favorites]);
    render();
    if (card.hidden) ($(".project:not([hidden]) .save") ?? $(".reset")).focus({preventScroll: true});
  };
}
window.addEventListener("storage", event => {
  if (event.key === savedKey || event.key === null) {
    favorites = readFavorites();
    render();
  }
});

search.oninput = render;
$(".clear").onclick = clearSearch;
document.addEventListener("keydown", event => {
  if (dialog.open || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
  if (event.key === "/" && event.target !== search) {
    event.preventDefault();
    search.focus({preventScroll: true});
    $("#projekte").scrollIntoView();
    search.select();
  } else if (event.key === "Escape" && event.target === search) {
    event.preventDefault();
    if (search.value) clearSearch();
    else search.blur();
  }
});

// Use each result once, including across dialog closes. Avoid repeating a draw at the wrap.
function roll() {
  if (!deck.length) {
    const visible = projects.filter(project => !project.card.hidden);
    deck = visible.length ? visible : [...projects];
    dialog.querySelector("[data-roll]").hidden = deck.length < 2;
  }
  const choices = deck.length > 1 ? deck.filter(project => project !== last) : deck;
  last = choices[Math.floor(Math.random() * choices.length)];
  deck.splice(deck.indexOf(last), 1);
  const {card} = last;
  const cover = card.querySelector(".cover").cloneNode(true);
  cover.querySelector("img")?.removeAttribute("loading");
  dialog.querySelector(".cover").replaceWith(cover);
  dialog.querySelector(".meta").replaceWith(card.querySelector(".meta").cloneNode(true));
  $("#pick-title").textContent = card.querySelector("h3").textContent;
  dialog.querySelector("p").textContent = card.querySelector("p").textContent;
  dialog.querySelector("a").href = card.querySelector("a").href;
  if (!dialog.open) dialog.showModal();
}
for (const button of $$("[data-roll]")) button.onclick = roll;
$(".dismiss").onclick = () => dialog.close();
dialog.onclick = event => {
  if (event.target !== dialog) return;
  const rect = dialog.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
};

setView(read(viewKey) === "list" ? "list" : "grid");
render();
document.documentElement.classList.add("ready");
mountWorld($(".hero"), dialog);

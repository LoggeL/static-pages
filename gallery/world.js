import valleyUrl from "./valley.webp";
import { advance, altitude, height, pose, routes, width } from "./motion.js";
import { paintWorld } from "./sprites.js";

export function mountWorld(hero, dialog) {
  const world = hero.querySelector(".world");
  const sky = world.querySelector(".sky");
  const canvas = world.querySelector("canvas");
  const link = world.querySelector(".ship");
  const bot = world.querySelector(".bot");
  const toggle = hero.querySelector(".motion");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const ship = { x: 1019, direction: 1 };

  let draw, frame, last, visible = true, paused = false, caught = false;
  let time = 0, wave = -10, hello = -10, unlock = -10;
  let unit, left, right, scale;

  function measure() {
    const rect = world.getBoundingClientRect();
    const crop = hero.getBoundingClientRect();
    unit = rect.width / width;
    left = Math.max(0, (crop.left - rect.left) / unit);
    right = Math.min(width, (crop.right - rect.left) / unit);
    const title = hero.querySelector("h1").getBoundingClientRect();
    const brand = document.querySelector(".brand").getBoundingClientRect();
    const middle = ((brand.bottom + title.top) / 2 - rect.top) / unit;
    ship.routes = routes(title.top < rect.top ? 152 : Math.max(36, Math.min(184, middle)));
    scale = Math.max(1, Math.min(1.45, .6 / unit));
    if (draw && !reduced.matches) {
      paint();
      if (link.matches(":focus-visible")) focusShip();
    }
  }

  function paint() {
    const x = ship.x * unit;
    const y = altitude(ship.x, ship) * unit;
    link.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
    draw(time, ship, scale, pose(time, ship, time - wave, time - hello), time - unlock);
  }

  function step(now) {
    frame = requestAnimationFrame(step);
    if (last && now - last < 1000 / 30 - 1) return;
    const dt = last ? Math.min((now - last) / 1000, .1) : 0;
    last = now;
    time += dt;
    if (!caught) {
      const previous = ship.x;
      advance(ship, dt, left, right);
      if (previous < 1150 && ship.x >= 1150 && time - wave > 3) wave = time;
    }
    paint();
  }

  function sync() {
    const active = draw && !reduced.matches;
    const running = active && visible && !document.hidden && !paused && !dialog.open;
    const reveal = active && canvas.hidden;
    canvas.hidden = toggle.hidden = !active;
    world.classList.toggle("animated", !!active);
    world.classList.toggle("still", !running);
    if (reveal) measure();
    if (!active) {
      link.style.removeProperty("transform");
      releaseShip();
    }
    if (running && !frame) {
      last = 0;
      frame = requestAnimationFrame(step);
    } else if (!running && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }

  // Catch only on deliberate movement or focus. A stationary mouse must
  // never accidentally pin the ship halfway through a fly-by.
  function catchShip() {
    if (canvas.hidden || caught) return;
    caught = true;
    const rect = link.getBoundingClientRect();
    const center = rect.left + rect.width / 2;
    const margin = link.querySelector("span").offsetWidth / 2 + 8;
    const shift = Math.max(margin - center, Math.min(0, innerWidth - margin - center));
    link.style.setProperty("--shift", shift + "px");
    link.classList.toggle("below", rect.top < Math.max(56, world.getBoundingClientRect().top + 40));
    link.classList.add("caught");
  }

  function focusShip() {
    if (canvas.hidden || !link.matches(":focus-visible")) return;
    if (ship.x < left + 110 || ship.x > right - 110) {
      ship.x = (left + right) / 2;
      paint();
    }
    // Recalculate the label position after a resize or screen rotation.
    caught = false;
    catchShip();
  }

  function releaseShip(event) {
    if (event?.type === "pointerleave" && link.matches(":focus-visible")) return;
    caught = false;
    link.classList.remove("caught");
  }

  function greet(event) {
    if (event.type === "focus" && !bot.matches(":focus-visible")) return;
    if (time - hello < 2.5) return;
    hello = time;
    if (time - wave > 2.85) wave = time;
  }

  toggle.onclick = () => {
    paused = !paused;
    toggle.classList.toggle("paused", paused);
    toggle.title = paused ? "Animation abspielen" : "Animation pausieren";
    toggle.setAttribute("aria-label", toggle.title);
    sync();
  };

  let loading = false;
  async function prepare() {
    if (!reduced.matches && !draw && !loading) {
      loading = true;
      try {
        const valley = new Image();
        valley.src = valleyUrl;
        await Promise.all([sky.decode(), valley.decode()]);
        if ([sky, valley].some(image => image.naturalWidth !== width || image.naturalHeight !== height)) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        draw = paintWorld(ctx, sky);
        valley.className = "valley";
        valley.alt = "";
        world.insertBefore(valley, canvas);
      } catch {
        // Keep the original, fully linked panorama on a failed asset load.
        draw = null;
      } finally {
        loading = false;
      }
    }
    sync();
  }

  link.addEventListener("focus", focusShip);
  for (const event of ["pointermove", "pointerdown"]) link.addEventListener(event, catchShip);
  for (const event of ["pointerleave", "blur"]) link.addEventListener(event, releaseShip);
  for (const event of ["pointerenter", "focus"]) {
    bot.addEventListener(event, greet);
    world.querySelector(".car").addEventListener(event, () => {
      if (time - unlock > 2) unlock = time;
    });
  }
  const layout = new ResizeObserver(measure);
  layout.observe(world);
  layout.observe(hero);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(hero);
  new MutationObserver(sync).observe(dialog, { attributes: true, attributeFilter: ["open"] });
  document.addEventListener("visibilitychange", sync);
  reduced.addEventListener("change", prepare);
  prepare();
}

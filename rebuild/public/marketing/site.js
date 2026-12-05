// Progressive enhancement only. Every page and link works without this module.
const root = document.documentElement;
root.classList.add("js");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

// Hero copy settles in on the first frame after load.
requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add("is-loaded")));

const menu = document.querySelector(".mobile-nav");
if (menu) {
  const summary = menu.querySelector("summary");
  const sync = () => summary.setAttribute("aria-expanded", String(menu.open));
  sync();
  menu.addEventListener("toggle", sync);
  menu.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && menu.open) {
      menu.open = false;
      summary.focus();
    }
  });
  document.addEventListener("click", (event) => {
    if (menu.open && !menu.contains(event.target)) menu.open = false;
  });
  menu.querySelectorAll("a").forEach((anchor) =>
    anchor.addEventListener("click", () => {
      menu.open = false;
    }),
  );
  // Close the menu if the layout returns to the full desktop bar.
  matchMedia("(min-width: 1081px)").addEventListener("change", (event) => {
    if (event.matches) menu.open = false;
  });
}

const previewButtons = document.querySelectorAll("[data-role-preview]");
previewButtons.forEach((button) =>
  button.addEventListener("click", () => {
    const role = button.dataset.rolePreview;
    previewButtons.forEach((item) =>
      item.setAttribute("aria-pressed", String(item === button)),
    );
    document.querySelectorAll("[data-role-panel]").forEach((panel) => {
      panel.hidden = panel.dataset.rolePanel !== role;
    });
  }),
);

// Stagger order for grouped items (cards, steps, list rows).
document.querySelectorAll("[data-reveal]").forEach((section) => {
  section.querySelectorAll("[data-stagger]").forEach((item, index) => {
    item.style.setProperty("--i", String(Math.min(index, 8)));
  });
});

// Reveal each section once as it scrolls into view. Without
// IntersectionObserver everything stays visible; CSS turns movement into a
// plain fade under reduced motion.
const revealed = document.querySelectorAll("[data-reveal]");
if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      }
    },
    { rootMargin: "0px 0px -10% 0px", threshold: 0.06 },
  );
  revealed.forEach((element) => observer.observe(element));
} else {
  revealed.forEach((element) => element.classList.add("is-visible"));
}

// Header gains weight once the page scrolls; hero imagery drifts gently.
const header = document.querySelector(".site-header");
const parallax = [...document.querySelectorAll("[data-parallax]")];
let ticking = false;
const onScroll = () => {
  ticking = false;
  const y = window.scrollY;
  header?.classList.toggle("is-scrolled", y > 24);
  if (reduceMotion.matches) return;
  for (const layer of parallax) {
    const height = layer.parentElement.offsetHeight;
    if (y > height) continue;
    layer.style.transform = `translate3d(0, ${(y * 0.22).toFixed(1)}px, 0) scale(1.06)`;
  }
};
window.addEventListener(
  "scroll",
  () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(onScroll);
    }
  },
  { passive: true },
);
reduceMotion.addEventListener("change", () => {
  if (reduceMotion.matches) parallax.forEach((layer) => (layer.style.transform = ""));
  onScroll();
});
onScroll();

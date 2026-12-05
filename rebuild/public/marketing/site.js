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

// Sections still get .is-visible once (the workspace phone and its chips use it).
const revealed = document.querySelectorAll("[data-reveal]");
if ("IntersectionObserver" in window) {
  const sectionObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("is-visible");
        sectionObserver.unobserve(entry.target);
      }
    },
    { rootMargin: "0px 0px -15% 0px", threshold: 0.2 },
  );
  revealed.forEach((element) => sectionObserver.observe(element));
} else {
  revealed.forEach((element) => element.classList.add("is-visible"));
}

// Scroll reveal, block by block. Each heading, paragraph, card, step, question
// and photo below the fold rises and fades in as it reaches the lower part of
// the screen. Blocks arriving together are staggered top to bottom. Content
// already on screen at load is never hidden, and without IntersectionObserver
// nothing is hidden at all. Under reduced motion CSS turns this into a short fade.
const blocks = [
  ".section-heading", ".content-heading", ".content-body > p", ".content-body > ul > li", ".content-body > ol > li",
  "[data-stagger]", ".answer", ".faq-intro", ".questions > details", ".related-section h2", ".related-link",
  ".sources h2", ".source-links li", ".sources > p", ".page-cta-inner > *", ".phone-band-copy", ".closing-copy",
  ".workspace-copy > *", ".library-heading", ".aside-card", ".inquiry-section > *",
].map((selector) => `main ${selector}`).join(", ");
if ("IntersectionObserver" in window) {
  const fold = window.innerHeight * 0.92;
  const targets = [...document.querySelectorAll(blocks)].filter(
    (element) => !element.closest(".rv") && element.getBoundingClientRect().top > fold,
  );
  const settle = (element) => {
    element.classList.remove("rv", "in");
    element.style.removeProperty("--rv-delay");
    element.querySelectorAll(".settle").forEach((image) => image.classList.remove("settle"));
  };
  const blockObserver = new IntersectionObserver(
    (entries) => {
      const arriving = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left);
      arriving.forEach((entry, index) => {
        const element = entry.target;
        blockObserver.unobserve(element);
        element.style.setProperty("--rv-delay", `${Math.min(index, 6) * 90}ms`);
        element.classList.add("in");
        // Hand the element back to its normal styles (hover effects) afterwards.
        window.setTimeout(() => settle(element), 2200 + Math.min(index, 6) * 90);
      });
    },
    { rootMargin: "0px 0px -12% 0px", threshold: 0 },
  );
  for (const element of targets) {
    element.classList.add("rv");
    element.querySelectorAll(":scope > img, :scope > a > img, :scope > .guide-image img").forEach((image) => image.classList.add("settle"));
    blockObserver.observe(element);
  }
}

// Header gains weight once the page scrolls. Photo bands drift against the
// scroll: each layer moves relative to its band's position in the viewport.
const header = document.querySelector(".site-header");
const parallax = [...document.querySelectorAll("[data-parallax]")];
let ticking = false;
const onScroll = () => {
  ticking = false;
  header?.classList.toggle("is-scrolled", window.scrollY > 24);
  if (reduceMotion.matches) return;
  const viewport = window.innerHeight;
  for (const layer of parallax) {
    const band = layer.parentElement.getBoundingClientRect();
    if (band.bottom < 0 || band.top > viewport) continue;
    // Top bands start still and drift down as they scroll away; lower bands
    // move through a centred range.
    if (layer.parentElement.offsetTop < viewport) {
      layer.style.transform = `translate3d(0, ${(Math.max(0, -band.top) * 0.25).toFixed(1)}px, 0) scale(1.06)`;
    } else {
      const offset = Math.max(-56, Math.min(56, (band.top + band.height / 2 - viewport / 2) * -0.09));
      layer.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
    }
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

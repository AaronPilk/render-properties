// Progressive enhancement only. Every page and link works without this module.
document.documentElement.classList.add("js");

const menu = document.querySelector(".mobile-nav");
if (menu) {
  menu.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && menu.open) {
      menu.open = false;
      menu.querySelector("summary").focus();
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

// Reveal each section once as it scrolls into view. Without
// IntersectionObserver, or with reduced motion, everything stays visible.
const revealed = document.querySelectorAll("[data-reveal]");
if ("IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      }
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
  );
  revealed.forEach((element) => observer.observe(element));
} else {
  revealed.forEach((element) => element.classList.add("is-visible"));
}

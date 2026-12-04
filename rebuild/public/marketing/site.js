// Progressive enhancement only. Every page and link works without this module.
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

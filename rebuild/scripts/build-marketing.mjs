import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { pages } from "./marketing-content.mjs";

// These templates are complete HTML. Search engines and readers do not need
// the member application's JavaScript to discover or read public content.
const output = fileURLToPath(new URL("../public/marketing/", import.meta.url));
const e = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const json = (value) => JSON.stringify(value).replaceAll("<", "\\u003c");
const link = (href, label, className = "") =>
  `<a href="${e(href)}"${className ? ` class="${className}"` : ""}>${e(label)}</a>`;
const brand = () =>
  `<a class="brand" href="/" aria-label="Render Properties home"><img src="/media/render-mark.webp" width="42" height="42" alt=""><span>Render<span class="brand-sub">PROPERTIES</span></span></a>`;
const navLinks = [
  ["/how-it-works", "How it works"],
  ["/for-loan-officers", "Loan officers"],
  ["/for-real-estate-agents", "Agents"],
  ["/resources", "Resources"],
];
const nav = (path) =>
  `<a class="skip-link" href="#main">Skip to content</a><header class="site-header"><div class="nav-wrap">${brand()}<nav class="nav-pill" aria-label="Main navigation">${navLinks.map(([href, label]) => `<a href="${href}"${path === href ? ' aria-current="page"' : ""}>${label}</a>`).join("")}</nav><div class="nav-actions">${link("/app/sign-in", "Sign in", "sign-in")}${link("/how-it-works", "Explore Render", "button button-blue")}</div><details class="mobile-nav"><summary>Menu</summary><nav aria-label="Mobile navigation">${navLinks.map(([href, label]) => link(href, label)).join("")}${link("/buy-property", "Buying a home")}${link("/sell-property", "Selling a home")}${link("/contact", "Contact")}${link("/app/sign-in", "Sign in", "button button-blue")}</nav></details></div></header>`;
const footer = () =>
  `<footer class="site-footer"><div class="wrap footer-grid"><div class="footer-brand">${brand()}<p>Real estate + lending.<br>Better, together.</p><small>Preview of the new Render website.<br>Services and availability are being finalized.</small></div><div><h2>For professionals</h2>${link("/for-loan-officers", "Loan officers")}${link("/for-real-estate-agents", "Real estate agents")}${link("/lender-register", "Lender onboarding")}${link("/realtor-register", "Agent onboarding")}${link("/vendor-register", "Service professionals")}</div><div><h2>The workspace</h2>${link("/how-it-works", "How it works")}${link("/lead-management", "Lead management")}${link("/professional-connections", "Connections")}${link("/territories", "Territories")}${link("/app/sign-in", "Member sign in")}</div><div><h2>Your next move</h2>${link("/buy-property", "Buy a home")}${link("/sell-property", "Sell a home")}${link("/refinance-quote", "Explore refinancing")}${link("/resources", "Resource library")}</div><div><h2>Render</h2>${link("/about", "About us")}${link("/contact", "Contact")}${link("/resources/lead-follow-up", "Lead follow-up guide")}${link("/resources/lender-agent-collaboration", "Collaboration guide")}${link("/resources/understanding-refinancing", "Refinancing questions")}</div></div><div class="wrap footer-bottom"><span>© 2026 Render Properties</span><span>Property imagery is illustrative.</span></div></footer>`;
const image = (src, alt, options = {}) => {
  const landscape =
    src.includes("home-exterior") || src.includes("neighborhood");
  const base = src.replace(".webp", "");
  return `<img src="${e(src)}" srcset="${e(base)}-640.webp 640w, ${src.includes("home-exterior") ? `${e(base)}-1280.webp 1280w, ` : ""}${e(src)} ${src.includes("home-exterior") ? "1920" : "1280"}w" sizes="${options.sizes ?? "(max-width: 700px) 100vw, 50vw"}" width="${src.includes("home-exterior") ? 1920 : 1280}" height="${src.includes("home-exterior") ? 1072 : landscape ? 714 : 859}" alt="${e(alt)}" ${options.priority ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"${options.className ? ` class="${options.className}"` : ""}>`;
};
const faq = (items) =>
  `<section class="faq-section section wrap" aria-labelledby="faq-title"><div><p class="eyebrow">A little more clarity</p><h2 id="faq-title">Good questions.<br>Clear answers.</h2></div><div class="questions">${items.map((item) => `<details><summary>${e(item.question)}</summary><p>${e(item.answer)}</p></details>`).join("")}</div></section>`;
const schema = (items) =>
  `<script type="application/ld+json">${json({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: items.map((item) => ({ "@type": "Question", name: item.question, acceptedAnswer: { "@type": "Answer", text: item.answer } })) })}</script>`;
function document(page, content, home = false) {
  const shareImage = "/media/social-share.webp";
  return `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#164b84"><title>${e(page.title)}</title><meta name="description" content="${e(page.description)}"><meta name="robots" content="noindex, nofollow"><meta name="render:last-modified" content="${e(page.lastModified ?? "2026-12-04")}"><meta property="og:title" content="${e(page.title)}"><meta property="og:description" content="${e(page.description)}"><meta property="og:type" content="website"><meta property="og:site_name" content="Render Properties"><meta property="og:image" content="${shareImage}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:type" content="image/webp"><meta property="og:image:alt" content="A contemporary home with warm lighting at dusk"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${e(page.title)}"><meta name="twitter:description" content="${e(page.description)}"><meta name="twitter:image" content="${shareImage}"><meta name="twitter:image:alt" content="A contemporary home with warm lighting at dusk"><link rel="icon" href="/media/render-mark-64.png" type="image/png"><link rel="stylesheet" href="/marketing/site.css">${page.faqs?.length ? schema(page.faqs) : ""}</head><body class="${home ? "home" : "inner-page"}">${nav(page.path)}<main id="main">${content}</main>${footer()}<script type="module" src="/marketing/site.js"></script>${page.kind === "inquiry" ? '<script type="module" src="/marketing/inquiry.js"></script>' : ""}</body></html>\n`;
}
const homeFaqs = [
  {
    question: "What is Render Properties?",
    answer:
      "Render is a professional workspace for real estate agents and loan officers. It brings profiles, professional connections, conversations, and assigned lead activity together.",
  },
  {
    question: "How do agents and loan officers work together?",
    answer:
      "Professionals can introduce themselves through their profiles and request a connection. Accepted connections can communicate in the workspace. Loan officers can assign eligible connected agents to leads, with contact sharing controlled separately.",
  },
  {
    question: "Is the website different from the member workspace?",
    answer:
      "Yes. This website explains Render and provides resources. Sign in opens a separate workspace for your profile, connections, messages, and the work available to your role.",
  },
  {
    question: "Can I use Render on my phone?",
    answer:
      "The workspace is designed for phone and desktop browsers. Native iOS and Android apps are not available yet.",
  },
  {
    question: "Does joining guarantee leads or territory rights?",
    answer:
      "No. Joining or making a professional connection does not guarantee leads. Lead access, territory availability, and commercial terms must be confirmed separately.",
  },
];
const workspacePreview = () =>
  `<div class="workspace-scene"><div class="floating-note"><span class="mini-avatar">R</span><div><strong>A stronger connection</strong><span>Your network. Your next step.</span></div></div><div class="workspace-demo" aria-label="Illustrative workspace preview"><div class="demo-top"><img src="/media/render-mark.webp" width="29" height="29" alt=""><span>My workspace</span><span class="demo-avatar">JD</span></div><div class="demo-content"><p class="demo-greeting">A little clarity for your day</p><h2>Good morning, Jordan.</h2><div class="demo-tabs" aria-label="Preview a workspace role"><button type="button" data-role-preview="lender" aria-pressed="true">Loan officer</button><button type="button" data-role-preview="agent" aria-pressed="false">Real estate agent</button></div><div data-role-panel="lender"><div class="demo-summary"><div><strong>3</strong><span>Active leads</span></div><div><strong>8</strong><span>Connections</span></div></div><h3>Your next steps</h3><div class="demo-task"><span class="demo-initial blue">AL</span><div><strong>Review a new opportunity</strong><span>Home purchase · Charlotte</span></div></div><div class="demo-task"><span class="demo-initial orange">MC</span><div><strong>Connect with Morgan</strong><span>Real estate professional</span></div></div></div><div data-role-panel="agent" hidden><div class="demo-summary"><div><strong>2</strong><span>Assigned leads</span></div><div><strong>6</strong><span>Connections</span></div></div><h3>Your next steps</h3><div class="demo-task"><span class="demo-initial blue">JL</span><div><strong>Check your assigned lead</strong><span>Home search · Charlotte</span></div></div><div class="demo-task"><span class="demo-initial orange">TS</span><div><strong>Reply to Taylor</strong><span>Lending professional</span></div></div></div><div class="demo-message"><span class="demo-initial white">MC</span><p><strong>Keep the conversation going.</strong>Your connections are right here.</p></div></div><p class="demo-caption">Illustrative workspace with sample data</p></div><div class="floating-note note-bottom"><span class="status-orb" aria-hidden="true"></span><div><strong>Made for your workday</strong><span>From your desk to your phone.</span></div></div></div>`;
const featureCards = () =>
  `<div class="feature-grid"><a class="feature-card" href="/professional-connections"><span class="feature-symbol connections-symbol" aria-hidden="true"><i></i><i></i><i></i></span><h3>People worth knowing.</h3><p>Build a professional profile and make meaningful connections across real estate and lending.</p><span class="card-link">Explore connections</span></a><a class="feature-card" href="/lead-management"><span class="feature-symbol leads-symbol" aria-hidden="true"><i></i><i></i></span><h3>Clarity on every lead.</h3><p>Keep assigned opportunities, progress, and the next conversation in one organized place.</p><span class="card-link">Explore lead management</span></a><a class="feature-card" href="/how-it-works"><span class="feature-symbol message-symbol" aria-hidden="true"><i></i><i></i></span><h3>Keep work connected.</h3><p>Move from an introduction to a conversation without losing track of the relationship.</p><span class="card-link">See how it works</span></a></div>`;
const guideCards = () =>
  `<div class="guide-grid">${pages
    .filter((page) => page.path.startsWith("/resources/"))
    .map(
      (page) =>
        `<article class="guide-card"><a href="${page.path}" class="guide-image" tabindex="-1" aria-hidden="true">${image(page.heroImage, "")}</a><div><p class="eyebrow">Render resources</p><h3>${link(page.path, page.heading)}</h3><p>${e(page.description)}</p>${link(page.path, "Read the guide", "text-link")}</div></article>`,
    )
    .join("")}</div>`;
const home = {
  path: "/",
  title: "Render Properties | A Workspace for Real Estate & Lending",
  description:
    "Bring your real estate and lending relationships together. Explore Render’s professional workspace for connections, conversations, and lead management.",
  faqs: homeFaqs,
};
const homepage = `<section class="hero"><div class="hero-backdrop">${image("/media/home-exterior.webp", "A contemporary home with warm lighting at dusk", { priority: true, sizes: "100vw" })}</div><div class="hero-inner wrap"><div class="hero-copy glass"><p class="eyebrow">Real estate meets real connection</p><h1>Better connections.<br>More possibilities.</h1><p class="hero-description">A shared place for loan officers and real estate agents to build relationships, manage opportunities, and move forward together.</p><div class="button-row">${link("/for-loan-officers", "For loan officers", "button button-blue")}${link("/for-real-estate-agents", "For real estate agents", "button button-white")}</div><p class="hero-footnote">Your people. Your opportunities. One workspace.</p></div>${workspacePreview()}</div><div class="hero-bottom wrap"><span>Real estate + lending = deals.</span><a href="#discover">Discover the new Render</a></div></section>
<section class="section wrap" id="discover"><div class="section-heading centered"><p class="eyebrow">A better way to work together</p><h2>Built around relationships.<br><span class="blue-text">Designed to move you forward.</span></h2><p>Less searching through scattered conversations. More focus on the people and opportunities that matter.</p></div>${featureCards()}</section>
<section class="section role-section"><div class="wrap"><div class="section-heading"><p class="eyebrow">Different roles. Shared possibilities.</p><h2>Your work. Your workspace.</h2><p>A clear starting point, whether you work in lending or real estate.</p></div><div class="role-grid"><article class="role-card">${image("/media/home-exterior.webp", "Modern home at dusk")}<div class="role-content"><p class="eyebrow">For loan officers</p><h3>Build your network.<br>Move opportunities forward.</h3><p>Bring your professional connections, assigned leads, and conversations into one focused workspace.</p>${link("/for-loan-officers", "Explore the lender workspace", "button button-white")}</div></article><article class="role-card">${image("/media/interior.webp", "Bright living room with a comfortable seating area")}<div class="role-content"><p class="eyebrow">For real estate agents</p><h3>Good partnerships.<br>A clearer next step.</h3><p>Make your professional presence count and stay connected to the lending professionals you work with.</p>${link("/for-real-estate-agents", "Explore the agent workspace", "button button-white")}</div></article></div></div></section>
<section class="section wrap workflow"><div class="workflow-photo">${image("/media/house-detail.webp", "House keys on a wooden counter")}<div class="photo-caption glass"><strong>Every next chapter starts with a connection.</strong></div></div><div class="workflow-copy"><p class="eyebrow">From introduction to opportunity</p><h2>Make the next step<br>feel simple.</h2><ol class="steps"><li><h3>Make yourself known</h3><p>Create a professional profile that gives potential partners a useful introduction.</p></li><li><h3>Build a relationship</h3><p>Explore profiles, request a connection, and keep the conversation going.</p></li><li><h3>Keep the work moving</h3><p>Review assigned lead activity and coordinate with the right people.</p></li></ol>${link("/how-it-works", "Get to know Render", "button button-blue")}</div></section>
<section class="workspace-band"><div class="wrap"><p class="eyebrow">A workspace that goes with you</p><h2>At your desk.<br>Out in the world.</h2><p>Your work doesn’t happen in one place. Access your Render workspace from a desktop or phone browser, with your connections and conversations close at hand.</p><div class="button-row">${link("/app/sign-in", "Open your workspace", "button button-orange")}${link("/lead-management", "Explore the tools", "button button-outline")}</div><div class="band-tags"><span>Professional profiles</span><span>Connections</span><span>Messages</span><span>Lead activity</span></div></div></section>
<section class="section wrap"><div class="section-heading centered"><p class="eyebrow">Your next chapter</p><h2>Home begins with<br>a good conversation.</h2><p>Buying, selling, or exploring your options? Start with a clearer idea of what comes next.</p></div><div class="journey-grid">${[
  [
    "/buy-property",
    "Buy a home",
    "Make room for what’s next.",
    "/media/home-exterior.webp",
    "A modern home",
  ],
  [
    "/sell-property",
    "Sell a home",
    "Plan your next move.",
    "/media/neighborhood.webp",
    "A tree-lined residential neighborhood",
  ],
  [
    "/refinance-quote",
    "Explore refinancing",
    "Understand your options.",
    "/media/interior.webp",
    "A bright living room",
  ],
]
  .map(
    ([href, title, text, src, alt]) =>
      `<a class="journey-card" href="${href}">${image(src, alt)}<div><h3>${title}</h3><p>${text}</p><span class="text-link">Explore your next step</span></div></a>`,
  )
  .join("")}</div></section>
<section class="resource-section section"><div class="wrap"><div class="section-heading heading-row"><div><p class="eyebrow">A little knowledge goes a long way</p><h2>Ideas for the work ahead.</h2></div>${link("/resources", "Visit the resource library", "button button-white")}</div>${guideCards()}</div></section>${faq(homeFaqs)}
<section class="closing wrap"><div><p class="eyebrow">Welcome to a more connected way to work</p><h2>Your next connection<br>starts here.</h2><p>Explore the people, tools, and possibilities that bring real estate and lending together.</p><div class="button-row">${link("/lender-register", "I’m a loan officer", "button button-blue")}${link("/realtor-register", "I’m a real estate agent", "button button-white")}</div></div>${image("/media/home-exterior.webp", "A warmly lit home at sunset")}</section>`;

function inquiry(kind) {
  return `<section class="inquiry-section wrap section" id="inquiry"><div><p class="eyebrow">Start a conversation</p><h2>Tell us about<br>your next move.</h2><p>Share your contact information and general location. Please leave financial account numbers and sensitive financial details out of this form.</p></div><form class="inquiry-form" data-inquiry-form="${kind}" aria-describedby="inquiry-status"><p id="inquiry-status" class="inquiry-status" data-inquiry-status role="status" aria-live="polite">Inquiry forms are not available in this preview.</p><fieldset disabled><legend>Your inquiry</legend><div class="inquiry-grid"><label>Your name<input name="name" autocomplete="name" maxlength="120" required></label><label>Email address<input type="email" name="email" autocomplete="email" maxlength="254" required></label><label>Phone number <small>Optional</small><input type="tel" name="phone" autocomplete="tel" maxlength="40"></label><label>City <small>Optional</small><input name="city" autocomplete="address-level2" maxlength="100"></label><label>State <small>Optional</small><input name="state" autocomplete="address-level1" maxlength="100"></label><label>ZIP or postal code <small>Optional</small><input name="postalCode" autocomplete="postal-code" maxlength="20"></label></div><label class="inquiry-consent"><input type="checkbox" name="consent" required><span>I agree that Render may use these details to contact me about my inquiry.</span></label><div data-challenge></div><button class="button button-blue" type="submit">Send inquiry</button></fieldset><noscript>JavaScript is required to complete verification and send an inquiry.</noscript></form></section>`;
}
function inner(page) {
  const article = page.path.startsWith("/resources/");
  const crumbs = `<nav class="breadcrumb wrap" aria-label="Breadcrumb"><a data-seo-breadcrumb href="/">Home</a>${article ? '<a data-seo-breadcrumb href="/resources">Resources</a>' : ""}<span data-seo-breadcrumb aria-current="page">${e(page.eyebrow)}</span></nav>`;
  const sections = page.sections
    .map(
      (section, i) =>
        `<section class="content-section wrap" aria-labelledby="section-${i}"><div class="content-heading"><h2 id="section-${i}">${e(section.heading)}</h2>${(section.paragraphs ?? []).map((p) => `<p>${e(p)}</p>`).join("")}</div>${section.items ? `<div class="content-cards">${section.items.map((item) => `<article><h3>${e(item.title)}</h3><p>${e(item.text)}</p></article>`).join("")}</div>` : ""}</section>`,
    )
    .join("");
  return `<section class="page-masthead"><div class="page-backdrop">${image(page.heroImage, page.imageAlt, { priority: true, sizes: "100vw" })}</div><div class="wrap"><div class="page-title glass"><p class="eyebrow">${e(page.eyebrow)}</p><h1>${e(page.heading)}</h1><p>${e(page.intro)}</p>${article ? '<span class="reading-label">A Render resource guide</span>' : link(page.kind === "inquiry" ? "#inquiry" : "#learn-more", page.kind === "inquiry" ? "Start an inquiry" : "Explore the details", "button button-blue")}</div></div></section>${crumbs}<div id="learn-more" class="${article ? "article-content" : "page-content"}">${sections}</div>${page.path === "/resources" ? `<section class="wrap resource-library" aria-label="Resource guides">${guideCards()}</section>` : ""}${page.kind === "inquiry" ? inquiry(page.inquiryKind) : ""}${page.sources?.length ? `<section class="sources wrap"><h2>Further reading</h2>${page.sources.map((source) => link(source.href, source.label, "text-link")).join("")}<p>General educational information. A qualified professional can help you evaluate your circumstances.</p></section>` : ""}${faq(page.faqs)}<section class="related-section wrap"><h2>Keep exploring</h2><div>${page.related.map((item) => link(item.href, item.label, "related-link")).join("")}</div></section><section class="page-cta wrap"><div><p class="eyebrow">Your next step</p><h2>${e(page.cta.title)}</h2><p>${e(page.cta.text)}</p></div>${link(page.cta.href, page.cta.label, "button button-blue")}</section>`;
}

await mkdir(output, { recursive: true });
await writeFile(join(output, "index.html"), document(home, homepage, true));
for (const page of pages) {
  if (!/^\/[a-z0-9/-]+$/.test(page.path))
    throw new Error(`Invalid public path: ${page.path}`);
  const path = join(output, `${page.path.slice(1)}.html`);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, document(page, inner(page)));
}
const missing = {
  path: "/not-found",
  title: "Page Not Found | Render Properties",
  description:
    "Find your way back to Render Properties, explore resources, or open your professional workspace.",
  faqs: [],
};
await writeFile(
  join(output, "not-found.html"),
  document(
    missing,
    `<section class="not-found wrap"><p class="eyebrow">Page not found</p><h1>Let’s get you<br>back on track.</h1><p>This page may have moved, or the link may be incorrect.</p><div class="button-row">${link("/", "Back to Render", "button button-blue")}${link("/app/sign-in", "Open your workspace", "button button-white")}</div></section>`,
  ),
);
console.log(
  `Generated ${pages.length + 1} complete public HTML pages and the 404 template.`,
);

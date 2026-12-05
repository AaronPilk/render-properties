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
// Account creation opens the member app's sign-up mode. The member app reads
// `start=account` only to choose which form to show first.
const signUp = "/app/sign-in?start=account";
const brand = () =>
  `<a class="brand" href="/" aria-label="Render Properties home"><img src="/media/render-mark.webp" width="36" height="36" alt=""><span>Render<span class="brand-sub">Properties</span></span></a>`;
const navLinks = [
  ["/how-it-works", "How it works"],
  ["/for-loan-officers", "Loan officers"],
  ["/for-real-estate-agents", "Agents"],
  ["/resources", "Resources"],
];
const nav = (path) =>
  `<a class="skip-link" href="#main">Skip to content</a><header class="site-header"><div class="nav-wrap"><div class="nav-brand">${brand()}</div><nav class="nav-pill" aria-label="Main navigation">${navLinks.map(([href, label]) => `<a href="${href}"${path === href ? ' aria-current="page"' : ""}>${label}</a>`).join("")}</nav><div class="nav-actions">${link("/app/sign-in", "Sign in", "sign-in")}${link(signUp, "Create account", "button button-dark")}</div><div class="nav-compact">${link(signUp, "Join", "button button-dark nav-join")}<details class="mobile-nav"><summary aria-label="Menu"><span class="menu-icon" aria-hidden="true"><i></i><i></i></span></summary><nav aria-label="Mobile navigation">${navLinks.map(([href, label]) => link(href, label)).join("")}${link("/buy-property", "Buying a home")}${link("/sell-property", "Selling a home")}${link("/contact", "Contact")}<div class="mobile-nav-actions">${link(signUp, "Create account", "button button-dark")}${link("/app/sign-in", "Sign in", "button button-light")}</div></nav></details></div></div></header>`;
const footer = () =>
  `<footer class="site-footer"><div class="wrap footer-grid"><div class="footer-brand">${brand()}<p>A shared workspace for real estate and lending professionals.</p><small>Preview of the new Render website.<br>Services and availability are being finalized.</small></div><div><h2>For professionals</h2>${link("/for-loan-officers", "Loan officers")}${link("/for-real-estate-agents", "Real estate agents")}${link("/lender-register", "Lender onboarding")}${link("/realtor-register", "Agent onboarding")}${link("/vendor-register", "Service professionals")}</div><div><h2>The workspace</h2>${link("/how-it-works", "How it works")}${link("/lead-management", "Lead management")}${link("/professional-connections", "Connections")}${link("/territories", "Territories")}${link("/app/sign-in", "Member sign in")}</div><div><h2>Your next move</h2>${link("/buy-property", "Buy a home")}${link("/sell-property", "Sell a home")}${link("/refinance-quote", "Explore refinancing")}${link("/resources", "Resource library")}</div><div><h2>Render</h2>${link("/about", "About us")}${link("/contact", "Contact")}${link("/resources/lead-follow-up", "Lead follow-up guide")}${link("/resources/lender-agent-collaboration", "Collaboration guide")}${link("/resources/understanding-refinancing", "Refinancing questions")}</div></div><div class="wrap footer-bottom"><span>© 2026 Render Properties</span><span>Property imagery is illustrative.</span></div></footer>`;
const image = (src, alt, options = {}) => {
  const landscape =
    src.includes("home-exterior") || src.includes("neighborhood");
  const base = src.replace(".webp", "");
  return `<img src="${e(src)}" srcset="${e(base)}-640.webp 640w, ${src.includes("home-exterior") ? `${e(base)}-1280.webp 1280w, ` : ""}${e(src)} ${src.includes("home-exterior") ? "1920" : "1280"}w" sizes="${options.sizes ?? "(max-width: 700px) 100vw, 50vw"}" width="${src.includes("home-exterior") ? 1920 : 1280}" height="${src.includes("home-exterior") ? 1072 : landscape ? 714 : 859}" alt="${e(alt)}" ${options.priority ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"${options.className ? ` class="${options.className}"` : ""}>`;
};
const faq = (items) =>
  `<section class="faq-section section wrap" aria-labelledby="faq-title" data-reveal><div class="faq-intro"><p class="eyebrow">Questions</p><h2 id="faq-title">Frequently asked questions</h2><p>Still unsure about something? <a class="text-link" href="/contact">Contact Render</a></p></div><div class="questions">${items.map((item) => `<details><summary>${e(item.question)}</summary><p>${e(item.answer)}</p></details>`).join("")}</div></section>`;
const schema = (items) =>
  `<script type="application/ld+json">${json({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: items.map((item) => ({ "@type": "Question", name: item.question, acceptedAnswer: { "@type": "Answer", text: item.answer } })) })}</script>`;
function document(page, content, home = false) {
  const shareImage = "/media/social-share.webp";
  return `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#102f54"><title>${e(page.title)}</title><meta name="description" content="${e(page.description)}"><meta name="robots" content="noindex, nofollow"><meta name="render:last-modified" content="${e(page.lastModified ?? "2026-12-04")}"><meta property="og:title" content="${e(page.title)}"><meta property="og:description" content="${e(page.description)}"><meta property="og:type" content="website"><meta property="og:site_name" content="Render Properties"><meta property="og:image" content="${shareImage}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:type" content="image/webp"><meta property="og:image:alt" content="A contemporary home with warm lighting at dusk"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${e(page.title)}"><meta name="twitter:description" content="${e(page.description)}"><meta name="twitter:image" content="${shareImage}"><meta name="twitter:image:alt" content="A contemporary home with warm lighting at dusk"><link rel="icon" href="/media/render-mark-64.png" type="image/png"><link rel="stylesheet" href="/marketing/site.css">${page.faqs?.length ? schema(page.faqs) : ""}</head><body class="${home ? "home" : "inner-page"}">${nav(page.path)}<main id="main">${content}</main>${footer()}<script type="module" src="/marketing/site.js"></script>${page.kind === "inquiry" ? '<script type="module" src="/marketing/inquiry.js"></script>' : ""}</body></html>\n`;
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
      "Yes. Render runs in phone and desktop browsers, and you can add it to your Home Screen so it opens like an app. Native iOS and Android apps are not available yet.",
  },
  {
    question: "Does joining guarantee leads or territory rights?",
    answer:
      "No. Joining or making a professional connection does not guarantee leads. Lead access, territory availability, and commercial terms must be confirmed separately.",
  },
];
// A phone-framed preview of the member workspace. Sample data only; the
// caption and the role toggle hooks are read by site.js and must stay.
const workspacePreview = () =>
  `<div class="phone-scene"><div class="phone" aria-label="Illustrative workspace preview"><div class="phone-screen"><div class="demo-top"><img src="/media/render-mark.webp" width="26" height="26" alt=""><span>Overview</span><span class="demo-avatar">JE</span></div><div class="demo-content"><p class="demo-greeting">Good morning</p><h2>Jordan Ellis</h2><div class="demo-tabs" aria-label="Preview a workspace role"><button type="button" data-role-preview="lender" aria-pressed="true">Loan officer</button><button type="button" data-role-preview="agent" aria-pressed="false">Agent</button></div><div data-role-panel="lender"><div class="demo-summary"><div><strong>3</strong><span>Active leads</span></div><div><strong>8</strong><span>Connections</span></div></div><p class="demo-label">Next up</p><div class="demo-task"><span class="demo-initial blue">AL</span><div><strong>Review a new lead</strong><span>Home purchase · Charlotte</span></div></div><div class="demo-task"><span class="demo-initial orange">MC</span><div><strong>Morgan wants to connect</strong><span>Real estate agent</span></div></div></div><div data-role-panel="agent" hidden><div class="demo-summary"><div><strong>2</strong><span>Assigned leads</span></div><div><strong>6</strong><span>Connections</span></div></div><p class="demo-label">Next up</p><div class="demo-task"><span class="demo-initial blue">JL</span><div><strong>Check an assigned lead</strong><span>Home search · Charlotte</span></div></div><div class="demo-task"><span class="demo-initial orange">TS</span><div><strong>Reply to Taylor</strong><span>Loan officer</span></div></div></div><div class="demo-tabbar" aria-hidden="true"><span class="is-on"></span><span></span><span></span><span></span></div></div></div></div><div class="float-chip chip-top" aria-hidden="true"><span class="chip-dot"></span><div><strong>Search nearby</strong><span>Charlotte, NC · 25 mi</span></div></div><div class="float-chip chip-bottom" aria-hidden="true"><span class="mini-avatar">MC</span><div><strong>New message</strong><span>Morgan · Real estate agent</span></div></div><p class="demo-caption">Illustrative workspace with sample data</p></div>`;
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
// Small line icons for the feature cards (24px grid, stroke only).
const icon = (paths) =>
  `<svg class="icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const icons = {
  pin: icon('<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
  people: icon('<circle cx="9" cy="8" r="3.2"/><path d="M3 19.5c.6-3.3 3-5 6-5s5.4 1.7 6 5"/><circle cx="17" cy="9" r="2.4"/><path d="M16 14.6c2.4.2 4.3 1.7 4.9 4.4"/>'),
  chat: icon('<path d="M20 11.5a7.5 7.5 0 0 1-11 6.6L4 19.5l1.4-4.4A7.5 7.5 0 1 1 20 11.5z"/>'),
  list: icon('<rect x="4" y="4" width="16" height="16" rx="3.5"/><path d="M8 9h8M8 12.5h8M8 16h5"/>'),
  bell: icon('<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>'),
  phone: icon('<rect x="7" y="2.8" width="10" height="18.4" rx="2.6"/><path d="M11 18h2"/>'),
};
const featureCards = () =>
  `<div class="bento">${[
    ["feature-wide", icons.pin, "Find professionals near you", "Search by city, state or ZIP code and choose a radius. Results show the agents, loan officers and service professionals who chose to be discoverable.", "/professional-connections", "How discovery works"],
    ["", icons.people, "Connect on your terms", "Send a request, accept or decline the ones you receive, and disconnect at any time.", "/professional-connections", "About connections"],
    ["", icons.chat, "Message your connections", "Conversations with accepted connections stay in one place on every device.", "/how-it-works", "See how it works"],
    ["", icons.list, "Work shared leads", "Loan officers can assign leads to connected agents. Status and private notes stay with the lead.", "/lead-management", "About lead management"],
    ["", icons.bell, "Updates on your phone", "Turn on notifications on supported devices and choose which updates you receive.", "#on-your-phone", "Set it up on your phone"],
  ]
    .map(
      ([variant, glyph, title, text, href, label]) =>
        `<article class="feature-card ${variant}"><span class="feature-icon">${glyph}</span><h3>${title}</h3><p>${text}</p>${link(href, label, "text-link")}</article>`,
    )
    .join("")}</div>`;
const homepage = `<section class="hero"><div class="hero-backdrop">${image("/media/home-exterior.webp", "A contemporary home with warm lighting at dusk", { priority: true, sizes: "100vw" })}</div><div class="hero-inner wrap"><div class="hero-copy glass"><p class="eyebrow">For loan officers and real estate agents</p><h1>Your real estate network, <span class="h1-soft">working together.</span></h1><p class="hero-description">Render is a workspace where loan officers, real estate agents and service professionals find each other nearby, connect, message and work shared leads. It runs in your phone or desktop browser.</p><div class="button-row">${link(signUp, "Create your account", "button button-dark button-lg")}${link("#on-your-phone", "Put it on your phone", "button button-light button-lg")}</div><p class="hero-signin">Already a member? ${link("/app/sign-in", "Sign in")}</p></div>${workspacePreview()}</div></section>
<section class="section wrap" id="how" aria-labelledby="how-title" data-reveal><div class="section-heading centered"><p class="eyebrow">Getting started</p><h2 id="how-title">Three steps to your first connection.</h2><p>Setting up takes a few minutes. You can finish your profile later from any device.</p></div><ol class="steps-grid"><li><span class="step-number" aria-hidden="true">1</span><h3>Create your account</h3><p>Sign up with your email address and confirm it from your inbox.</p></li><li><span class="step-number" aria-hidden="true">2</span><h3>Build your profile</h3><p>Add your company, service area and contact details, then request the loan officer, agent or service professional role. Render reviews each request.</p></li><li><span class="step-number" aria-hidden="true">3</span><h3>Connect and get to work</h3><p>Search for professionals near you, send connection requests and message the people who accept.</p></li></ol><div class="center-cta">${link(signUp, "Create your account", "button button-dark button-lg")}</div></section>
<section class="section section-sand" aria-labelledby="roles-title" data-reveal><div class="wrap"><div class="section-heading"><p class="eyebrow">Who it is for</p><h2 id="roles-title">Built for every side of the deal.</h2></div><div class="role-grid">${[
  ["/media/home-exterior.webp", "A modern home at dusk", "Loan officers", "Grow your agent network and keep assigned leads moving.", "/for-loan-officers", "/lender-register"],
  ["/media/interior.webp", "A bright living room", "Real estate agents", "Show up in local searches and stay close to the lenders you work with.", "/for-real-estate-agents", "/realtor-register"],
  ["/media/neighborhood.webp", "A tree-lined residential street", "Service professionals", "Inspectors, title, movers and other vendors can be found by the professionals they serve.", "/vendor-register", "/vendor-register"],
]
  .map(
    ([src, alt, title, text, learn, start]) =>
      `<article class="role-card">${image(src, alt, { sizes: "(max-width: 900px) 100vw, 33vw" })}<div class="role-content"><h3>${title}</h3><p>${text}</p><div class="role-links">${link(learn === start ? signUp : learn, learn === start ? "Create your account" : "Learn more", "button button-light")}${link(start, "Getting started", "text-link")}</div></div></article>`,
  )
  .join("")}</div></div></section>
<section class="section wrap" aria-labelledby="inside-title" data-reveal><div class="section-heading centered"><p class="eyebrow">Inside the workspace</p><h2 id="inside-title">Everything your partnerships need.</h2><p>Location-first search, connections, messages and shared leads, in one account.</p></div>${featureCards()}</section>
<section class="phone-band" id="on-your-phone" aria-labelledby="phone-title" data-reveal><div class="wrap phone-band-inner"><div class="phone-band-copy"><p class="eyebrow">Render on your phone</p><h2 id="phone-title">Add Render to your Home Screen.</h2><p>There is nothing to download from an app store. Open Render in your phone’s browser, add it to your Home Screen, and it opens full screen like any other app. Native iOS and Android apps are not available yet.</p><div class="button-row">${link(signUp, "Create your account", "button button-orange button-lg")}${link("/app/", "Open Render", "button button-outline button-lg")}</div></div><div class="install-cards"><article class="install-card">${icons.phone}<h3>iPhone and iPad</h3><ol><li>Open Render in Safari.</li><li>Tap the Share button.</li><li>Choose Add to Home Screen.</li></ol></article><article class="install-card">${icons.phone}<h3>Android</h3><ol><li>Open Render in Chrome.</li><li>Tap the menu button.</li><li>Choose Install app or Add to Home screen.</li></ol></article></div></div></section>
<section class="section wrap" aria-labelledby="homeowners-title" data-reveal><div class="section-heading heading-row"><div><p class="eyebrow">Buying, selling or refinancing</p><h2 id="homeowners-title">Planning a move?</h2></div><p>Read what to expect and the questions worth asking. Online inquiry forms are not open yet.</p></div><div class="journey-grid">${[
  ["/buy-property", "Buy a home", "What to prepare before you start looking.", "/media/home-exterior.webp", "A modern home"],
  ["/sell-property", "Sell a home", "How to plan the steps before you list.", "/media/neighborhood.webp", "A tree-lined residential neighborhood"],
  ["/refinance-quote", "Explore refinancing", "Questions to ask about a new loan.", "/media/interior.webp", "A bright living room"],
]
  .map(
    ([href, title, text, src, alt]) =>
      `<a class="journey-card" href="${href}">${image(src, alt, { sizes: "(max-width: 900px) 100vw, 33vw" })}<div><h3>${title}</h3><p>${text}</p></div></a>`,
  )
  .join("")}</div></section>
<section class="section section-sand" aria-labelledby="guides-title" data-reveal><div class="wrap"><div class="section-heading heading-row"><div><p class="eyebrow">Resources</p><h2 id="guides-title">Guides for the work ahead.</h2></div>${link("/resources", "All resources", "button button-light")}</div>${guideCards()}</div></section>${faq(homeFaqs)}
<section class="closing wrap" data-reveal><div class="closing-card">${image("/media/house-detail.webp", "House keys on a wooden counter", { sizes: "100vw", className: "closing-image" })}<div class="closing-copy glass"><h2>Your next connection starts here.</h2><p>Create your account, request your role and add Render to your phone.</p><div class="button-row">${link(signUp, "Create your account", "button button-dark button-lg")}${link("/lender-register", "I’m a loan officer", "button button-light")}${link("/realtor-register", "I’m an agent", "button button-light")}</div></div></div></section>`;

function inquiry(kind) {
  return `<section class="inquiry-section wrap section" id="inquiry"><div><p class="eyebrow">Start a conversation</p><h2>Tell us about<br>your next move.</h2><p>Share your contact information and general location. Please leave financial account numbers and sensitive financial details out of this form.</p></div><form class="inquiry-form" data-inquiry-form="${kind}" aria-describedby="inquiry-status"><p id="inquiry-status" class="inquiry-status" data-inquiry-status role="status" aria-live="polite">Inquiry forms are not available in this preview.</p><fieldset disabled><legend>Your inquiry</legend><div class="inquiry-grid"><label>Your name<input name="name" autocomplete="name" maxlength="120" required></label><label>Email address<input type="email" name="email" autocomplete="email" maxlength="254" required></label><label>Phone number <small>Optional</small><input type="tel" name="phone" autocomplete="tel" maxlength="40"></label><label>City <small>Optional</small><input name="city" autocomplete="address-level2" maxlength="100"></label><label>State <small>Optional</small><input name="state" autocomplete="address-level1" maxlength="100"></label><label>ZIP or postal code <small>Optional</small><input name="postalCode" autocomplete="postal-code" maxlength="20"></label></div><label class="inquiry-consent"><input type="checkbox" name="consent" required><span>I agree that Render may use these details to contact me about my inquiry.</span></label><div data-challenge></div><button class="button button-blue" type="submit">Send inquiry</button></fieldset><noscript>JavaScript is required to complete verification and send an inquiry.</noscript></form></section>`;
}
function inner(page) {
  const article = page.path.startsWith("/resources/");
  const consumer = page.kind === "inquiry";
  const crumbs = `<nav class="breadcrumb wrap" aria-label="Breadcrumb"><a data-seo-breadcrumb href="/">Home</a>${article ? '<a data-seo-breadcrumb href="/resources">Resources</a>' : ""}<span data-seo-breadcrumb aria-current="page">${e(page.eyebrow)}</span></nav>`;
  const sections = page.sections
    .map(
      (section, i) =>
        `<section class="content-section wrap" aria-labelledby="section-${i}" data-reveal><div class="content-heading"><h2 id="section-${i}">${e(section.heading)}</h2>${(section.paragraphs ?? []).map((p) => `<p>${e(p)}</p>`).join("")}</div>${section.items ? `<ol class="content-cards">${section.items.map((item, n) => `<li><span class="step-number" aria-hidden="true">${n + 1}</span><h3>${e(item.title)}</h3><p>${e(item.text)}</p></li>`).join("")}</ol>` : ""}</section>`,
    )
    .join("");
  const actions = consumer
    ? link("#inquiry", "Start an inquiry", "button button-dark button-lg")
    : article
      ? '<span class="reading-label">A Render resource guide</span>'
      : `${link(signUp, "Create your account", "button button-dark button-lg")}${link("#learn-more", "Explore the details", "button button-light button-lg")}`;
  const ctaSecondary =
    consumer || page.cta.href === signUp
      ? ""
      : link(signUp, "Create your account", "button button-outline");
  return `<section class="page-masthead"><div class="page-backdrop">${image(page.heroImage, page.imageAlt, { priority: true, sizes: "100vw" })}</div><div class="wrap masthead-inner"><div class="page-title glass"><p class="eyebrow">${e(page.eyebrow)}</p><h1>${e(page.heading)}</h1><p>${e(page.intro)}</p><div class="button-row">${actions}</div></div></div></section>${crumbs}<div id="learn-more" class="${article ? "article-content" : "page-content"}">${sections}</div>${page.path === "/resources" ? `<section class="wrap resource-library" aria-label="Resource guides">${guideCards()}</section>` : ""}${consumer ? inquiry(page.inquiryKind) : ""}${page.sources?.length ? `<section class="sources wrap"><h2>Further reading</h2><div class="source-links">${page.sources.map((source) => link(source.href, source.label, "text-link")).join("")}</div><p>General educational information. A qualified professional can help you evaluate your circumstances.</p></section>` : ""}${faq(page.faqs)}<section class="related-section wrap"><h2>Keep exploring</h2><div>${page.related.map((item) => link(item.href, item.label, "related-link")).join("")}</div></section><section class="page-cta wrap" data-reveal><div class="page-cta-card"><div><p class="eyebrow">Your next step</p><h2>${e(page.cta.title)}</h2><p>${e(page.cta.text)}</p></div><div class="button-row">${link(page.cta.href, page.cta.label, "button button-orange button-lg")}${ctaSecondary}</div></div></section>`;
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
    `<section class="not-found wrap"><div class="not-found-card"><p class="eyebrow">Page not found</p><h1>This page isn’t here.</h1><p>It may have moved, or the link may be incorrect.</p><div class="button-row">${link("/", "Back to Render", "button button-dark")}${link("/app/sign-in", "Sign in", "button button-light")}</div></div></section>`,
  ),
);
console.log(
  `Generated ${pages.length + 1} complete public HTML pages and the 404 template.`,
);

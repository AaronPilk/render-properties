import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { pages } from "./marketing-content.mjs";

const allPages = pages;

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

// Small line icons (24px grid, stroke only). Functional, never decorative.
const icon = (paths, size = 22) =>
  `<svg class="icon" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const icons = {
  pin: icon('<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
  people: icon('<circle cx="9" cy="8" r="3.2"/><path d="M3 19.5c.6-3.3 3-5 6-5s5.4 1.7 6 5"/><circle cx="17" cy="9" r="2.4"/><path d="M16 14.6c2.4.2 4.3 1.7 4.9 4.4"/>'),
  chat: icon('<path d="M20 11.5a7.5 7.5 0 0 1-11 6.6L4 19.5l1.4-4.4A7.5 7.5 0 1 1 20 11.5z"/>'),
  list: icon('<rect x="4" y="4" width="16" height="16" rx="3.5"/><path d="M8 9h8M8 12.5h8M8 16h5"/>'),
  bell: icon('<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>'),
  phone: icon('<rect x="7" y="2.8" width="10" height="18.4" rx="2.6"/><path d="M11 18h2"/>'),
};

// The owner-supplied Render lockup (render-properties-logo-new.png), cut to a
// transparent background: navy lettering for light surfaces, white for navy.
// The footer carries the full lockup with its tagline.
const brand = (tone = "light", full = false) =>
  `<a class="brand${full ? " brand-full" : ""}" href="/" aria-label="Render Properties home"><img src="/media/render-logo-${full ? "full-" : ""}${tone}.webp" width="367" height="${full ? 126 : 94}" alt=""></a>`;
const navLinks = [
  ["/how-it-works", "How it works"],
  ["/for-loan-officers", "Loan officers"],
  ["/for-real-estate-agents", "Agents"],
  ["/resources", "Resources"],
];
// One floating glass bar. Below 1080px the links and actions move into a
// menu that fits the viewport and scrolls on its own (see site.css).
const nav = (path) =>
  `<a class="skip-link" href="#main">Skip to content</a><header class="site-header"><div class="nav-bar">${brand()}<nav class="nav-links" aria-label="Main navigation">${navLinks.map(([href, label]) => `<a href="${href}"${path === href || (href === "/resources" && path.startsWith("/resources/")) ? ' aria-current="page"' : ""}>${label}</a>`).join("")}</nav><div class="nav-actions">${link("/app/sign-in", "Sign in", "sign-in")}${link(signUp, "Create account", "button button-orange")}</div><div class="nav-compact">${link(signUp, "Join", "button button-orange nav-join")}<details class="mobile-nav"><summary aria-label="Menu"><span class="menu-icon" aria-hidden="true"><i></i><i></i></span></summary><nav aria-label="Mobile navigation"><div class="mobile-nav-links">${navLinks.map(([href, label]) => link(href, label)).join("")}${link("/professional-connections", "Connections")}${link("/buy-property", "Buying a home")}${link("/sell-property", "Selling a home")}${link("/contact", "Contact")}</div><div class="mobile-nav-actions">${link(signUp, "Create account", "button button-orange")}${link("/app/sign-in", "Sign in", "button button-light")}</div></nav></details></div></div></header>`;
const footer = () =>
  `<footer class="site-footer"><div class="wrap footer-grid"><div class="footer-brand">${brand("dark", true)}<p>Where real estate agents, loan officers and service professionals connect and work together.</p><small>Preview of the new Render website.<br>Services and availability are being finalized.</small></div><div><h2>For professionals</h2>${link("/for-loan-officers", "Loan officers")}${link("/for-real-estate-agents", "Real estate agents")}${link("/lender-register", "Lender onboarding")}${link("/realtor-register", "Agent onboarding")}${link("/vendor-register", "Service professionals")}</div><div><h2>The workspace</h2>${link("/how-it-works", "How it works")}${link("/lead-management", "Lead management")}${link("/professional-connections", "Connections")}${link("/territories", "Territories")}${link("/app/sign-in", "Member sign in")}</div><div><h2>Your next move</h2>${link("/buy-property", "Buy a home")}${link("/sell-property", "Sell a home")}${link("/refinance-quote", "Explore refinancing")}${link("/resources/mortgage-preapproval-basics", "Preapproval basics")}</div><div><h2>Render</h2>${link("/about", "About us")}${link("/contact", "Contact")}${link("/resources", "Resource library")}${link("/resources/using-render-on-your-phone", "Render on your phone")}</div></div><div class="wrap footer-bottom"><span>© 2026 Render Properties</span><span>Imagery is illustrative.</span></div></footer>`;

// Every site image has a known intrinsic size and WebP derivatives, so the
// browser reserves space (no layout shift) and loads the smallest useful file.
const wide = { width: 1920, height: 1080, widths: [640, 1280, 1920] };
// Round-three photography: 16:9 sources at 1920/1280/640. Anything not listed
// is a 3:2 photo at 1280/640.
const wideNames = ["kitchen-showing", "agents-walkup", "lender-office-laugh", "agent-vacant-home", "cafe-three-way", "mixer-handshake", "reading-tablet", "agent-car-call", "standing-desk-review", "kitchen-table-review", "team-standup", "front-desk-call", "open-house-sign", "lender-signing", "movers-boxes", "patio-coffee", "evening-reply", "report-review", "headshot-session", "phone-contacts", "inspector-roofline", "sidewalk-map"];
// Focal point of each photo (object-position), so cover-cropped heroes and
// cards keep faces in frame and clear of the floating header.
const focus = {
  "kitchen-showing": "62% 30%", "agents-walkup": "60% 45%", "lender-office-laugh": "68% 35%", "agent-vacant-home": "78% 40%",
  "cafe-three-way": "62% 30%", "mixer-handshake": "62% 25%", "reading-tablet": "80% 25%", "agent-car-call": "72% 30%",
  "standing-desk-review": "55% 25%", "kitchen-table-review": "55% 35%", "team-standup": "55% 30%", "front-desk-call": "62% 40%",
  "open-house-sign": "62% 40%", "lender-signing": "75% 25%", "movers-boxes": "60% 25%", "patio-coffee": "50% 40%",
  "evening-reply": "75% 30%", "report-review": "62% 25%", "headshot-session": "70% 40%", "phone-contacts": "50% 40%",
  "inspector-roofline": "62% 25%", "sidewalk-map": "66% 35%", "lender-desk-call": "62% 25%", "agent-lockbox": "62% 55%",
  "inspector-basement": "66% 20%", "couple-paperwork": "45% 30%", "desk-notes": "55% 50%",
};
const photo = { width: 1280, height: 853, widths: [640, 1280] };
const mediaSizes = {
  "connect-handshake": wide,
  "city-aerial": wide,
  "home-exterior": { width: 1920, height: 1072, widths: [640, 1280, 1920] },
  neighborhood: { width: 1280, height: 714, widths: [640, 1280] },
  interior: { width: 1280, height: 859, widths: [640, 1280] },
  "house-detail": { width: 1280, height: 859, widths: [640, 1280] },
};
const image = (src, alt, options = {}) => {
  const name = src.replace("/media/", "").replace(".webp", "");
  const info = mediaSizes[name] ?? (wideNames.includes(name) ? wide : photo);
  const position = focus[name] ? ` style="object-position: ${focus[name]}"` : "";
  const largest = info.widths.at(-1);
  const srcset = info.widths
    .map((w) => `/media/${name}${w === largest ? "" : `-${w}`}.webp ${w}w`)
    .join(", ");
  return `<img src="${e(src)}" srcset="${e(srcset)}" sizes="${options.sizes ?? "(max-width: 700px) 100vw, 50vw"}" width="${info.width}" height="${info.height}" alt="${e(alt)}" ${options.priority ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"${position}${options.className ? ` class="${options.className}"` : ""}>`;
};

const faq = (items, intro = "Straight answers about how Render works today.") =>
  `<section class="faq-section section wrap" aria-labelledby="faq-title" data-reveal><div class="faq-intro"><p class="eyebrow">Questions</p><h2 id="faq-title">Frequently asked questions</h2><p>${e(intro)}</p><p>Still unsure? <a class="text-link" href="/contact">Contact Render</a></p></div><div class="questions">${items.map((item) => `<details><summary>${e(item.question)}</summary><p>${e(item.answer)}</p></details>`).join("")}</div></section>`;
const schema = (items) =>
  `<script type="application/ld+json">${json({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: items.map((item) => ({ "@type": "Question", name: item.question, acceptedAnswer: { "@type": "Answer", text: item.answer } })) })}</script>`;
const articleSchema = (page) =>
  `<script type="application/ld+json">${json({ "@context": "https://schema.org", "@type": "Article", headline: page.heading, description: page.description, datePublished: page.published, dateModified: page.lastModified ?? page.published, author: { "@type": "Organization", name: "Render Properties" }, publisher: { "@type": "Organization", name: "Render Properties" } })}</script>`;
const isGuide = (page) => page.path.startsWith("/resources/");
const longDate = (iso) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const readingMinutes = (page) => {
  const words = [page.intro, page.answer, ...page.sections.flatMap((s) => [s.heading, ...(s.paragraphs ?? []), ...(s.items ?? []).flatMap((i) => [i.title, i.text])]), ...page.faqs.flatMap((f) => [f.question, f.answer])]
    .filter(Boolean)
    .join(" ")
    .split(/\s+/).length;
  return Math.max(2, Math.round(words / 220));
};

function document(page, content, home = false) {
  const shareImage = "/media/social-share.webp";
  const shareAlt = "A real estate agent and a loan officer talking at a kitchen island during a home showing";
  return `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#102f54"><title>${e(page.title)}</title><meta name="description" content="${e(page.description)}"><meta name="robots" content="noindex, nofollow"><meta name="render:last-modified" content="${e(page.lastModified ?? "2026-12-04")}"><meta property="og:title" content="${e(page.title)}"><meta property="og:description" content="${e(page.description)}"><meta property="og:type" content="${isGuide(page) ? "article" : "website"}"><meta property="og:site_name" content="Render Properties"><meta property="og:image" content="${shareImage}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:type" content="image/webp"><meta property="og:image:alt" content="${shareAlt}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${e(page.title)}"><meta name="twitter:description" content="${e(page.description)}"><meta name="twitter:image" content="${shareImage}"><meta name="twitter:image:alt" content="${shareAlt}"><link rel="icon" href="/media/render-logo-icon-64.png" type="image/png"><link rel="stylesheet" href="/marketing/site.css">${page.faqs?.length ? schema(page.faqs) : ""}${isGuide(page) && page.published ? articleSchema(page) : ""}</head><body class="${home ? "home" : isGuide(page) ? "inner-page guide-page" : "inner-page"}">${nav(page.path)}<main id="main">${content}</main>${footer()}<script type="module" src="/marketing/site.js"></script>${page.kind === "inquiry" ? '<script type="module" src="/marketing/inquiry.js"></script>' : ""}</body></html>\n`;
}

const homeFaqs = [
  { question: "What is Render Properties?", answer: "Render is a professional workspace for real estate agents and loan officers. It brings profiles, professional connections, conversations, and assigned lead activity together." },
  { question: "How do agents and loan officers work together?", answer: "Professionals can introduce themselves through their profiles and request a connection. Accepted connections can communicate in the workspace. Loan officers can assign eligible connected agents to leads, with contact sharing controlled separately." },
  { question: "How do I find professionals near me?", answer: "Approved members can search the member directory by city, state or ZIP code and choose a radius from 10 to 500 miles. Results include professionals who chose to publish their listing." },
  { question: "Is the website different from the member workspace?", answer: "Yes. This website explains Render and provides resources. Sign in opens a separate workspace for your profile, connections, messages, and the work available to your role." },
  { question: "Can I use Render on my phone?", answer: "Yes. Render runs in phone and desktop browsers, and you can add it to your Home Screen so it opens like an app. Native iOS and Android apps are not available yet." },
  { question: "Can I control notifications?", answer: "Yes. You can turn device notifications on or off for each phone or computer you use, on supported browsers. Choosing individual notification types is not currently available." },
  { question: "Who reviews new members?", answer: "Anyone can create an account. Professional roles for agents, loan officers and service professionals are requested in the workspace and reviewed before approval." },
  { question: "Does joining guarantee leads or territory rights?", answer: "No. Joining or making a professional connection does not guarantee leads. Lead access, territory availability, and commercial terms must be confirmed separately." },
];

// A phone-framed preview of the member workspace. Sample data only; the
// caption and the role toggle hooks are read by site.js and must stay.
const workspacePreview = () =>
  `<div class="phone-scene"><div class="phone" aria-label="Illustrative workspace preview"><div class="phone-screen"><div class="demo-top"><img src="/media/render-logo-mark-light.webp" width="24" height="24" alt=""><span>Overview</span><span class="demo-avatar">JE</span></div><div class="demo-content"><p class="demo-greeting">Good morning</p><h2>Jordan Ellis</h2><div class="demo-tabs" aria-label="Preview a workspace role"><button type="button" data-role-preview="lender" aria-pressed="true">Loan officer</button><button type="button" data-role-preview="agent" aria-pressed="false">Agent</button></div><div data-role-panel="lender"><div class="demo-summary"><div><strong>3</strong><span>Active leads</span></div><div><strong>8</strong><span>Connections</span></div></div><p class="demo-label">Next up</p><div class="demo-task"><span class="demo-initial blue">AL</span><div><strong>Review a new lead</strong><span>Home purchase · Charlotte</span></div></div><div class="demo-task"><span class="demo-initial orange">MC</span><div><strong>Morgan wants to connect</strong><span>Real estate agent</span></div></div></div><div data-role-panel="agent" hidden><div class="demo-summary"><div><strong>2</strong><span>Assigned leads</span></div><div><strong>6</strong><span>Connections</span></div></div><p class="demo-label">Next up</p><div class="demo-task"><span class="demo-initial blue">JL</span><div><strong>Check an assigned lead</strong><span>Home search · Charlotte</span></div></div><div class="demo-task"><span class="demo-initial orange">TS</span><div><strong>Reply to Taylor</strong><span>Loan officer</span></div></div></div><div class="demo-tabbar" aria-hidden="true"><span class="is-on"></span><span></span><span></span><span></span></div></div></div></div><div class="float-chip chip-top" aria-hidden="true"><span class="chip-dot"></span><div><strong>Search nearby</strong><span>Charlotte, NC · 25 mi</span></div></div><div class="float-chip chip-bottom" aria-hidden="true"><span class="mini-avatar">MC</span><div><strong>New message</strong><span>Morgan · Real estate agent</span></div></div><p class="demo-caption">Illustrative workspace with sample data</p></div>`;

const guides = allPages.filter(isGuide);
const guideCard = (page, sizes = "(max-width: 900px) 100vw, 33vw") =>
  `<article class="guide-card" data-stagger><a href="${page.path}" class="guide-image" tabindex="-1" aria-hidden="true">${image(page.heroImage, "", { sizes })}</a><p class="guide-meta">${e(page.eyebrow)} · ${readingMinutes(page)} min read</p><h3>${link(page.path, page.heading)}</h3><p>${e(page.description)}</p></article>`;
const guideGrid = (list) => `<div class="guide-grid">${list.map((page) => guideCard(page)).join("")}</div>`;
const featuredGuides = [
  "/resources/building-an-agent-referral-network",
  "/resources/evaluating-lead-programs",
  "/resources/responding-to-new-leads",
].map((path) => guides.find((page) => page.path === path));
const guideLibrary = () => {
  const groups = [
    ["professionals", "For agents and loan officers", "Partnerships, leads, outreach and profiles."],
    ["homeowners", "For buyers, sellers and homeowners", "Plain-language guides to the decisions behind a move."],
    ["render", "Using Render", "Getting the most from the workspace on any device."],
  ];
  return groups
    .map(([category, title, text]) => {
      const list = guides.filter((page) => page.category === category);
      return list.length
        ? `<section class="library-group wrap" aria-labelledby="library-${category}" data-reveal><div class="library-heading"><h2 id="library-${category}">${e(title)}</h2><p>${e(text)} <span class="count">${list.length} ${list.length === 1 ? "guide" : "guides"}</span></p></div>${guideGrid(list)}</section>`
        : "";
    })
    .join("");
};

const home = {
  path: "/",
  title: "Render Properties | Where Loan Officers and Agents Connect",
  description:
    "Render is the workspace where loan officers, real estate agents and service professionals find each other nearby, connect, message and work shared leads.",
  faqs: homeFaqs,
};

const features = [
  [icons.pin, "Find professionals near you", "Search by city, state or ZIP code within 10 to 500 miles. Results show the agents, loan officers and service professionals who chose to be listed.", "/professional-connections", "How discovery works"],
  [icons.people, "Connect on your terms", "Send a request, accept or decline the ones you receive, and disconnect at any time.", "/professional-connections", "About connections"],
  [icons.chat, "Message your connections", "Conversations with accepted connections stay in one place on every device.", "/how-it-works", "See how it works"],
  [icons.list, "Work shared leads", "Loan officers can assign leads to connected agents. Status and private notes stay with the lead.", "/lead-management", "About lead management"],
  [icons.bell, "Updates on your phone", "Turn device notifications on or off for each phone or computer you use, on supported browsers.", "#on-your-phone", "Set it up on your phone"],
];
const featureList = () =>
  `<ul class="feature-list">${features.map(([glyph, title, text, href, label]) => `<li data-stagger><span class="feature-icon">${glyph}</span><div><h3>${title}</h3><p>${text}</p>${link(href, label, "text-link")}</div></li>`).join("")}</ul>`;

const homepage = `<section class="hero hero-home"><div class="hero-media" data-parallax>${image("/media/kitchen-showing.webp", "A real estate agent and a loan officer laughing together at a kitchen island during a home showing", { priority: true, sizes: "100vw" })}</div><div class="wrap hero-inner"><div class="hero-copy" data-hero><p class="eyebrow eyebrow-light">For loan officers and real estate agents</p><h1>Where loan officers and agents <span class="accent">connect.</span></h1><p class="hero-description">Render is a workspace where loan officers, real estate agents and service professionals find each other nearby, connect, message and work shared leads, from a phone or a desktop.</p><div class="button-row">${link(signUp, "Create your account", "button button-orange button-lg")}${link("#on-your-phone", "Put it on your phone", "button button-glass button-lg")}</div><p class="hero-signin">Already a member? ${link("/app/sign-in", "Sign in")}</p></div></div><div class="wrap hero-proof" data-hero><ul class="proof-bar">${[
  [icons.pin, "Search by city, state or ZIP"],
  [icons.people, "Connect and message partners"],
  [icons.list, "Assign and track shared leads"],
].map(([glyph, text]) => `<li>${glyph}<span>${text}</span></li>`).join("")}</ul></div></section>
<section class="section wrap" id="how" aria-labelledby="how-title" data-reveal><div class="section-heading centered"><p class="eyebrow">Getting started</p><h2 id="how-title">Three steps to your first connection.</h2><p>Setting up takes a few minutes. You can finish your profile later from any device.</p></div><ol class="steps">${[
  ["Create your account", "Sign up with your email address and confirm it from your inbox."],
  ["Build your profile", "Add your company, service area and contact details, then request the loan officer, agent or service professional role. Render reviews each request."],
  ["Connect and get to work", "Search for professionals near you, send connection requests and message the people who accept."],
].map(([title, text], n) => `<li data-stagger><span class="step-number" aria-hidden="true">0${n + 1}</span><h3>${title}</h3><p>${text}</p></li>`).join("")}</ol><div class="center-cta">${link(signUp, "Create your account", "button button-dark button-lg")}</div></section>
<section class="section section-tint" aria-labelledby="inside-title"><div class="wrap workspace-split"><div class="workspace-visual" data-reveal>${workspacePreview()}</div><div class="workspace-copy" data-reveal><p class="eyebrow">Inside the workspace</p><h2 id="inside-title">Everything a partnership needs, in one account.</h2><p class="lead">Location-first search, connections, messages and shared leads. Built for the way loan officers and agents actually work together.</p>${featureList()}</div></div></section>
<section class="section wrap" aria-labelledby="roles-title" data-reveal><div class="section-heading heading-row"><div><p class="eyebrow">Who it is for</p><h2 id="roles-title">Built for every side of the deal.</h2></div><p>Each role gets the tools that fit its part of the transaction, in the same shared workspace.</p></div><div class="role-grid">${[
  ["/media/lender-desk-call.webp", "A loan officer on a phone call at his office desk", "Loan officers", "Grow your agent network and keep assigned leads moving.", "/for-loan-officers", "/lender-register"],
  ["/media/agent-lockbox.webp", "A real estate agent opening a lockbox at the front door of a brick house", "Real estate agents", "Show up in local searches and stay close to the lenders you work with.", "/for-real-estate-agents", "/realtor-register"],
  ["/media/inspector-basement.webp", "A home inspector taking notes in a basement utility room", "Service professionals", "Inspectors, title, movers and other vendors can be found by the professionals they serve.", "/vendor-register", "/vendor-register"],
].map(([src, alt, title, text, learn, start]) => `<article class="role-card" data-stagger>${image(src, alt, { sizes: "(max-width: 900px) 100vw, 33vw" })}<div class="role-content"><h3>${title}</h3><p>${text}</p><div class="role-links">${link(learn === start ? signUp : learn, learn === start ? "Create your account" : "Learn more", "button button-glass")}${link(start, "Getting started", "text-link text-link-light")}</div></div></article>`).join("")}</div></section>
<section class="phone-band" id="on-your-phone" aria-labelledby="phone-title" data-reveal><div class="phone-band-media" data-parallax>${image("/media/city-aerial.webp", "", { sizes: "100vw" })}</div><div class="wrap phone-band-inner"><div class="phone-band-copy"><p class="eyebrow eyebrow-light">Render on your phone</p><h2 id="phone-title">Add Render to your Home Screen.</h2><p>There is nothing to download from an app store. Open Render in your phone’s browser, add it to your Home Screen, and it opens full screen like any other app. Native iOS and Android apps are not available yet.</p><div class="button-row">${link(signUp, "Create your account", "button button-orange button-lg")}${link("/app/", "Open Render", "button button-glass button-lg")}</div></div><div class="install-cards"><article class="install-card" data-stagger>${icons.phone}<h3>iPhone and iPad</h3><ol><li>Open Render in Safari.</li><li>Tap the Share button.</li><li>Choose Add to Home Screen.</li></ol></article><article class="install-card" data-stagger>${icons.phone}<h3>Android</h3><ol><li>Open Render in Chrome.</li><li>Tap the menu button.</li><li>Choose Install app or Add to Home screen.</li></ol></article></div></div></section>
<section class="section wrap" aria-labelledby="homeowners-title" data-reveal><div class="section-heading heading-row"><div><p class="eyebrow">Buying, selling or refinancing</p><h2 id="homeowners-title">Planning a move?</h2></div><p>Read what to expect and the questions worth asking. Online inquiry forms are not open yet.</p></div><div class="journey-grid">${[
  ["/buy-property", "Buy a home", "What to prepare before you start looking.", "/media/home-exterior.webp", "A modern home at dusk"],
  ["/sell-property", "Sell a home", "How to plan the steps before you list.", "/media/neighborhood.webp", "A tree-lined residential neighborhood"],
  ["/refinance-quote", "Explore refinancing", "Questions to ask about a new loan.", "/media/couple-paperwork.webp", "A couple reviewing mortgage paperwork at their dining table"],
].map(([href, title, text, src, alt]) => `<a class="journey-card" href="${href}" data-stagger>${image(src, alt, { sizes: "(max-width: 900px) 100vw, 33vw" })}<div><h3>${title}</h3><p>${text}</p></div></a>`).join("")}</div></section>
<section class="section section-tint" aria-labelledby="guides-title" data-reveal><div class="wrap"><div class="section-heading heading-row"><div><p class="eyebrow">Resources</p><h2 id="guides-title">Guides for the work ahead.</h2></div>${link("/resources", `Browse all ${guides.length} guides`, "button button-light")}</div>${guideGrid(featuredGuides)}</div></section>${faq(homeFaqs)}
<section class="closing" data-reveal><div class="closing-media" data-parallax>${image("/media/agents-walkup.webp", "A real estate agent and a loan officer walking up to a house at golden hour", { sizes: "100vw" })}</div><div class="wrap closing-inner"><div class="closing-copy"><p class="eyebrow eyebrow-light">Join Render</p><h2>Your next connection starts here.</h2><p>Create your account, request your role and add Render to your phone.</p><div class="button-row">${link(signUp, "Create your account", "button button-orange button-lg")}${link("/lender-register", "I’m a loan officer", "button button-glass")}${link("/realtor-register", "I’m an agent", "button button-glass")}</div></div></div></section>`;

function inquiry(kind) {
  return `<section class="inquiry-section wrap section" id="inquiry"><div><p class="eyebrow">Start a conversation</p><h2>Tell us about<br>your next move.</h2><p>Share your contact information and general location. Please leave financial account numbers and sensitive financial details out of this form.</p></div><form class="inquiry-form" data-inquiry-form="${kind}" aria-describedby="inquiry-status"><p id="inquiry-status" class="inquiry-status" data-inquiry-status role="status" aria-live="polite">Inquiry forms are not available in this preview.</p><fieldset disabled><legend>Your inquiry</legend><div class="inquiry-grid"><label>Your name<input name="name" autocomplete="name" maxlength="120" required></label><label>Email address<input type="email" name="email" autocomplete="email" maxlength="254" required></label><label>Phone number <small>Optional</small><input type="tel" name="phone" autocomplete="tel" maxlength="40"></label><label>City <small>Optional</small><input name="city" autocomplete="address-level2" maxlength="100"></label><label>State <small>Optional</small><input name="state" autocomplete="address-level1" maxlength="100"></label><label>ZIP or postal code <small>Optional</small><input name="postalCode" autocomplete="postal-code" maxlength="20"></label></div><label class="inquiry-consent"><input type="checkbox" name="consent" required><span>I agree that Render may use these details to contact me about my inquiry.</span></label><div data-challenge></div><button class="button button-blue" type="submit">Send inquiry</button></fieldset><noscript>JavaScript is required to complete verification and send an inquiry.</noscript></form></section>`;
}

// Items render as a numbered sequence only when the section says it is one;
// categories and questions render as plain, unnumbered points.
const items = (section) =>
  section.items
    ? section.sequence
      ? `<ol class="content-steps">${section.items.map((item, n) => `<li data-stagger><span class="step-number" aria-hidden="true">${String(n + 1).padStart(2, "0")}</span><h3>${e(item.title)}</h3><p>${e(item.text)}</p></li>`).join("")}</ol>`
      : `<ul class="content-points">${section.items.map((item) => `<li data-stagger><h3>${e(item.title)}</h3><p>${e(item.text)}</p></li>`).join("")}</ul>`
    : "";

function inner(page) {
  const article = isGuide(page);
  const consumer = page.kind === "inquiry";
  const crumbs = `<nav class="breadcrumb wrap" aria-label="Breadcrumb"><a data-seo-breadcrumb href="/">Home</a>${article ? '<a data-seo-breadcrumb href="/resources">Resources</a>' : ""}<span data-seo-breadcrumb aria-current="page">${e(page.eyebrow)}</span></nav>`;
  const sections = page.sections
    .map(
      (section, i) =>
        `<section class="content-section${article ? "" : " wrap"}" aria-labelledby="section-${i}" data-reveal><div class="content-heading"><h2 id="section-${i}">${e(section.heading)}</h2></div><div class="content-body">${(section.paragraphs ?? []).map((p) => `<p>${e(p)}</p>`).join("")}${items(section)}</div></section>`,
    )
    .join("");
  const actions = consumer
    ? link("#inquiry", "Start an inquiry", "button button-orange button-lg")
    : article
      ? ""
      : `${link(signUp, "Create your account", "button button-orange button-lg")}${link("#learn-more", "Explore the details", "button button-glass button-lg")}`;
  const byline = article
    ? `<p class="byline"><span>By ${e(page.author ?? "Render Properties team")}</span><span>Published <time datetime="${e(page.published)}">${longDate(page.published)}</time></span>${page.lastModified && page.lastModified !== page.published ? `<span>Updated <time datetime="${e(page.lastModified)}">${longDate(page.lastModified)}</time></span>` : ""}<span>${readingMinutes(page)} min read</span></p>`
    : "";
  const ctaSecondary =
    consumer || page.cta.href === signUp
      ? ""
      : link(signUp, "Create your account", "button button-glass");
  const answer = page.answer
    ? `<aside class="answer" aria-label="In short" data-reveal><p class="answer-label">In short</p><p>${e(page.answer)}</p></aside>`
    : "";
  const body = article
    ? `<div id="learn-more" class="article-layout wrap"><article class="article-content">${answer}${sections}</article><aside class="article-aside" aria-label="Related guides"><div class="aside-card"><p class="aside-title">Keep reading</p>${page.related.map((item) => link(item.href, item.label, "aside-link")).join("")}</div></aside></div>`
    : `<div id="learn-more" class="page-content">${sections}</div>`;
  const library = page.path === "/resources" ? `<div class="resource-library" id="library">${guideLibrary()}</div>` : "";
  return `<section class="page-masthead${article ? " masthead-article" : ""}"><div class="page-backdrop" data-parallax>${image(page.heroImage, page.imageAlt, { priority: true, sizes: "100vw" })}</div><div class="wrap masthead-inner"><div class="page-title" data-hero><p class="eyebrow eyebrow-light">${e(page.eyebrow)}</p><h1>${e(page.heading)}</h1><p>${e(page.intro)}</p>${byline}${actions ? `<div class="button-row">${actions}</div>` : ""}</div></div></section>${crumbs}${body}${library}${consumer ? inquiry(page.inquiryKind) : ""}${page.sources?.length ? `<section class="sources wrap"><h2>Sources and further reading</h2><ul class="source-links">${page.sources.map((source) => `<li>${link(source.href, source.label, "text-link")}</li>`).join("")}</ul><p>General educational information, not legal or financial advice. A qualified professional can help you evaluate your circumstances.</p></section>` : ""}${faq(page.faqs, article ? "Quick answers to the questions this guide covers." : "Straight answers about how Render works today.")}${article ? "" : `<section class="related-section wrap"><h2>Keep exploring</h2><div>${page.related.map((item) => link(item.href, item.label, "related-link")).join("")}</div></section>`}<section class="page-cta" data-reveal><div class="wrap page-cta-inner"><div><p class="eyebrow eyebrow-light">Your next step</p><h2>${e(page.cta.title)}</h2><p>${e(page.cta.text)}</p></div><div class="button-row">${link(page.cta.href, page.cta.label, "button button-orange button-lg")}${ctaSecondary}</div></div></section>`;
}

await mkdir(output, { recursive: true });
await writeFile(join(output, "index.html"), document(home, homepage, true));
for (const page of allPages) {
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
    `<section class="not-found wrap"><p class="eyebrow">Page not found</p><h1>This page isn’t here.</h1><p>It may have moved, or the link may be incorrect.</p><div class="button-row">${link("/", "Back to Render", "button button-dark")}${link("/resources", "Browse resources", "button button-light")}${link("/app/sign-in", "Sign in", "button button-light")}</div></section>`,
  ),
);
console.log(
  `Generated ${pages.length + 1} routed public HTML pages and the 404 template.`,
);

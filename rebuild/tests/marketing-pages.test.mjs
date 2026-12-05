import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { pages } from '../scripts/marketing-content.mjs'

const expectedPaths = [
  '/for-loan-officers', '/for-real-estate-agents', '/how-it-works', '/lead-management', '/professional-connections', '/territories',
  '/resources', '/resources/lead-follow-up', '/resources/lender-agent-collaboration', '/resources/understanding-refinancing',
  '/about', '/contact', '/buy-property', '/sell-property', '/refinance-quote', '/realtor-register', '/lender-register', '/vendor-register',
  '/resources/building-an-agent-referral-network', '/resources/responding-to-new-leads',
  '/resources/evaluating-lead-programs', '/resources/writing-a-professional-profile',
  '/resources/contact-consent-and-outreach', '/resources/working-with-service-professionals',
  '/resources/mortgage-preapproval-basics', '/resources/preparing-to-buy-a-home',
  '/resources/preparing-to-sell-a-home', '/resources/using-render-on-your-phone',
]
const originalPaths = ['/buy-property', '/sell-property', '/refinance-quote', '/realtor-register', '/lender-register', '/vendor-register']
const inquiryKinds = new Map([['/buy-property','buyer'],['/sell-property','seller'],['/refinance-quote','refinance']])
const origin = 'https://preview.example'
const validPaths = new Set(['/', ...expectedPaths])
const htmlPath = path => new URL(`../public/marketing/${path === '/' ? 'index' : path.slice(1)}.html`, import.meta.url)
const htmlFor = path => readFile(htmlPath(path), 'utf8')
const entities = { amp:'&', lt:'<', gt:'>', quot:'"', apos:"'", nbsp:' ' }
function decode(value) {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, entity) => {
    if (entity[0] === '#') {
      const n = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2),16) : parseInt(entity.slice(1),10)
      return Number.isFinite(n) && n <= 0x10ffff ? String.fromCodePoint(n) : all
    }
    return entities[entity.toLowerCase()] ?? all
  })
}
const text = value => decode(value.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim()
function oneMatch(html, expression, label) {
  const matches = [...html.matchAll(expression)]
  assert.equal(matches.length, 1, `Expected one ${label}; found ${matches.length}`)
  return text(matches[0][1])
}
function findFaqNodes(value) {
  if (Array.isArray(value)) return value.flatMap(findFaqNodes)
  if (!value || typeof value !== 'object') return []
  const self = value['@type'] === 'FAQPage' || (Array.isArray(value['@type']) && value['@type'].includes('FAQPage')) ? [value] : []
  return [...self, ...Object.values(value).flatMap(findFaqNodes)]
}

test('manifest includes all expected distinct public pages', () => {
  assert.equal(pages.length, expectedPaths.length)
  assert.deepEqual(new Set(pages.map(page => page.path)), new Set(expectedPaths))
})

test('every generated page has distinct complete metadata and declares the preview noindex', async () => {
  const titles = new Set(), descriptions = new Set(), headings = new Set()
  for (const path of ['/', ...expectedPaths]) {
    const html = await htmlFor(path)
    const title = oneMatch(html, /<title\b[^>]*>([\s\S]*?)<\/title>/gi, `${path} title`)
    const description = oneMatch(html, /<meta\s+name="description"\s+content="([^"]+)"\s*\/?\s*>/gi, `${path} description`)
    const heading = oneMatch(html, /<h1\b[^>]*>([\s\S]*?)<\/h1>/gi, `${path} heading`)
    for (const [value, existing, type] of [[title,titles,'title'],[description,descriptions,'description'],[heading,headings,'H1']]) {
      assert.ok(value, `${path} has an empty ${type}`)
      assert.equal(existing.has(value),false,`${path} has a duplicate ${type}`)
      existing.add(value)
    }
    assert.match(html, /<meta\s+name="robots"\s+content="noindex,\s*nofollow"\s*\/?\s*>/i, `${path} must remain noindex`)
    assert.match(html, /Preview of the new Render website/)
    if (path !== '/') assert.match(html, /aria-label="Breadcrumb"/)
  }
})

test('visible questions and answers match each page FAQ structured data', async () => {
  for (const page of pages) {
    const html = await htmlFor(page.path)
    const visible = [...html.matchAll(/<details\b[^>]*>\s*<summary\b[^>]*>([^<]*)<\/summary>\s*<p\b[^>]*>([^<]*)<\/p>\s*<\/details>/gi)].map(match => ({question:text(match[1]),answer:text(match[2])}))
    assert.deepEqual(visible, page.faqs, `${page.path} visible FAQ differs from its content`)
    const scripts = [...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)]
    const faqNodes = scripts.flatMap(script => findFaqNodes(JSON.parse(script[1])))
    assert.equal(faqNodes.length, 1, `${page.path} needs one FAQPage`)
    const structured = faqNodes[0].mainEntity.map(item => ({ question:text(item.name), answer:text(item.acceptedAnswer.text) }))
    assert.deepEqual(structured, visible, `${page.path} FAQ structured data must match visible content`)
  }
})

test('homepage keeps links to the original public pages', async () => {
  const html = await htmlFor('/')
  for (const path of originalPaths) assert.ok(html.includes(`href="${path}"`), `missing homepage link: ${path}`)
})

test('public page links target known pages, the workspace, or a valid local anchor', async () => {
  for (const path of ['/', ...expectedPaths]) {
    const html = await htmlFor(path)
    for (const match of html.matchAll(/<a\b[^>]*\bhref="([^"]+)"/gi)) {
      const href = decode(match[1])
      if (/^(?:mailto:|tel:|https?:\/\/)/i.test(href) && !href.startsWith(origin)) continue
      const target = new URL(href, `${origin}${path}`)
      assert.equal(target.origin, origin, `${path} has an unexpected URL: ${href}`)
      assert.ok(validPaths.has(target.pathname) || target.pathname === '/app' || target.pathname.startsWith('/app/'), `${path} links to unknown route ${href}`)
      if (target.hash && target.pathname === path) {
        const anchor = decodeURIComponent(target.hash.slice(1))
        assert.ok(html.includes(`id="${anchor}"`), `${path} links to missing anchor ${href}`)
      }
    }
  }
})

test('consumer inquiry forms retain protected disabled defaults and script hooks', async () => {
  for (const [path,kind] of inquiryKinds) {
    const html = await htmlFor(path)
    assert.match(html, /inquiry forms are not available/i)
    assert.match(html, /<fieldset disabled>/)
    assert.match(html, /name="consent" required/)
    assert.ok(html.includes(`data-inquiry-form="${kind}"`), `${path} has the wrong inquiry kind`)
    assert.match(html, /data-inquiry-status/)
    assert.match(html, /data-challenge/)
    assert.match(html, /src="\/marketing\/inquiry\.js"/)
  }
})

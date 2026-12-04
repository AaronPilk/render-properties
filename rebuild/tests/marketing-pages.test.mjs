import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const pages = ['buy-property', 'sell-property', 'refinance-quote', 'realtor-register', 'lender-register', 'vendor-register']

test('each public page has distinct metadata and declares the preview noindex', async () => {
  const titles = new Set()
  const descriptions = new Set()
  for (const slug of pages) {
    const html = await readFile(new URL(`../public/marketing/${slug}.html`, import.meta.url), 'utf8')
    const title = html.match(/<title>([^<]+)<\/title>/)?.[1]
    const description = html.match(/<meta name="description" content="([^"]+)">/)?.[1]
    assert.ok(title, `${slug} needs a title`)
    assert.ok(description, `${slug} needs a description`)
    assert.equal(titles.has(title), false, `${slug} has a duplicate title`)
    assert.equal(descriptions.has(description), false, `${slug} has a duplicate description`)
    titles.add(title)
    descriptions.add(description)
    assert.match(html, /<meta name="robots" content="noindex, nofollow">/)
    assert.match(html, /Preview of the new Render website/)
    assert.equal((html.match(/<h1>/g) ?? []).length, 1)
    assert.match(html, /aria-label="Breadcrumb"/)
  }
})

test('homepage links to each of the six public paths', async () => {
  const html = await readFile(new URL('../public/marketing/index.html', import.meta.url), 'utf8')
  for (const slug of pages) assert.ok(html.includes(`href="/${slug}"`), `missing homepage link: ${slug}`)
})

test('consumer pages keep inquiry forms disabled before protected configuration', async () => {
  for (const slug of pages.slice(0, 3)) {
    const html = await readFile(new URL(`../public/marketing/${slug}.html`, import.meta.url), 'utf8')
    assert.match(html, /inquiry forms are not available/i)
    assert.match(html, /<fieldset disabled>/)
    assert.match(html, /name="consent" required/)
  }
})

import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

// Mask comments and strings for finding syntax; keep a comment-free copy to read literals.
function lexicalViews(source) {
  const plain = source.split(''), mask = source.split('')
  let state = 'code'
  for (let i = 0; i < source.length; i++) {
    const c = source[i], n = source[i + 1]
    if (state === 'code') {
      if (c === "'" || c === '"') { state = c; mask[i] = ' ' }
      else if ((c === '/' && (n === '/' || n === '*')) || c === '#') {
        state = n === '*' && c === '/' ? 'block' : 'line'
        plain[i] = mask[i] = ' '
        if (c === '/') { i++; plain[i] = mask[i] = ' ' }
      }
    } else if (state === 'line') {
      if (c === '\n') state = 'code'
      else plain[i] = mask[i] = ' '
    } else if (state === 'block') {
      if (c === '*' && n === '/') { plain[i] = mask[i] = ' '; i++; plain[i] = mask[i] = ' '; state = 'code' }
      else if (c !== '\n') plain[i] = mask[i] = ' '
    } else {
      if (c !== '\n') mask[i] = ' '
      if (c === '\\') { i++; if (i < source.length && source[i] !== '\n') mask[i] = ' ' }
      else if (c === state) state = 'code'
    }
  }
  return { plain: plain.join(''), mask: mask.join('') }
}

function matchingBrace(mask, start) {
  let depth = 0
  for (let i = start; i < mask.length; i++) {
    if (mask[i] === '{') depth++
    else if (mask[i] === '}' && --depth === 0) return i
  }
  return -1
}

function routeGroups(plain, mask) {
  const groups = [], warnings = []
  for (const match of mask.matchAll(/\bRoute::group\s*\(/g)) {
    const start = match.index
    const functionMatch = /\bfunction\s*\([^)]*\)\s*\{/.exec(mask.slice(start + match[0].length))
    if (!functionMatch || functionMatch.index > 2000) { warnings.push(`Unresolved group near line ${lineNumber(mask, start)}`); continue }
    const open = start + match[0].length + functionMatch.index + functionMatch[0].lastIndexOf('{')
    const close = matchingBrace(mask, open)
    if (close < 0) { warnings.push(`Unclosed group near line ${lineNumber(mask, start)}`); continue }
    const header = plain.slice(start, open)
    const prefix = /['"]prefix['"]\s*=>\s*['"]([^'"\\]*)['"]/.exec(header)
    const middleware = /['"]middleware['"]\s*=>\s*(\[[^\]]*\]|['"][^'"]*['"])/.exec(header)
    const uncertain = (/['"]prefix['"]\s*=>/.test(header) && !prefix) || (/['"]middleware['"]\s*=>/.test(header) && !middleware)
    groups.push({ open, close, prefix: prefix?.[1] ?? '', middleware: middleware?.[1] ?? '', uncertain })
  }
  return { groups, warnings }
}
function lineNumber(source, offset) { return source.slice(0, offset).split('\n').length }
function pathWithPrefixes(groups, path) {
  const prefix = groups.map((group) => group.prefix.replace(/^\/+|\/+$/g, '')).filter(Boolean).join('/')
  const suffix = path.startsWith('/') ? path : '/' + path
  return prefix ? '/' + prefix + suffix : suffix
}

export function extractLegacyRoutes(source) {
  const { plain, mask } = lexicalViews(source)
  const { groups, warnings } = routeGroups(plain, mask)
  const routes = []
  for (const match of mask.matchAll(/\bRoute::(get|match)\s*\(/gi)) {
    const args = plain.slice(match.index + match[0].length)
    let literal
    if (match[1].toLowerCase() === 'get') literal = /^\s*(['"])([^'"\\]*)\1/.exec(args)?.[2]
    else {
      const parsed = /^\s*(\[[^\]]*\]|array\s*\([^)]*\))\s*,\s*(['"])([^'"\\]*)\2/i.exec(args)
      if (!parsed || !/['"]GET['"]/i.test(parsed[1])) continue
      literal = parsed[3]
    }
    if (literal === undefined || !/^[A-Za-z0-9_./{}?!-]*$/.test(literal)) { warnings.push(`Unsupported path literal near line ${lineNumber(mask, match.index)}`); continue }
    const enclosing = groups.filter((group) => group.open < match.index && match.index < group.close)
    const scope = enclosing.some((group) => group.uncertain) ? 'group-unresolved' : enclosing.some((group) => /['"](?:auth|can:admin)['"]/.test(group.middleware)) ? 'auth-group' : 'no-auth-group-detected'
    routes.push({ pathTemplate: pathWithPrefixes(enclosing, literal), sourceLine: lineNumber(mask, match.index), scope })
  }
  if (/\bAuth::routes\s*\(/.test(mask)) warnings.push('Auth::routes() generates routes that this utility does not enumerate.')
  if (/\bRoute::(?:prefix|middleware|controller|resource|resources|apiResource)\s*\(/.test(mask)) warnings.push('Fluent groups, resource routes or chained middleware may be omitted; inspect those declarations manually.')
  return { routes, warnings }
}

export function extractRebuildPublicPaths(source) {
  const match = /\bconst\s+publicPages\s*=\s*new\s+Set\s*\(\s*\[([^\]]*)\]\s*\)/.exec(source)
  if (!match || !/url\.pathname\s*===\s*['"]\/['"]/.test(source)) throw new Error('Could not identify the rebuild public route list; inspect worker/index.ts manually.')
  const paths = [...match[1].matchAll(/['"](\/[^'"\\]*)['"]/g)].map((item) => item[1])
  // Fail closed if a future edit makes this a computed list.
  if (match[1].replace(/['"]\/[^'"\\]*['"]|[\s,]/g, '') || !paths.length) throw new Error('Rebuild public routes are not a literal list; update the inventory utility.')
  return ['/', ...paths]
}

export function buildInventory(legacySource, rebuildSource) {
  const { routes, warnings } = extractLegacyRoutes(legacySource)
  const rebuildPaths = extractRebuildPublicPaths(rebuildSource)
  const publicSet = new Set(rebuildPaths)
  return {
    description: 'Route declarations only; scope, indexability, content equivalence and safe redirects require manual verification. No URLs were requested.',
    rebuildPublicPaths: rebuildPaths,
    legacyRoutes: routes.map((route) => ({ ...route, comparison: !warnings.some((warning) => /(?:Unresolved|Unclosed) group/.test(warning)) && route.scope === 'no-auth-group-detected' && !route.pathTemplate.includes('{') && publicSet.has(route.pathTemplate) ? 'same-literal-path-in-rebuild-review-content' : 'manual-review-no-destination-proposed' })),
    warnings,
  }
}

async function main() {
  const legacyPath = process.argv[2] ?? fileURLToPath(new URL('../../handoff/source/extracted/render-properties/routes/web.php', import.meta.url))
  const rebuildPath = process.argv[3] ?? fileURLToPath(new URL('../worker/index.ts', import.meta.url))
  const [legacy, rebuild] = await Promise.all([readFile(legacyPath, 'utf8'), readFile(rebuildPath, 'utf8')])
  process.stdout.write(JSON.stringify(buildInventory(legacy, rebuild), null, 2) + '\n')
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((error) => { console.error(error.message); process.exitCode = 1 })

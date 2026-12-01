import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'))
const source = ts.createSourceFile('App.tsx', readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
const paths = new Set()
function walk(node, parent = '') {
  const tag = ts.isJsxElement(node) ? node.openingElement : ts.isJsxSelfClosingElement(node) ? node : null
  if (tag && tag.tagName.getText(source) === 'Route') {
    const attr = tag.attributes.properties.find(p => ts.isJsxAttribute(p) && p.name.getText(source) === 'path')
    const path = attr?.initializer && ts.isStringLiteral(attr.initializer) ? attr.initializer.text : ''
    if (path === '*' || path.startsWith('/dev/')) return
    const full = path.startsWith('/') ? path : path ? `${parent.replace(/\/$/, '')}/${path}` : parent
    if (path) paths.add(full)
    if (ts.isJsxElement(node)) for (const child of node.children) walk(child, full)
    return
  }
  ts.forEachChild(node, child => walk(child, parent))
}
walk(source)
const response = path => config.routes.find(r => r.src && new RegExp(r.src, r.caseSensitive ? '' : 'i').test(new URL('https://test.invalid' + path).pathname))
assert.equal(config.routes[1].handle, 'filesystem', 'Assets must resolve before SPA fallback')
let validCases = 0
for (const path of paths) {
  const concrete = path.replace(':slug', 'cvjecarna').replace(/:[^/]+/g, 'example.id')
  for (const url of [concrete, `${concrete.replace(/\/$/, '')}/`, `${concrete}?preview=1`, `${concrete.replace(/\/$/, '')}//`, concrete.toUpperCase()]) {
    const route = response(url)
    assert.equal(route?.dest, '/index.html', `Missing SPA destination for ${url}`)
    assert.equal(route?.status ?? 200, 200, `Existing route must not be 404: ${url}`)
    validCases++
  }
}
for (const path of ['/ne-postoji', '/lrc/ne-postoji', '/interijeri/ne-postoji', '/web-atelier/ne-postoji', '/admin/ne-postoji', '/admin/settings/extra', '/vr', '/vr/id', '/VR/00000000-0000-4000-8000-000000000001/', '/vr/id/extra', '/pracenje-projekta/token/extra', '/dev/web-atelier', '/assets/missing.js', '/missing.png', '/web-atelier/demo/ne-postoji']) {
  const route = response(path)
  assert.equal(route?.status, 404, path)
  assert.equal(route?.dest, '/index.html', path)
  assert.equal(route?.headers?.['X-Robots-Tag'], 'noindex', path)
}
const demoSource = readFileSync(new URL('../src/lib/webAtelierDemos.ts', import.meta.url), 'utf8')
const slugs = demoSource.match(/WEB_ATELIER_DEMO_SLUGS = \[(.*?)\]/)[1].match(/'([^']+)'/g).map(s => s.slice(1, -1))
for (const slug of slugs) assert.equal(response('/web-atelier/demo/' + slug)?.status ?? 200, 200, slug)
assert.equal(response('/sluzbeni-cjenik').status, 308)
assert.equal(response('/sluzbeni-cjenik/').headers.Location, 'https://cjenici.parra.hr/javno/ani-s-studio')
console.log(`PASS: ${paths.size} production route patterns, ${validCases} valid URL variants, 15 unknown URLs and all demo slugs, pricing redirect and filesystem order.`)

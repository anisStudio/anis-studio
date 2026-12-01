// Actual Edge handler, synthetic credentials and intercepted fetch only.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
let handler,
  adminAllowed = false,
  publicImage = false,
  calls = []
const userId = '22222222-2222-4222-8222-222222222222'
const fakeFetch = async (url, options = {}) => {
  calls.push({ url, options })
  if (url.endsWith('/auth/v1/user')) return Response.json({ id: userId })
  if (url.endsWith('/rpc/is_admin')) {
    assert.equal(options.headers.Authorization, 'Bearer synthetic-user-jwt')
    return Response.json(adminAllowed)
  }
  if (url.endsWith('/rpc/lrc_product_image_is_allowed')) {
    const body = JSON.parse(options.body)
    assert.equal(body.user_id, adminAllowed ? userId : null)
    return Response.json(publicImage || adminAllowed)
  }
  if (url.includes('/storage/v1/object/'))
    return new Response('synthetic image', {
      headers: { 'Content-Type': 'image/png' },
    })
  throw Error('Unexpected request')
}
const context = vm.createContext({
  Request,
  Response,
  Headers,
  URL,
  fetch: fakeFetch,
  Deno: {
    env: {
      get: (key) =>
        key === 'SUPABASE_URL'
          ? 'https://synthetic.invalid'
          : 'synthetic-service-key',
    },
    serve: (fn) => {
      handler = fn
    },
  },
})
const js = ts.transpileModule(
  readFileSync(
    new URL(
      '../supabase/functions/lrc-product-image/index.ts',
      import.meta.url,
    ),
    'utf8',
  ),
  {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.None,
    },
  },
).outputText
vm.runInContext(js, context)
const req = (auth) =>
  new Request(
    'https://synthetic.invalid/functions/v1/lrc-product-image/example.png',
    { headers: auth ? { Authorization: 'Bearer synthetic-user-jwt' } : {} },
  )
assert.equal((await handler(req(true))).status, 404)
assert.equal(
  calls.some((c) => c.url.includes('/storage/')),
  false,
)
adminAllowed = true
calls = []
assert.equal((await handler(req(true))).status, 200)
assert.equal(calls.filter((c) => c.url.endsWith('/rpc/is_admin')).length, 1)
adminAllowed = false
publicImage = true
calls = []
assert.equal((await handler(req(false))).status, 200)
assert.equal(
  calls.some((c) => c.url.endsWith('/auth/v1/user')),
  false,
)
console.log(
  'PASS image proxy: server admin/AAL denial, authorized private preview, public image preserved',
)

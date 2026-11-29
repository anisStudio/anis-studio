import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { SourceTextModule, SyntheticModule, createContext } from 'node:vm'
import ts from 'typescript'
let checks = 0
async function load(file, configured, client) {
  const logs = []
  const context = createContext({ console: { log: (...v) => logs.push(v), warn: (...v) => logs.push(v), error: (...v) => logs.push(v) } })
  const mock = new SyntheticModule(['supabase', 'isSupabaseConfigured'], function () {
    this.setExport('supabase', client); this.setExport('isSupabaseConfigured', configured)
  }, { context })
  const js = ts.transpileModule(readFileSync(new URL('../src/lib/' + file + '.ts', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const mod = new SourceTextModule(js, { context })
  await mod.link(() => mock); await mod.evaluate()
  return { api: mod.namespace, logs }
}
const payload = { name: 'Synthetic User', email: 'synthetic@example.invalid', message: 'Test message', description: 'Test description', product: 'Test', language: 'hr' }
for (const [file, method] of [['contactInquiries', 'submitContactInquiry'], ['lrcInquiries', 'submitLrcInquiry']]) {
  for (const [configured, client] of [[false, null], [true, null]]) {
    const { api, logs } = await load(file, configured, client)
    await assert.rejects(api[method](payload), /Slanje trenutačno nije dostupno/)
    assert.equal(logs.length, 0); checks += 2
  }
  let accepted
  const { api } = await load(file, true, { from: table => { assert.equal(table, 'lrc_inquiries'); return { insert: async rows => { accepted = rows; return { error: null } } } } })
  await api[method](payload)
  assert.equal(accepted[0].email, payload.email); checks++
  if (file === 'contactInquiries') {
    assert.equal(accepted[0].source, 'contact'); checks++
    await api[method]({ ...payload, department: 'interiors' })
    assert.equal(accepted[0].source, 'contact:interiors'); checks++
  }
  const failed = await load(file, true, { from: () => ({ insert: async () => ({ error: { message: payload.email } }) }) })
  await assert.rejects(failed.api[method](payload), e => !e.message.includes(payload.email) && e.message.includes('nije prihvaćen'))
  assert.equal(failed.logs.length, 0); checks += 2
  const network = await load(file, true, { from: () => ({ insert: async () => { throw new Error('network') } }) })
  await assert.rejects(network.api[method](payload), /network/); checks++
}
const interiors = await load('interiors', false, null)
for (const method of ['createProject', 'createClient', 'createCarpenter', 'createProjectFile', 'uploadProjectFileToStorage']) {
  await assert.rejects(interiors.api[method]({}), /Slanje trenutačno nije dostupno/); checks++
}
assert.equal(interiors.logs.length, 0); checks++
console.log('SR2 forms passed (' + checks + ' runtime assertions)')

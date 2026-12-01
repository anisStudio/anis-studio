// Local browser + fully intercepted synthetic Supabase. Blocks all other origins.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
const base = 'http://127.0.0.1:4181',
  api = 'http://127.0.0.1:54329'
const out = new URL('../.sr3-local/dnevni-rad/', import.meta.url)
mkdirSync(out, { recursive: true })
const server = spawn(
  process.execPath,
  [
    'node_modules/vite/bin/vite.js',
    '--host',
    '127.0.0.1',
    '--port',
    '4181',
    '--strictPort',
  ],
  {
    cwd: new URL('../', import.meta.url),
    env: {
      ...process.env,
      VITE_SUPABASE_URL: api,
      VITE_SUPABASE_ANON_KEY: 'sb_publishable_local_synthetic_only',
      VITE_TURNSTILE_SITE_KEY: '',
      VITE_GA_MEASUREMENT_ID: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  },
)
let serverLog = '',
  browser
server.stdout.on('data', (d) => (serverLog += d))
server.stderr.on('data', (d) => (serverLog += d))
const userId = '22222222-2222-4222-8222-222222222222',
  projectId = '10000000-0000-4000-8000-000000000001',
  factorId = '40000000-0000-4000-8000-000000000001'
const results = []
const check = async (name, fn) => {
  await fn()
  results.push(name)
  console.log('PASS ' + name)
}
async function context({
  signedIn = false,
  admin = true,
  verified = false,
  pending = false,
  aal = 'aal1',
  vr = false,
} = {}) {
  const ctx = await browser.newContext({
    viewport: { width: 1365, height: 1000 },
  })
  const state = {
    admin,
    verified,
    aal,
    factors:
      verified || pending
        ? [
            {
              id: factorId,
              factor_type: 'totp',
              status: verified ? 'verified' : 'unverified',
              friendly_name: 'Synthetic authenticator',
            },
          ]
        : [],
    calls: [],
    passwordChanges: 0,
    logouts: [],
  }
  let nextFactorNumber = state.factors.length + 1
  const user = () => ({
    id: userId,
    email: 'synthetic@example.invalid',
    aud: 'authenticated',
    role: 'authenticated',
    app_metadata: {},
    user_metadata: {},
    created_at: new Date().toISOString(),
    factors: state.factors,
  })
  const session = (level = state.aal) => {
    const exp = Math.floor(Date.now() / 1000) + 3600
    return {
      access_token:
        Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString(
          'base64url',
        ) +
        '.' +
        Buffer.from(
          JSON.stringify({
            sub: userId,
            aal: level,
            amr: [
              { method: level === 'aal2' ? 'totp' : 'password', timestamp: 1 },
            ],
            exp,
            role: 'authenticated',
            aud: 'authenticated',
          }),
        ).toString('base64url') +
        '.c3ludGhldGlj',
      refresh_token: 'synthetic-only',
      expires_at: exp,
      expires_in: 3600,
      token_type: 'bearer',
      user: user(),
    }
  }
  await ctx.addInitScript(
    (seed) => {
      localStorage.setItem('analytics_consent', 'declined')
      if (seed && !localStorage.getItem('dnevni-seeded')) {
        localStorage.setItem('dnevni-seeded', 'true')
        localStorage.setItem('sb-127-auth-token', JSON.stringify(seed))
      }
    },
    signedIn ? session() : null,
  )
  await ctx.route('**/*', async (route) => {
    const req = route.request(),
      u = new URL(req.url()),
      path = u.pathname,
      method = req.method()
    if (u.origin === base) return route.continue()
    if (u.origin !== api) return route.abort()
    state.calls.push({ path, method })
    const reply = (data, status = 200) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        body: JSON.stringify(data),
        headers: { 'Access-Control-Allow-Origin': '*' },
      })
    if (method === 'OPTIONS')
      return route.fulfill({
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Headers': '*',
          'Access-Control-Allow-Methods': '*',
        },
      })
    if (path === '/rest/v1/settings')
      return reply({
        id: 1,
        is_lrc_form_enabled: true,
        lrc_public_visible: true,
        interiors_public_visible: true,
        web_atelier_public_visible: true,
        interiors_vr_enabled: vr,
        lrc_webshop_enabled: false,
      })
    if (path === '/rest/v1/rpc/is_admin') {
      const token = req.headers().authorization?.split(' ')[1]
      const claims = token
        ? JSON.parse(Buffer.from(token.split('.')[1], 'base64url'))
        : {}
      return reply(state.admin && (!state.verified || claims.aal === 'aal2'))
    }
    if (path === '/auth/v1/user') {
      if (method === 'PUT') {
        state.passwordChanges++
        return reply(user())
      }
      return reply(user())
    }
    if (path === '/auth/v1/token') {
      if (u.searchParams.get('grant_type') === 'password') {
        const body = req.postDataJSON()
        if (body.password !== 'synthetic-current-password')
          return reply(
            { code: 'invalid_credentials', msg: 'Invalid login credentials' },
            400,
          )
        return reply(session('aal1'))
      }
      return reply(session(state.verified ? state.aal : 'aal1'))
    }
    if (path === '/auth/v1/logout') {
      state.logouts.push(u.searchParams.get('scope'))
      return reply({})
    }
    if (path === '/auth/v1/factors' && method === 'POST') {
      const enrolledId =
        '40000000-0000-4000-8000-' +
        String(nextFactorNumber++).padStart(12, '0')
      state.factors = [
        ...state.factors,
        {
          id: enrolledId,
          factor_type: 'totp',
          status: 'unverified',
          friendly_name: 'Synthetic authenticator',
        },
      ]
      return reply({
        id: enrolledId,
        type: 'totp',
        totp: {
          qr_code:
            '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>',
          secret: 'SYNTHETIC-NOT-A-REAL-SECRET',
          uri: 'otpauth://synthetic-only',
        },
      })
    }
    if (path.endsWith('/challenge'))
      return reply({
        id: 'synthetic-challenge',
        type: 'totp',
        expires_at: 2000000000,
      })
    if (path.endsWith('/verify')) {
      if (req.postDataJSON().code !== '123456')
        return reply(
          { code: 'mfa_verification_failed', msg: 'Invalid code' },
          422,
        )
      state.factors = state.factors.map((f) =>
        f.id === path.split('/')[4] ? { ...f, status: 'verified' } : f,
      )
      state.verified = true
      state.aal = 'aal2'
      return reply(session())
    }
    if (path.startsWith('/auth/v1/factors/') && method === 'DELETE') {
      const removedId = path.split('/')[4]
      state.factors = state.factors.filter((f) => f.id !== removedId)
      state.verified = state.factors.some((f) => f.status === 'verified')
      if (!state.verified) state.aal = 'aal1'
      return reply({ id: removedId })
    }
    if (path === '/rest/v1/projects')
      return reply({
        id: projectId,
        title: 'Synthetic admin VR project',
        user_type: 'client',
        status: 'inquiry',
        wants_vr: false,
        uses_corpus: false,
        drawn_by: 'ani',
        client_id: null,
        carpenter_id: null,
        created_at: '2026-12-01T10:00:00Z',
      })
    return reply([])
  })
  return { ctx, state }
}
try {
  for (let i = 0; ; i++) {
    try {
      if ((await fetch(base)).ok) break
    } catch {}
    if (i > 80) throw Error(serverLog)
    await new Promise((r) => setTimeout(r, 250))
  }
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const publicFixture = await context({ vr: true }),
    page = await publicFixture.ctx.newPage()
  await check(
    'retired public VR URL shows 404 without a VR API call',
    async () => {
      await page.goto(base + '/vr/' + projectId)
      await page.getByRole('heading', { name: /404/ }).waitFor()
      await page.reload()
      await page.getByRole('heading', { name: /404/ }).waitFor()
      assert.equal(
        publicFixture.state.calls.filter((c) =>
          c.path.includes('get_public_vr'),
        ).length,
        0,
      )
      await page.screenshot({
        path: new URL('public-vr-404.png', out).pathname.slice(1),
        fullPage: true,
      })
    },
  )
  await check(
    'carpenter form offers no VR even with stale enabled setting',
    async () => {
      await page.goto(base + '/interijeri/stolari')
      await page.getByRole('heading', { name: /Upit za stolare/ }).waitFor()
      assert.doesNotMatch(
        await page.locator('main').innerText(),
        /\bVR\b|virtual/i,
      )
    },
  )
  await publicFixture.ctx.close()
  const owner = await context({ signedIn: true }),
    adminPage = await owner.ctx.newPage()
  await check(
    'internal VR scenes remain available while public setting is false',
    async () => {
      await adminPage.goto(base + '/admin/interiors-projects/' + projectId)
      await adminPage
        .getByRole('heading', { name: 'VR scene', exact: true })
        .waitFor()
      await adminPage.screenshot({
        path: new URL('admin-vr.png', out).pathname.slice(1),
        fullPage: true,
      })
    },
  )
  await check(
    'settings expose opt-in MFA and no public VR switch',
    async () => {
      await adminPage.goto(base + '/admin/settings')
      await adminPage
        .getByRole('button', { name: 'Dodaj autentifikator' })
        .waitFor()
      assert.equal(
        await adminPage.getByRole('switch', { name: /VR/ }).count(),
        0,
      )
      await adminPage
        .getByRole('region', { name: 'Autentifikator' })
        .screenshot({
          path: new URL('admin-mfa-before-enrollment.png', out).pathname.slice(
            1,
          ),
        })
    },
  )
  await check(
    'unverified enrollment, invalid code and successful verification',
    async () => {
      await adminPage
        .getByRole('button', { name: 'Dodaj autentifikator' })
        .click()
      await adminPage
        .getByAltText('Privatni QR za vaš autentifikator')
        .waitFor()
      assert.equal(owner.state.verified, false)
      await adminPage.getByLabel('Kod iz autentifikatora').fill('000000')
      await adminPage
        .getByRole('button', { name: 'Potvrdi kod', exact: true })
        .click()
      await adminPage
        .getByRole('status')
        .filter({ hasText: 'Kod nije prihvaćen' })
        .waitFor()
      assert.equal(owner.state.verified, false)
      await adminPage.getByLabel('Kod iz autentifikatora').fill('123456')
      await adminPage
        .getByRole('button', { name: 'Potvrdi kod', exact: true })
        .click()
      await adminPage.getByText('Potvrđenih autentifikatora: 1').waitFor()
      assert.equal(owner.state.verified, true)
    },
  )
  await check(
    'factor removal requires confirmation and leaves access usable',
    async () => {
      const remove = adminPage.getByRole('button', {
        name: 'Ukloni odabrani autentifikator',
      })
      assert.equal(await remove.isDisabled(), true)
      await adminPage.getByRole('checkbox', { name: /Želim ukloniti/ }).check()
      await remove.click()
      await adminPage.getByText('Potvrđenih autentifikatora: 0').waitFor()
      assert.equal(owner.state.verified, false)
    },
  )
  await owner.ctx.close()
  const abandoned = await context({ signedIn: true, pending: true })
  const abandonedPage = await abandoned.ctx.newPage()
  await check(
    'abandoned unverified enrollment can be removed after reload',
    async () => {
      await abandonedPage.goto(base + '/admin/settings')
      const selector = abandonedPage.getByLabel('Autentifikator za uklanjanje')
      await selector.waitFor()
      assert.equal(await selector.inputValue(), factorId)
      await abandonedPage.reload()
      await abandonedPage.getByLabel('Autentifikator za uklanjanje').waitFor()
      await abandonedPage
        .getByRole('checkbox', { name: /Želim ukloniti/ })
        .check()
      await abandonedPage
        .getByRole('button', { name: 'Ukloni odabrani autentifikator' })
        .click()
      await abandonedPage.getByText('Potvrđenih autentifikatora: 0').waitFor()
      await abandonedPage
        .getByLabel('Autentifikator za uklanjanje')
        .waitFor({ state: 'hidden' })
      assert.equal(abandoned.state.factors.length, 0)
      assert.equal(abandoned.state.verified, false)
    },
  )
  await abandoned.ctx.close()
  const multi = await context({ signedIn: true, verified: true, aal: 'aal2' })
  const multiPage = await multi.ctx.newPage()
  await check(
    'removing a pending factor preserves the verified factor and resets consent on selection',
    async () => {
      await multiPage.goto(base + '/admin/settings')
      await multiPage
        .getByRole('button', { name: 'Dodaj autentifikator' })
        .click()
      await multiPage
        .getByAltText('Privatni QR za vaš autentifikator')
        .waitFor()
      const pendingId = multi.state.factors.find(
        (f) => f.status === 'unverified',
      ).id
      await multiPage.reload()
      const selector = multiPage.getByLabel('Autentifikator za uklanjanje')
      await selector.waitFor()
      await selector.selectOption(pendingId)
      await multiPage.getByRole('checkbox', { name: /Želim ukloniti/ }).check()
      await selector.selectOption(factorId)
      assert.equal(
        await multiPage
          .getByRole('button', { name: 'Ukloni odabrani autentifikator' })
          .isDisabled(),
        true,
      )
      await selector.selectOption(pendingId)
      await multiPage.getByRole('checkbox', { name: /Želim ukloniti/ }).check()
      await multiPage
        .getByRole('button', { name: 'Ukloni odabrani autentifikator' })
        .click()
      await multiPage.getByText('Potvrđenih autentifikatora: 1').waitFor()
      await multiPage.waitForFunction(
        () =>
          document.querySelectorAll(
            'select[aria-label="Autentifikator za uklanjanje"] option',
          ).length === 1,
      )
      assert.deepEqual(
        multi.state.factors.map((f) => f.id),
        [factorId],
      )
      await multiPage.reload()
      await multiPage
        .getByRole('heading', {
          name: 'Sigurnost administratorskog računa',
          exact: true,
        })
        .waitFor()
    },
  )
  await multi.ctx.close()
  const returning = await context({ signedIn: true, verified: true }),
    challenge = await returning.ctx.newPage()
  await check(
    'returning AAL1 owner receives MFA challenge before admin data',
    async () => {
      await challenge.goto(base + '/admin/settings')
      await challenge
        .getByRole('heading', { name: 'Potvrdite prijavu', exact: true })
        .waitFor()
      assert.equal(
        returning.state.calls.filter((c) =>
          [
            '/rest/v1/projects',
            '/rest/v1/lrc_inquiries',
            '/rest/v1/vr_scenes',
            '/rest/v1/vr_appointments',
          ].includes(c.path),
        ).length,
        0,
      )
      await challenge.getByLabel('Kod iz autentifikatora').fill('123456')
      await challenge
        .getByRole('button', { name: 'Potvrdi kod', exact: true })
        .click()
      await challenge
        .getByRole('heading', {
          name: 'Sigurnost administratorskog računa',
          exact: true,
        })
        .waitFor()
    },
  )
  await check(
    'password confirmation preserves active AAL2 and uses local temporary signout',
    async () => {
      const passwords = challenge.locator('input[type="password"]')
      await passwords.nth(0).fill('wrong-synthetic-password')
      await passwords.nth(1).fill('synthetic-new-password-long')
      await passwords.nth(2).fill('synthetic-new-password-long')
      await challenge.getByRole('button', { name: /Promijeni lozinku/ }).click()
      await challenge.getByText('Trenutačna lozinka nije ispravna.').waitFor()
      assert.equal(returning.state.passwordChanges, 0)
      await passwords.nth(0).fill('synthetic-current-password')
      await passwords.nth(1).fill('synthetic-new-password-long')
      await passwords.nth(2).fill('synthetic-new-password-long')
      await challenge.getByRole('button', { name: /Promijeni lozinku/ }).click()
      await challenge.getByText(/Lozinka je uspješno/).waitFor()
      assert.equal(returning.state.passwordChanges, 1)
      assert.deepEqual(returning.state.logouts, ['local'])
      await challenge.reload()
      await challenge
        .getByRole('heading', {
          name: 'Sigurnost administratorskog računa',
          exact: true,
        })
        .waitFor()
    },
  )
  await returning.ctx.close()
  const recovery = await context({ signedIn: true, verified: true }),
    recoveryPage = await recovery.ctx.newPage()
  await check(
    'password recovery requires factor before password update',
    async () => {
      await recoveryPage.goto(base + '/admin/reset-password#type=recovery')
      await recoveryPage
        .getByRole('heading', { name: 'Potvrdite prijavu', exact: true })
        .waitFor()
      assert.equal(recovery.state.passwordChanges, 0)
      await recoveryPage.getByLabel('Kod iz autentifikatora').fill('123456')
      await recoveryPage
        .getByRole('button', { name: 'Potvrdi kod', exact: true })
        .click()
      await recoveryPage
        .locator('#admin-recovery-new-password')
        .fill('synthetic-recovery-password-long')
      await recoveryPage
        .locator('#admin-recovery-confirm-password')
        .fill('synthetic-recovery-password-long')
      await recoveryPage
        .getByRole('button', { name: /Spremi|Promijeni/ })
        .click()
      await recoveryPage
        .getByText(
          'Lozinka je uspješno promijenjena. Prijavite se novom lozinkom.',
        )
        .waitFor()
      assert.equal(recovery.state.passwordChanges, 1)
    },
  )
  await recovery.ctx.close()
  const outsider = await context({
      signedIn: true,
      admin: false,
      verified: true,
      aal: 'aal2',
    }),
    outsiderPage = await outsider.ctx.newPage()
  await check('AAL2 nonadmin stays outside administration', async () => {
    await outsiderPage.goto(base + '/admin/settings')
    await outsiderPage.waitForURL('**/admin/login')
    assert.equal(
      outsider.state.calls.filter((c) =>
        [
          '/rest/v1/projects',
          '/rest/v1/lrc_inquiries',
          '/rest/v1/vr_scenes',
          '/rest/v1/vr_appointments',
        ].includes(c.path),
      ).length,
      0,
    )
  })
  await outsider.ctx.close()
  console.log('Daily browser scenarios passed: ' + results.length)
} catch (e) {
  console.error(e)
  process.exitCode = 1
} finally {
  if (browser) await browser.close()
  server.kill()
  writeFileSync(
    new URL('browser-results.json', out),
    JSON.stringify({ passed: results, success: !process.exitCode }, null, 2),
  )
}

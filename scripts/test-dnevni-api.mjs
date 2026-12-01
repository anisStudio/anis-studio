// Real PostgREST + pg_graphql, fresh synthetic databases, internal Docker network only.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHmac, randomBytes } from 'node:crypto'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
const root = new URL('../', import.meta.url)
const read = (p) => readFileSync(new URL(p, root), 'utf8')
const prefix = 'anis-dnevni-api-' + process.pid
const db = prefix + '-db',
  api = prefix + '-api',
  network = prefix + '-net'
const secret = randomBytes(32).toString('hex')
const password = randomBytes(16).toString('hex')
const projectId = '10000000-0000-4000-8000-000000000001'
const sceneId = '20000000-0000-4000-8000-000000000001'
const adminId = 'eece9210-2fc5-42d5-aa02-e47a7cfaf160'
const userId = '22222222-2222-4222-8222-222222222222'
const results = []
const docker = (args, opts = {}) =>
  spawnSync('docker', args, {
    encoding: 'utf8',
    windowsHide: true,
    maxBuffer: 8 * 1024 * 1024,
    ...opts,
  })
const run = (args) => {
  const r = docker(args)
  if (r.status !== 0) throw Error(r.stderr || r.stdout)
  return r.stdout.trim()
}
const rawSql = (input, database = 'postgres') =>
  docker(
    [
      'exec',
      '-i',
      db,
      'psql',
      '-U',
      'postgres',
      '-d',
      database,
      '-v',
      'ON_ERROR_STOP=1',
      '-q',
      '-X',
      '-tA',
      '-f',
      '-',
    ],
    { input },
  )
const sql = (input, database) => {
  const r = rawSql(input, database)
  if (r.status !== 0) throw Error(r.stderr || r.stdout)
  return r.stdout.trim()
}
const check = async (name, fn) => {
  await fn()
  results.push(name)
  console.log('PASS ' + name)
}
const jwt = (role, sub, aal) => {
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const data =
    enc({ alg: 'HS256', typ: 'JWT' }) +
    '.' +
    enc({ role, sub, aal, exp: Math.floor(Date.now() / 1000) + 3600 })
  return (
    data + '.' + createHmac('sha256', secret).update(data).digest('base64url')
  )
}
const tokens = {
  anon: jwt('anon', undefined, 'aal1'),
  user: jwt('authenticated', userId, 'aal1'),
  admin: jwt('authenticated', adminId, 'aal1'),
  adminAal2: jwt('authenticated', adminId, 'aal2'),
  userAal2: jwt('authenticated', userId, 'aal2'),
}
async function request(path, role, body, graph = false) {
  const args = [
    'exec',
    '-i',
    db,
    'curl',
    '--silent',
    '--show-error',
    '--max-time',
    '15',
    '--write-out',
    '\n%{http_code}',
    '--request',
    body ? 'POST' : 'GET',
    '--header',
    'Authorization: Bearer ' + tokens[role],
  ]
  if (body)
    args.push(
      '--header',
      'Content-Type: application/json',
      '--data-binary',
      '@-',
    )
  if (graph) args.push('--header', 'Content-Profile: graphql_public')
  args.push('http://' + api + ':3000' + path)
  const r = docker(args, { input: body ? JSON.stringify(body) : undefined })
  if (r.status !== 0) throw Error('Internal HTTP request failed: ' + r.stderr)
  const split = r.stdout.lastIndexOf('\n'),
    text = r.stdout.slice(0, split),
    status = Number(r.stdout.slice(split + 1))
  let data
  try {
    data = JSON.parse(text)
  } catch {
    data = text
  }
  return { status, data }
}
const vrMigration = read(
  'supabase/migrations/20261201225516_dnevni_vr_admin_only.sql',
)
const mfaMigration = read(
  'supabase/migrations/20261201225710_dnevni_admin_totp_opt_in.sql',
)
const baseline = [
  read('scripts/sql/web-atelier-offers.bootstrap.sql'),
  `create table auth.mfa_factors (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users, factor_type text, status text);
  create or replace function auth.uid() returns uuid language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb->>'sub')::uuid $$;
  create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;`,
  read('supabase/interiors_core_tables.sql'),
  'alter table public.vr_appointments add column vr_link text;',
  read('supabase/settings_table.sql'),
  read('supabase/interiors_vr_setting.sql'),
  read('supabase/migrations/20261004083000_admin_authorization_foundation.sql'),
  read('supabase/interiors_projects_project_files_rls.sql'),
  read('supabase/vr_scenes_appointments_rls.sql'),
  `insert into public.projects(id,title,user_type,wants_vr) values('${projectId}','Synthetic private project','client',true);
  insert into public.vr_scenes(id,project_id,scene_type,title) values('${sceneId}','${projectId}','webxr_scene','Synthetic private scene');
  insert into public.vr_appointments(id,vr_scene_id,scheduled_at,status) values('30000000-0000-4000-8000-000000000001','${sceneId}','2027-01-01','scheduled');`,
].join('\n')
const fingerprint = `select md5(coalesce((select string_agg(pg_get_functiondef(p.oid)||coalesce(p.proacl::text,''),'' order by p.proname) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and (p.proname like '%vr%' or p.proname='is_admin')),'') || coalesce((select json_agg(x order by x.policyname)::text from pg_policies x where schemaname='public'),'') || (select row_to_json(s)::text from public.settings s where id=1));`
try {
  for (const image of [
    'public.ecr.aws/supabase/postgres:17.12.0.002',
    'public.ecr.aws/supabase/postgrest:v16.6',
  ])
    run(['image', 'inspect', image])
  run(['network', 'create', '--internal', network])
  run([
    'run',
    '-d',
    '--rm',
    '--pull',
    'never',
    '--name',
    db,
    '--network',
    network,
    '--user',
    'postgres',
    '--entrypoint',
    'bash',
    '--tmpfs',
    '/tmp:rw,mode=1777',
    'public.ecr.aws/supabase/postgres:17.12.0.002',
    '-lc',
    'initdb -D /tmp/daily-pg -U postgres -A trust >/tmp/init.log && echo "host all authenticator samenet scram-sha-256" >>/tmp/daily-pg/pg_hba.conf && exec postgres -D /tmp/daily-pg -c listen_addresses=\'*\'',
  ])
  for (let i = 0; ; i++) {
    if (docker(['exec', db, 'pg_isready', '-U', 'postgres']).status === 0) break
    if (i > 60)
      throw Error('Fresh PostgreSQL not ready: ' + docker(['logs', db]).stderr)
    await new Promise((r) => setTimeout(r, 250))
  }
  sql(baseline)
  sql('create database precondition;')
  sql(
    baseline.replace(
      /create role (anon|authenticated|service_role) nologin;/g,
      '',
    ),
    'precondition',
  )
  sql(
    'update public.settings set interiors_vr_enabled=true where id=1;',
    'precondition',
  )
  await check(
    'VR migration false precondition failure rolls back every privilege change',
    async () => {
      const before = sql(fingerprint, 'precondition'),
        failed = rawSql(vrMigration, 'precondition')
      assert.notEqual(failed.status, 0)
      assert.match(failed.stderr, /dnevni_public_vr_disabled/)
      assert.equal(sql(fingerprint, 'precondition'), before)
    },
  )
  sql(vrMigration + '\n' + mfaMigration)
  await check('repeating VR migration is rejected atomically', async () => {
    const before = sql(fingerprint),
      failed = rawSql(vrMigration)
    assert.notEqual(failed.status, 0)
    assert.match(failed.stderr, /already exists/)
    assert.equal(sql(fingerprint), before)
  })
  sql(`create extension pg_graphql;
    create schema graphql_public;
    create function graphql_public.graphql(query text) returns jsonb language sql set search_path='public' as $$ select graphql.resolve(query := query); $$;
    grant usage on schema graphql,graphql_public to anon,authenticated;
    grant execute on all functions in schema graphql,graphql_public to anon,authenticated;
    create role authenticator login password '${password}';
    grant anon,authenticated to authenticator;`)
  run([
    'run',
    '-d',
    '--rm',
    '--pull',
    'never',
    '--name',
    api,
    '--network',
    network,
    '-e',
    'PGRST_DB_URI=postgresql://authenticator:' +
      password +
      '@' +
      db +
      ':5432/postgres',
    '-e',
    'PGRST_DB_ANON_ROLE=anon',
    '-e',
    'PGRST_DB_SCHEMAS=public,graphql_public',
    '-e',
    'PGRST_JWT_SECRET=' + secret,
    'public.ecr.aws/supabase/postgrest:v16.6',
  ])
  let startupDetail = ''
  for (let i = 0; ; i++) {
    try {
      const r = await request('/settings?select=id', 'anon')
      if (r.status === 200) break
      startupDetail = JSON.stringify(r)
    } catch (e) {
      startupDetail = e.message
    }
    if (i > 5) throw Error('Internal HTTP startup: ' + startupDetail)
    await new Promise((r) => setTimeout(r, 300))
  }
  const tables = ['projects', 'vr_scenes', 'vr_appointments']
  const graphRead = (table, role) =>
    request(
      '/rpc/graphql',
      role,
      { query: `{ ${table}Collection { edges { node { id } } } }` },
      true,
    )
  async function reads(role, expectedCount) {
    for (const table of tables) {
      await check(
        role +
          ' REST ' +
          table +
          (expectedCount ? ' preserves internal data' : ' denies private rows'),
        async () => {
          const r = await request('/' + table + '?select=id', role)
          if (expectedCount) {
            assert.equal(r.status, 200)
            assert.equal(r.data.length, expectedCount)
          } else if (r.status === 200) assert.deepEqual(r.data, [])
          else assert.ok([401, 403].includes(r.status), JSON.stringify(r))
        },
      )
      await check(
        role +
          ' GraphQL ' +
          table +
          (expectedCount ? ' preserves internal data' : ' denies private rows'),
        async () => {
          const r = await graphRead(table, role)
          assert.equal(r.status, 200, JSON.stringify(r))
          const collection = r.data.data?.[table + 'Collection']
          if (expectedCount) {
            assert.equal(r.data.errors, undefined, JSON.stringify(r))
            assert.equal(collection.edges.length, expectedCount)
          } else if (collection) assert.deepEqual(collection.edges, [])
          else assert.ok(r.data.errors?.length, JSON.stringify(r))
        },
      )
    }
  }
  await reads('anon', 0)
  await reads('user', 0)
  await reads('admin', 1)
  for (const role of ['anon', 'user', 'admin'])
    for (const [rpc, arg, id] of [
      ['get_public_vr_project', 'p_project_id', projectId],
      ['get_public_vr_scenes', 'p_project_id', projectId],
      ['get_public_vr_appointments', 'p_scene_id', sceneId],
    ]) {
      await check(role + ' retired RPC ' + rpc + ' denied', async () => {
        const r = await request('/rpc/' + rpc, role, { [arg]: id })
        assert.ok([401, 403, 404].includes(r.status), JSON.stringify(r))
      })
    }
  sql(
    `insert into auth.mfa_factors(user_id,factor_type,status) values('${adminId}','totp','verified');`,
  )
  await reads('admin', 0)
  await reads('adminAal2', 1)
  await reads('userAal2', 0)
  await check('nonadmin scene POST denied', async () => {
    const r = await request('/vr_scenes', 'user', {
      project_id: projectId,
      title: 'Denied synthetic',
      scene_type: 'webxr_scene',
    })
    assert.equal(r.status, 403)
  })
  await check(
    'AAL1 admin scene POST denied after factor verification',
    async () => {
      const r = await request('/vr_scenes', 'admin', {
        project_id: projectId,
        title: 'Denied AAL1',
        scene_type: 'webxr_scene',
      })
      assert.equal(r.status, 403)
    },
  )
  await check('AAL2 admin retains scene POST', async () => {
    const r = await request('/vr_scenes', 'adminAal2', {
      project_id: projectId,
      title: 'Allowed internal synthetic',
      scene_type: 'webxr_scene',
    })
    assert.equal(r.status, 201)
  })
  console.log(
    'Daily REST/GraphQL + migration atomicity scenarios passed: ' +
      results.length,
  )
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
} finally {
  docker(['rm', '-f', api])
  docker(['rm', '-f', db])
  docker(['network', 'rm', network])
  const out = new URL('../.sr3-local/dnevni-rad/', import.meta.url)
  mkdirSync(out, { recursive: true })
  writeFileSync(
    new URL('api-results.json', out),
    JSON.stringify(
      { passed: results, success: !process.exitCode, productionWrites: 0 },
      null,
      2,
    ),
  )
}

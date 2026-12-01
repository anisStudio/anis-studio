// Synthetic PostgreSQL 17 only; no ports, network, production records or credentials.
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
const root = new URL('../', import.meta.url)
const read = (p) => readFileSync(new URL(p, root), 'utf8')
const name = 'anis-dnevni-security-' + process.pid
const docker = (args, options = {}) =>
  spawnSync('docker', args, {
    encoding: 'utf8',
    windowsHide: true,
    maxBuffer: 8 * 1024 * 1024,
    ...options,
  })
const sql = (input) => {
  const r = docker(
    [
      'exec',
      '-i',
      name,
      'psql',
      '-U',
      'postgres',
      '-v',
      'ON_ERROR_STOP=1',
      '-q',
      '-X',
      '-f',
      '-',
    ],
    { input },
  )
  if (r.status !== 0) throw Error(r.stderr || r.stdout)
  return r.stdout + r.stderr
}
try {
  const r = docker([
    'run',
    '-d',
    '--rm',
    '--pull',
    'never',
    '--network',
    'none',
    '--name',
    name,
    '-e',
    'POSTGRES_PASSWORD=synthetic-only',
    '--tmpfs',
    '/var/lib/postgresql/data',
    'postgres:17',
  ])
  if (r.status !== 0) throw Error(r.stderr)
  for (let i = 0; ; i++) {
    if (
      docker(['exec', name, 'psql', '-U', 'postgres', '-tAc', 'select 1'])
        .status === 0
    )
      break
    if (i > 40) throw Error('Postgres unavailable')
    await new Promise((r) => setTimeout(r, 250))
  }
  sql(
    [
      read('scripts/sql/web-atelier-offers.bootstrap.sql'),
      `create table auth.mfa_factors (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users, factor_type text, status text);
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;`,
      read('supabase/interiors_core_tables.sql'),
      'alter table public.vr_appointments add column vr_link text;',
      read('supabase/settings_table.sql'),
      read('supabase/interiors_vr_setting.sql'),
      read(
        'supabase/migrations/20261004083000_admin_authorization_foundation.sql',
      ),
      read('supabase/interiors_projects_project_files_rls.sql'),
      read('supabase/vr_scenes_appointments_rls.sql'),
      `alter table public.settings enable row level security;
    create policy test_settings_admin on public.settings for all to authenticated using(public.is_admin()) with check(public.is_admin());
    insert into public.projects(id,title,user_type,wants_vr) values('10000000-0000-4000-8000-000000000001','Synthetic private VR','client',true);
    insert into public.vr_scenes(id,project_id,scene_type,title) values('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','webxr_scene','Synthetic private scene');
    insert into public.vr_appointments(id,vr_scene_id,scheduled_at,status) values('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','2027-01-01','scheduled');
    create table t.fingerprint as select md5((select json_agg(p)::text from public.projects p)||(select json_agg(s)::text from public.vr_scenes s)||(select json_agg(a)::text from public.vr_appointments a)) as value;`,
      read('supabase/migrations/20261201225516_dnevni_vr_admin_only.sql'),
      read('supabase/migrations/20261201225710_dnevni_admin_totp_opt_in.sql'),
    ].join('\n'),
  )
  const output = sql(read('scripts/sql/dnevni-security.scenarios.sql'))
  console.log(
    output
      .split('\n')
      .filter((l) => /PASS:/.test(l))
      .join('\n'),
  )
  if (!output.includes('ALL_DNEVNI_SECURITY_DONE'))
    throw Error('Missing completion marker')
  console.log(
    'Daily SQL security assertions passed: ' +
      [...output.matchAll(/PASS:/g)].length,
  )
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
} finally {
  docker(['rm', '-f', name])
}

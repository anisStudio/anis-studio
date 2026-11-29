// Isolated PostgreSQL 17; no ports, production connections, or client data.
import { spawn, spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
const root = new URL('../', import.meta.url)
const read = p => readFileSync(new URL(p, root), 'utf8')
const name = 'anis-sr2-sql-' + process.pid
const docker = (args, options={}) => spawnSync('docker', args, {encoding:'utf8',maxBuffer:32*1024*1024,...options})
const psql = sql => docker(['exec','-i',name,'psql','-U','postgres','-v','ON_ERROR_STOP=1','-q','-X','-f','-'],{input:sql})
function psqlAsync(sql){
  return new Promise(resolve=>{
    const child=spawn('docker',['exec','-i',name,'psql','-U','postgres','-v','ON_ERROR_STOP=1','-q','-X','-f','-'],{windowsHide:true})
    let stdout='',stderr=''
    child.stdout.on('data',d=>stdout+=d);child.stderr.on('data',d=>stderr+=d)
    child.on('close',status=>resolve({status,stdout,stderr}));child.stdin.end(sql)
  })
}
let exitCode=1
try {
  const run=docker(['run','-d','--rm','--name',name,'-e','POSTGRES_PASSWORD=local-test-only','--tmpfs','/var/lib/postgresql/data','postgres:17'])
  if(run.status!==0) throw new Error(run.stderr)
  let ready=false
  for(let i=0;i<40;i++){
    if(docker(['exec',name,'psql','-U','postgres','-tAc','select 1']).status===0){ready=true;break}
    await new Promise(resolve=>setTimeout(resolve,500))
  }
  if(!ready)throw new Error('Local postgres not ready')
  const migrations=[
    '20261004083000_admin_authorization_foundation.sql',
    '20261004124000_public_inquiry_creation_rpcs.sql',
    '20261013224500_web_atelier_inquiries.sql','20261013235000_web_atelier_inquiry_gateway.sql',
    '20261014010000_web_atelier_offers_projects.sql','20261016020000_web_atelier_tracking_materials.sql',
    '20261017010000_f24_comms_finance_availability.sql','20261017120000_f24_payment_receipt_confirmation.sql',
    '20261017130000_f26_smart_booking_shared_availability.sql','20261017140000_f26_booking_turnstile_edge_hardening.sql',
    '20261018100000_f26_smart_calendar_2.sql','20261018101000_f26_wa_capacity_sync.sql',
  ]
  const baseline=read('scripts/sql/web-atelier-offers.bootstrap.sql')+'\n'+
    ['interiors_core_tables.sql','interiors_review_request_tracking.sql','settings_table.sql','lrc_inquiries_table.sql','review_request_templates.sql'].map(p=>read('supabase/'+p)).join('\n')
  let setup=psql(baseline+'\n'+migrations.map(p=>read('supabase/migrations/'+p)).join('\n'))
  if(setup.status!==0)throw new Error(setup.stderr)
  const policies=`alter table public.lrc_inquiries enable row level security;
create policy "Anyone can submit inquiries" on public.lrc_inquiries for insert to anon with check(true);
-- Public interfaces stay RPC-only for Interiors; only verified admins read history.
alter table public.projects enable row level security;
create policy projects_admin_select on public.projects for select to authenticated using(public.is_admin());
create policy projects_admin_insert on public.projects for insert to authenticated with check(public.is_admin());
alter policy clients_authenticated_select on public.clients using(public.is_admin());
alter policy clients_authenticated_insert on public.clients with check(public.is_admin());
alter policy clients_authenticated_update on public.clients using(public.is_admin()) with check(public.is_admin());
alter policy carpenters_authenticated_select on public.carpenters using(public.is_admin());
alter policy carpenters_authenticated_insert on public.carpenters with check(public.is_admin());
alter policy carpenters_authenticated_update on public.carpenters using(public.is_admin()) with check(public.is_admin());
create policy inquiry_admin_select on public.lrc_inquiries for select to authenticated using(public.is_admin());
create policy inquiry_admin_update on public.lrc_inquiries for update to authenticated using(public.is_admin()) with check(public.is_admin());
alter table public.settings enable row level security;
create policy settings_anon_select on public.settings for select to anon using(id=1);
create policy settings_admin_read on public.settings for select to authenticated using(public.is_admin());
create policy settings_admin_update on public.settings for update to authenticated using(public.is_admin()) with check(public.is_admin());
`;
  setup=psql(read('supabase/interiors_clients_carpenters_rls.sql')+'\n'+policies+'\n'+read('scripts/sql/sr2-storage.bootstrap.sql')+'\n'+read('supabase/portfolio_images_storage.sql')+'\n'+read('supabase/migrations/20261128212909_sr2_portfolio_storage_admin.sql')+'\n'+read('supabase/migrations/20261128212911_sr2_department_intake_guards.sql'))
  if(setup.status!==0)throw new Error(setup.stderr)
  const result=psql(read('scripts/sql/sr2.scenarios.sql'))
  const output=result.stdout+'\n'+result.stderr
  mkdirSync(new URL('docs/sr2-evidence/',root),{recursive:true})
  writeFileSync(new URL('docs/sr2-evidence/sql-regression.log',root),output)
  const passes=[...output.matchAll(/PASS: (.+)/g)]
  console.log('SR2 SQL assertions passed: '+passes.length)
  if(result.status!==0||!output.includes('ALL_SR2_SCENARIOS_DONE'))throw new Error(output.slice(-6500))
  if(process.argv.includes('--review-migrations')){
    mkdirSync(new URL('docs/sr3-evidence/',root),{recursive:true})
    const fingerprint="select md5(coalesce((select string_agg(row_to_json(p)::text,',' order by policyname) from pg_policies p where schemaname in ('public','storage')),'') || (select row_to_json(s)::text from public.settings s where id=1) || (select count(*)::text from pg_trigger where tgname='sr2_intake_guard'));"
    const initial=psql(fingerprint).stdout
    const review=[]
    for(const migration of ['20261128212909_sr2_portfolio_storage_admin.sql','20261128212911_sr2_department_intake_guards.sql']){
      const retry=psql(read('supabase/migrations/'+migration))
      if(retry.status===0 || !retry.stderr.includes('already exists'))throw new Error('Expected atomic duplicate-object refusal: '+migration)
      if(psql(fingerprint).stdout!==initial)throw new Error('Re-execution changed installed state')
      review.push({name:migration+' repeat',status:'passed',behavior:'not idempotent; transaction rolls back without partial change'})
    }
    const rollback=read('supabase/review/sr2_intake_emergency_rollback.sql').replace(/^begin;$/m,'').replace(/^commit;$/m,'')
    const trial=psql('begin;\n'+rollback+"\nselect t.ok((select count(*) from pg_trigger where tgname='sr2_intake_guard')=0,'rollback removes only intake guards'); select t.ok((select count(*) from pg_policies where policyname like 'sr2_portfolio%')=6,'rollback preserves portfolio protection'); select t.ok(to_regnamespace('sr2_private') is null,'rollback removes transient private namespace');\nrollback;\n")
    if(trial.status!==0)throw new Error(trial.stderr)
    if(psql(fingerprint).stdout!==initial)throw new Error('Rollback trial did not restore initial installed state')
    review.push({name:'intake emergency rollback rehearsal',status:'passed',behavior:'3 SQL assertions; trial rolled back; installed guards preserved'})
    writeFileSync(new URL('docs/sr3-evidence/migration-review.json',root),JSON.stringify(review,null,2))
    console.log('SR3 migration review passed: duplicate application atomicity + rollback rehearsal')
  }
  const prep=psql("select t.as_postgres(); update public.settings set lrc_public_visible=true,interiors_public_visible=true; truncate sr2_private.submission_windows;")
  if(prep.status!==0)throw new Error(prep.stderr)
  const rate=await Promise.all(Array.from({length:12},()=>psqlAsync("select t.as_anon(); insert into public.lrc_inquiries(name,email,description,product) values('Race User','race@example.invalid','Synthetic race','Test');")))
  if(rate.filter(r=>r.status===0).length!==5 || rate.filter(r=>r.stderr.includes('submission_rate_limited')).length!==7)throw new Error('Concurrent rate limiter did not accept exactly five')
  const seed=psql("\\pset format unaligned\n\\pset tuples_only on\nselect t.as_anon(); select public.find_or_create_client('Race Upload','race-upload@example.invalid',null,'hr',null) as client \\gset\nselect public.create_public_inquiry_project('Race Upload','client',:'client',null,false,false,null,null,null,null,null,null);")
  if(seed.status!==0)throw new Error(seed.stderr)
  const grant=JSON.parse(seed.stdout.split('\n').find(line=>line.startsWith('{')))
  const prefix=grant.project_id+'/'+grant.upload_token+'/'
  const fill=psql("insert into storage.objects(bucket_id,name) select 'project-files','"+prefix+"'||n||'.pdf' from generate_series(1,9)n;")
  if(fill.status!==0)throw new Error(fill.stderr)
  const uploads=await Promise.all(['a','b'].map(tag=>psqlAsync("select t.as_anon(); insert into storage.objects(bucket_id,name) values('project-files','"+prefix+tag+".pdf');")))
  if(uploads.filter(r=>r.status===0).length!==1 || uploads.filter(r=>r.stderr.includes('row-level security')).length!==1)throw new Error('Concurrent uploads did not enforce ten-file ceiling')
  writeFileSync(new URL('docs/sr2-evidence/sql-concurrency.json',root),JSON.stringify({rate:{attempts:12,accepted:5,denied:7},upload:{existing:9,attempts:2,accepted:1,denied:1}},null,2))
  console.log('SR2 concurrency passed: atomic rate limit + ten-file ceiling')
  exitCode=0
} catch(e){ console.error(e.message) }
finally{ docker(['rm','-f',name]) }
process.exitCode=exitCode

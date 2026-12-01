// Isolated PostgreSQL; no network, published ports, or production data.
import {spawnSync} from 'node:child_process'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root),'utf8')
const name='anis-vr-expiry-'+process.pid
const docker=(args,options={})=>spawnSync('docker',args,{encoding:'utf8',windowsHide:true,maxBuffer:16*1024*1024,...options})
const sql=input=>docker(['exec','-i',name,'psql','-U','postgres','-X','-v','ON_ERROR_STOP=1','-q','-f','-'],{input})
let started=false
try {
 const run=docker(['run','-d','--rm','--network','none','--name',name,'-e','POSTGRES_PASSWORD=local-only','--tmpfs','/var/lib/postgresql/data','postgres:17'])
 if(run.status!==0)throw Error(run.stderr)
 started=true
 let ready=false
 for(let n=0;n<40;n++){if(sql('select 1').status===0){ready=true;break}await new Promise(r=>setTimeout(r,250))}
 if(!ready)throw Error('Local database failed to start')
 const funcs=['supabase/interiors_projects_project_files_rls.sql','supabase/vr_scenes_appointments_rls.sql'].flatMap(p=>read(p).match(/CREATE OR REPLACE FUNCTION public\.get_public_vr_[\s\S]*?\$\$;/g)??[]).join('\n')
 const policies=['projects','vr_scenes','vr_appointments'].map(t=>`alter table public.${t} enable row level security; create policy local_admin on public.${t} for all to authenticated using(public.is_admin()) with check(public.is_admin());`).join('\n')
 const setup=sql(read('scripts/sql/web-atelier-offers.bootstrap.sql')+'\n'+read('supabase/interiors_core_tables.sql')+'\nalter table public.vr_appointments add column vr_link text;\n'+read('supabase/migrations/20261004083000_admin_authorization_foundation.sql')+'\n'+policies+'\n'+funcs+'\n'+read('supabase/migrations/20261201012653_vr_public_link_one_month.sql'))
 if(setup.status!==0)throw Error(setup.stderr)
 const result=sql(read('scripts/sql/vr-link-expiry.scenarios.sql'))
 const log=result.stdout+'\n'+result.stderr
 mkdirSync(new URL('.sr3-local/',root),{recursive:true})
 writeFileSync(new URL('.sr3-local/vr-expiry-sql.log',root),log)
 if(result.status!==0||!log.includes('VR_EXPIRY_TEST_DONE'))throw Error(log.slice(-4500))
 console.log('PASS: '+[...log.matchAll(/PASS:/g)].length+' VR expiry database checks; anonymous/nonadmin denial, issuance, exact calendar month, expiry on all RPCs and renewal.')
} catch(e){console.error(e.message);process.exitCode=1}
finally{if(started)docker(['rm','-f',name])}

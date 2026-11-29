// Real HTTP Storage regression, isolated PostgreSQL + official Storage API only.
// Uses no existing container, database, filesystem mount, credentials, or production URL.
import {spawnSync} from 'node:child_process'
import {createHmac,randomBytes} from 'node:crypto'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root),'utf8')
const prefix='anis-sr3-http-'+process.pid,db=prefix+'-db',storage=prefix+'-storage',network=prefix+'-net'
const image='public.ecr.aws/supabase/storage-api:v1.98.8',base='http://127.0.0.1:54539'
const secret=randomBytes(32).toString('hex'),password=randomBytes(16).toString('hex')
const docker=(args,opts={})=>spawnSync('docker',args,{encoding:'utf8',maxBuffer:16*1024*1024,...opts})
function run(args){const r=docker(args);if(r.status!==0)throw Error(r.stderr||r.stdout);return r.stdout.trim()}
function sql(text){const r=docker(['exec','-i',db,'psql','-U','postgres','-v','ON_ERROR_STOP=1','-q','-tA','-X','-f','-'],{input:text});if(r.status!==0)throw Error(r.stderr);return r.stdout.trim()}
const jwt=(role,sub)=>{const encode=o=>Buffer.from(JSON.stringify(o)).toString('base64url');const data=encode({alg:'HS256',typ:'JWT'})+'.'+encode({role,...(sub?{sub}:{}),aud:'authenticated',iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+3600});return data+'.'+createHmac('sha256',secret).update(data).digest('base64url')}
const tokens={anon:jwt('anon'),user:jwt('authenticated','22222222-2222-4222-8222-222222222222'),admin:jwt('authenticated','eece9210-2fc5-42d5-aa02-e47a7cfaf160'),service:jwt('service_role')}
const imageBytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlG8AAAAASUVORK5CYII=','base64')
const results=[]
async function request(path,{role,method='GET',body,type='image/png',headers={}}={}){
 assert.ok(path.startsWith('/'))
 return fetch(base+path,{method,headers:{...(role?{Authorization:'Bearer '+tokens[role]}:{}),...(body&&type?{'Content-Type':type}:{}),...headers},...(body?{body}:{}),signal:AbortSignal.timeout(30000)})
}
async function check(name,fn){await fn();results.push({name,status:'passed'});console.log('PASS '+name)}
async function upload(bucket,path,role,extra={}){return request('/object/'+bucket+'/'+path,{role,method:'POST',body:imageBytes,...extra})}
try{
 for(const img of ['postgres:17',image])run(['image','inspect',img])
 run(['network','create',network])
 run(['run','-d','--rm','--name',db,'--network',network,'-e','POSTGRES_PASSWORD='+password,'--tmpfs','/var/lib/postgresql/data','postgres:17'])
 let ready=false;for(let i=0;i<40;i++){if(docker(['exec',db,'pg_isready','-U','postgres']).status===0){ready=true;break}await new Promise(r=>setTimeout(r,300))}assert.ok(ready)
 const migrations=['20261004083000_admin_authorization_foundation.sql','20261004124000_public_inquiry_creation_rpcs.sql','20261013224500_web_atelier_inquiries.sql','20261013235000_web_atelier_inquiry_gateway.sql','20261014010000_web_atelier_offers_projects.sql','20261016020000_web_atelier_tracking_materials.sql','20261017010000_f24_comms_finance_availability.sql','20261017120000_f24_payment_receipt_confirmation.sql','20261017130000_f26_smart_booking_shared_availability.sql','20261017140000_f26_booking_turnstile_edge_hardening.sql','20261018100000_f26_smart_calendar_2.sql','20261018101000_f26_wa_capacity_sync.sql']
 sql(read('scripts/sql/web-atelier-offers.bootstrap.sql')+'\n'+['interiors_core_tables.sql','interiors_review_request_tracking.sql','settings_table.sql','lrc_inquiries_table.sql','review_request_templates.sql'].map(p=>read('supabase/'+p)).join('\n')+'\n'+migrations.map(p=>read('supabase/migrations/'+p)).join('\n'))
 sql(`create or replace function auth.uid() returns uuid language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid $$;
create function auth.role() returns text language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claim.role',true),''),nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'role')$$;
create function auth.jwt() returns jsonb language sql stable as $$select nullif(current_setting('request.jwt.claims',true),'')::jsonb$$;
alter role service_role bypassrls;
insert into auth.users(id) values('22222222-2222-4222-8222-222222222222');
update public.settings set lrc_public_visible=true,interiors_public_visible=true,web_atelier_public_visible=true;
`)
 const env={DATABASE_URL:`postgres://postgres:${password}@${db}:5432/postgres`,AUTH_JWT_SECRET:secret,AUTH_JWT_ALGORITHM:'HS256',ANON_KEY:tokens.anon,SERVICE_KEY:tokens.service,DB_INSTALL_ROLES:'true',STORAGE_BACKEND:'file',FILE_STORAGE_BACKEND_PATH:'/var/lib/storage',GLOBAL_S3_BUCKET:'local',TENANT_ID:'sr3-local',REGION:'local',FILE_SIZE_LIMIT:'52428800',ENABLE_IMAGE_TRANSFORMATION:'false',IMAGE_TRANSFORMATION_ENABLED:'false',LOG_LEVEL:'warn',PG_QUEUE_ENABLE:'false'}
 run(['run','-d','--name',storage,'--network',network,'-p','127.0.0.1:54539:5000','--tmpfs','/var/lib/storage:rw,mode=1777',...Object.entries(env).flatMap(([k,v])=>['-e',k+'='+v]),image])
 ready=false;let lastHealth='';for(let i=0;i<30;i++){try{const r=await fetch(base+'/status',{signal:AbortSignal.timeout(1500)});lastHealth=r.status+' '+await r.text();if(r.ok){ready=true;break}}catch(e){lastHealth=e.message}await new Promise(r=>setTimeout(r,500))}if(!ready){const logs=docker(['logs','--tail','45',storage]);throw Error('Storage startup failed: '+lastHealth+' '+logs.stdout+' '+logs.stderr)}
 // Use the actual service-created storage schema. No emulated Storage tables.
 sql(read('supabase/interiors_clients_carpenters_rls.sql')+'\n'+read('supabase/portfolio_images_storage.sql')+'\n'+read('supabase/project_files_storage.sql')+`\ndrop policy if exists project_files_anon_select on storage.objects;
create policy project_files_admin_insert on storage.objects for insert to authenticated with check(bucket_id='project-files' and public.is_admin());
alter policy project_files_authenticated_select on storage.objects using(bucket_id='project-files' and public.is_admin());
alter policy project_files_authenticated_delete on storage.objects using(bucket_id='project-files' and public.is_admin());
alter table public.lrc_inquiries enable row level security;
create policy "Anyone can submit inquiries" on public.lrc_inquiries for insert to anon with check(true);
alter table public.settings enable row level security;
create policy settings_anon_select on public.settings for select to anon using(id=1);
insert into public.lrc_inquiries(name,email,description,product) values('Existing Synthetic','existing@example.invalid','Preserve this','Test');
`)
 const before=sql("select md5(row_to_json(i)::text) from public.lrc_inquiries i where email='existing@example.invalid';")
 sql(read('supabase/migrations/20261128212909_sr2_portfolio_storage_admin.sql')+'\n'+read('supabase/migrations/20261128212911_sr2_department_intake_guards.sql')+'\n'+read('supabase/migrations/20261129175532_lrc_inquiry_private_photos.sql'))
 await check('migrations preserve existing inquiry and ON settings',async()=>{assert.equal(sql("select md5(row_to_json(i)::text) from public.lrc_inquiries i where email='existing@example.invalid';"),before);assert.equal(sql('select lrc_public_visible and interiors_public_visible and web_atelier_public_visible from public.settings where id=1;'),'t')})
 const path='synthetic-admin.png'
 await check('administrator uploads portfolio via HTTP',async()=>{const r=await upload('portfolio-images',path,'admin');assert.ok(r.ok,await r.text())})
 await check('public photo GET without credentials',async()=>{const r=await request('/object/public/portfolio-images/'+path);assert.equal(r.status,200);assert.deepEqual(Buffer.from(await r.arrayBuffer()),imageBytes)})
 for(const role of ['anon','user']){
  await check(role+' cannot INSERT portfolio via HTTP',async()=>{const r=await upload('portfolio-images',role+'.png',role);assert.ok(!r.ok,await r.text())})
  await check(role+' cannot UPDATE portfolio via HTTP',async()=>{const r=await request('/object/portfolio-images/'+path,{role,method:'PUT',body:imageBytes});assert.ok(!r.ok,await r.text())})
  await check(role+' cannot UPSERT portfolio via HTTP',async()=>{const r=await upload('portfolio-images',path,role,{headers:{'x-upsert':'true'}});assert.ok(!r.ok,await r.text())})
  await check(role+' cannot DELETE portfolio via HTTP',async()=>{const r=await request('/object/portfolio-images',{role,method:'DELETE',type:'application/json',body:JSON.stringify({prefixes:[path]})});await r.text();const still=await request('/object/public/portfolio-images/'+path);assert.equal(still.status,200)})
 }
 await check('administrator replaces portfolio via HTTP',async()=>{const r=await request('/object/portfolio-images/'+path,{role:'admin',method:'PUT',body:imageBytes});assert.ok(r.ok,await r.text())})
 const created=JSON.parse(sql("select t.as_anon(); select public.find_or_create_client('Upload User','http-upload@example.invalid',null,'hr',null) as client \\gset\nselect public.create_public_inquiry_project('HTTP upload','client',:'client',null,false,false,null,null,null,null,null,null);").split('\n').find(s=>s.startsWith('{')))
 const p=created.project_id+'/'+created.upload_token+'/one.png'
 await check('valid inquiry token permits private HTTP upload',async()=>{const r=await upload('project-files',p,'anon');assert.ok(r.ok,await r.text());sql("select t.as_anon();select public.create_public_project_file('"+created.upload_token+"','plan','"+p+"','one.png','image/png',"+imageBytes.length+",null);")})
 await check('private object not served by public URL',async()=>assert.ok(!(await request('/object/public/project-files/'+p)).ok))
 for(const role of ['anon','user'])await check(role+' cannot download private object',async()=>assert.ok(!(await request('/object/authenticated/project-files/'+p,{role})).ok))
 await check('administrator reads private object',async()=>{const r=await request('/object/authenticated/project-files/'+p,{role:'admin'});assert.equal(r.status,200);assert.deepEqual(Buffer.from(await r.arrayBuffer()),imageBytes)})
 await check('administrator signed URL serves bytes',async()=>{const r=await request('/object/sign/project-files/'+p,{role:'admin',method:'POST',type:'application/json',body:JSON.stringify({expiresIn:60})});const data=await r.json();assert.ok(r.ok,JSON.stringify(data));const signed=data.signedURL??data.signedUrl;assert.ok(signed.startsWith('/'));const downloaded=await request(signed);assert.equal(downloaded.status,200);assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()),imageBytes)})
 await check('ungranted private upload denied',async()=>assert.ok(!(await upload('project-files',created.project_id+'/00000000-0000-0000-0000-000000000000/forged.png','anon')).ok))
 await check('disallowed MIME rejected by actual service',async()=>assert.ok(!(await upload('project-files',created.project_id+'/'+created.upload_token+'/bad.html','anon',{type:'text/html'})).ok))
 await check('20 MiB private size limit enforced by actual service',async()=>assert.ok(!(await upload('project-files',created.project_id+'/'+created.upload_token+'/large.png','anon',{body:Buffer.alloc(20971521)})).ok))
 sql('update public.settings set interiors_public_visible=false where id=1;')
 await check('disabled Interiors denies new HTTP upload',async()=>assert.ok(!(await upload('project-files',created.project_id+'/'+created.upload_token+'/off.png','anon')).ok))
 await check('administrator retains private read while department OFF',async()=>assert.equal((await request('/object/authenticated/project-files/'+p,{role:'admin'})).status,200))
 sql('update public.settings set interiors_public_visible=true,lrc_public_visible=false,web_atelier_public_visible=false where id=1;')
 await check('other departments OFF do not block Interiors upload',async()=>{const r=await upload('project-files',created.project_id+'/'+created.upload_token+'/independent.png','anon');assert.ok(r.ok,await r.text())})
 await check('administrator deletes portfolio via HTTP',async()=>{const r=await request('/object/portfolio-images',{role:'admin',method:'DELETE',type:'application/json',body:JSON.stringify({prefixes:[path]})});assert.ok(r.ok,await r.text());assert.ok(!(await request('/object/public/portfolio-images/'+path)).ok)})

 sql('update public.settings set lrc_public_visible=true,is_lrc_form_enabled=true where id=1;')
 const payload={product:'Synthetic product',description:'Five reference photos',name:'Photo User',email:'photos@example.invalid',phone:null,language:'hr'}
 const files=Array.from({length:5},(_,i)=>({name:'example-'+i+'.png',type:'image/png',size:imageBytes.length,sha256:'a'.repeat(64)}))
 const literal=x=>"'"+JSON.stringify(x).replaceAll("'","''")+"'::jsonb"
 const id='77777777-7777-4777-8777-777777777777'
 const beginSql=(key=id,manifest=files,body=payload)=>"select t.as_anon(); select public.begin_lrc_inquiry_submission('"+key+"',"+literal(body)+","+literal(manifest)+");"
 const fails=text=>{assert.throws(()=>sql(text))}
 let grant
 await check('LRC rejects six photos before creating grant',async()=>fails(beginSql(id,[...files,files[0]])))
 await check('LRC rejects unsupported MIME',async()=>fails(beginSql(id,[{...files[0],type:'text/html'}])))
 await check('LRC creates five immutable private paths without publishing inquiry',async()=>{
  grant=JSON.parse(sql(beginSql()).split('\n').find(v=>v.startsWith('{')))
  assert.equal(grant.paths.length,5);assert.equal(sql("select count(*) from public.lrc_inquiries where email='photos@example.invalid';"),'0')
 })
 const complete=()=>"select t.as_anon(); select public.complete_lrc_inquiry_submission('"+id+"','"+grant.token+"',"+literal(payload)+");"
 await check('LRC cannot confirm missing photo uploads',async()=>fails(complete()))
 await check('LRC rejects changed payload under same retry key',async()=>fails(beginSql(id,files,{...payload,name:'Changed User'})))
 await check('LRC denies forged and sixth upload paths',async()=>{
  assert.ok(!(await upload('lrc-inquiry-photos',grant.paths[0].replace(grant.token,'00000000-0000-0000-0000-000000000000'),'anon')).ok)
  assert.ok(!(await upload('lrc-inquiry-photos',grant.paths[0].replace(/1$/,'6'),'anon')).ok)
 })
 await check('LRC real Storage rejects more than 10 MiB',async()=>assert.ok(!(await upload('lrc-inquiry-photos',grant.paths[0],'anon',{body:Buffer.alloc(10485761)})).ok))
 await check('LRC uploads all five actual photos',async()=>{for(const [i,p] of grant.paths.entries()){const form=new FormData();form.append('cacheControl','3600');form.append('',new Blob([imageBytes],{type:'image/png'}),'example.png');const r=await upload('lrc-inquiry-photos',p,i===0?'user':'anon',i===0?{body:form,type:null}:{});assert.ok(r.ok,await r.text())}})
 await check('LRC duplicate upload is immutable and retryable',async()=>{const r=await upload('lrc-inquiry-photos',grant.paths[0],'anon');assert.ok(!r.ok);const e=await r.json();assert.ok(e.statusCode==='409'||e.error==='Duplicate'||e.message==='The resource already exists',JSON.stringify(e))})
 for(const role of ['anon','user']) await check('LRC '+role+' cannot read or sign photos',async()=>{
  assert.ok(!(await request('/object/authenticated/lrc-inquiry-photos/'+grant.paths[0],{role})).ok)
  assert.ok(!(await request('/object/sign/lrc-inquiry-photos/'+grant.paths[0],{role,method:'POST',type:'application/json',body:JSON.stringify({expiresIn:60})})).ok)
 })
 await check('LRC public photo URL remains private',async()=>assert.ok(!(await request('/object/public/lrc-inquiry-photos/'+grant.paths[0])).ok))
 await check('LRC switch OFF blocks finalization without losing staged photos',async()=>{
  sql('update public.settings set lrc_public_visible=false where id=1;');fails(complete());sql('update public.settings set lrc_public_visible=true where id=1;')
 })
 await check('LRC finalization publishes inquiry and exactly five photo records atomically',async()=>{
  assert.ok(sql(complete()).includes(grant.inquiry_id));assert.equal(sql("select count(*) from public.lrc_inquiry_photos where inquiry_id='"+grant.inquiry_id+"';"),'5')
 })
 await check('LRC lost-response retry cannot duplicate inquiry or attachments',async()=>{
  sql(complete());assert.equal(JSON.parse(sql(beginSql()).split('\n').find(v=>v.startsWith('{'))).submitted,true)
  assert.equal(sql("select count(*) from public.lrc_inquiries where email='photos@example.invalid';"),'1')
 })
 await check('LRC admin signed URL downloads real photo bytes',async()=>{
  const r=await request('/object/sign/lrc-inquiry-photos/'+grant.paths[0],{role:'admin',method:'POST',type:'application/json',body:JSON.stringify({expiresIn:60})});const data=await r.json();assert.ok(r.ok,JSON.stringify(data));const result=await request(data.signedURL??data.signedUrl);assert.deepEqual(Buffer.from(await result.arrayBuffer()),imageBytes)
 })
 await check('LRC nonadmin cannot read metadata or enumerate cleanup grants',async()=>{
  fails('select t.as_anon();select * from public.lrc_inquiry_photos;');fails('select t.as_anon();select * from public.expired_lrc_photo_uploads();')
 })
 await check('LRC cleanup excludes all accepted photos',async()=>assert.equal(sql('select count(*) from public.expired_lrc_photo_uploads();'),'0'))


 await check('LRC administrator alone can read attachment metadata',async()=>{
  assert.equal(sql("select t.as_user();select count(*) from public.lrc_inquiry_photos;").split('\n').at(-1),'0')
  assert.equal(sql("select t.as_admin();select count(*) from public.lrc_inquiry_photos;").split('\n').at(-1),'5')
 })
 await check('LRC abandoned upload cleanup removes physical bytes before private grant',async()=>{
  const key='88888888-8888-4888-8888-888888888888'
  const g=JSON.parse(sql(beginSql(key,[files[0]],{...payload,email:'expired@example.invalid'})).split('\n').find(v=>v.startsWith('{')))
  const r=await upload('lrc-inquiry-photos',g.paths[0],'anon');assert.ok(r.ok,await r.text())
  sql("update sr2_private.lrc_photo_uploads set expires_at=now()-interval '25 hours' where request_id='"+key+"';")
  fails("select t.as_anon();select public.complete_lrc_inquiry_submission('"+key+"','"+g.token+"',"+literal({...payload,email:'expired@example.invalid'})+");")
  const list=JSON.parse(sql('set role service_role;select row_to_json(x) from public.expired_lrc_photo_uploads() x;').split('\n').find(v=>v.startsWith('{')))
  assert.equal(list.request_id,key);assert.deepEqual(list.paths,g.paths)
  sql("set role service_role;select public.remove_expired_lrc_photo_upload('"+key+"');")
  assert.equal(sql("select count(*) from sr2_private.lrc_photo_uploads where request_id='"+key+"';"),'1')
  const removed=await request('/object/lrc-inquiry-photos',{role:'service',method:'DELETE',type:'application/json',body:JSON.stringify({prefixes:list.paths})});assert.ok(removed.ok,await removed.text())
  sql("set role service_role;select public.remove_expired_lrc_photo_upload('"+key+"');")
  assert.equal(sql("select count(*) from sr2_private.lrc_photo_uploads where request_id='"+key+"';"),'0')
  assert.equal(sql('select count(*) from public.lrc_inquiry_photos;'),'5')
 })

 await check('LRC repeated migration rolls back without altering accepted photos',async()=>{
  fails(read('supabase/migrations/20261129175532_lrc_inquiry_private_photos.sql'))
  fails(read('supabase/review/sr2_intake_emergency_rollback.sql'))
  assert.equal(sql('select count(*) from public.lrc_inquiry_photos;'),'5')
  assert.equal(sql("select count(*) from storage.buckets where id='lrc-inquiry-photos' and public=false;"),'1')
 })
 console.log('Real Storage HTTP checks passed: '+results.length)
}catch(e){results.push({name:'failure',status:'failed',message:e.stack});console.error(e);process.exitCode=1}
finally{
 mkdirSync(new URL('docs/sr3-evidence/',root),{recursive:true})
 writeFileSync(new URL('docs/sr3-evidence/storage-http.json',root),JSON.stringify({image,isolated:true,results},null,2))
 const logs=docker(['logs','--tail','80',storage]);writeFileSync(new URL('docs/sr3-evidence/storage-http-service.log',root),(logs.stdout+logs.stderr).replaceAll(secret,'[local secret redacted]').replaceAll(password,'[local password redacted]'))
 docker(['rm','-f',storage]);docker(['rm','-f',db]);docker(['network','rm',network])
}

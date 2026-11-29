import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createContext, SourceTextModule, SyntheticModule } from 'node:vm'
import ts from 'typescript'
let handler, creates=0
const removed=[], finished=[]
let rpcError=false
const client={
 rpc:async(name,args)=>{
  if(name==='validate_lrc_photo_cleanup_token')return {data:args.p_token==='1700000000:'+'a'.repeat(64),error:null}
  if(name==='expired_lrc_photo_uploads')return rpcError?{error:{message:'synthetic'}}:{data:[{request_id:'failed',paths:['staged/failed']},{request_id:'ready',paths:['staged/ready']}]}
  assert.equal(name,'remove_expired_lrc_photo_upload');finished.push(args.p_request_id);return {error:null}
 },
 storage:{from:bucket=>{assert.equal(bucket,'lrc-inquiry-photos');return {remove:async paths=>{removed.push(paths);return {error:paths[0].endsWith('failed')?{message:'synthetic'}:null}}}}}
}
const context=createContext({Response,Deno:{env:{get:name=>name==='SUPABASE_SERVICE_ROLE_KEY'?'local-service-only':'http://127.0.0.1:1'},serve:fn=>{handler=fn}}})
const sdk=new SyntheticModule(['createClient'],function(){this.setExport('createClient',(url,key)=>{assert.equal(key,'local-service-only');creates++;return client})},{context})
const source=readFileSync(new URL('../supabase/functions/cleanup-lrc-inquiry-photos/index.ts',import.meta.url),'utf8')
const mod=new SourceTextModule(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText,{context})
await mod.link(()=>sdk);await mod.evaluate()
const req=(method,key)=>new Request('http://127.0.0.1/cleanup',{method,headers:key?{Authorization:'Bearer '+key}:{}})
assert.equal((await handler(req('POST'))).status,403)
assert.equal((await handler(req('POST','public-anon-key'))).status,403)
assert.equal((await handler(req('GET','local-service-only'))).status,405)
assert.equal(creates,0)
assert.deepEqual(await (await handler(req('POST','local-service-only'))).json(),{cleaned:1})
assert.deepEqual(finished,['ready']);assert.equal(removed.length,2)
rpcError=true
assert.equal((await handler(req('POST','local-service-only'))).status,503)
const dedicated=token=>new Request('http://127.0.0.1/cleanup',{method:'POST',headers:{'X-LRC-Cleanup-Token':token}})
assert.equal((await handler(dedicated('1700000000:'+'b'.repeat(64)))).status,403)
rpcError=false
assert.deepEqual(await (await handler(dedicated('1700000000:'+'a'.repeat(64)))).json(),{cleaned:1})
console.log('LRC cleanup: denied public/non-POST, service only, failed deletes retained, successful deletes finalized, RPC errors fail closed')

import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { approvedLrcProducts, lrcProductContent } from '../src/lib/lrcCatalog.ts'
const base='http://127.0.0.1:4178'
const api='http://127.0.0.1:54329'
const out=new URL('../docs/sr2-evidence/',import.meta.url)
mkdirSync(out,{recursive:true})
let serverLog=''
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','4178','--strictPort'],{
  cwd:new URL('../',import.meta.url),env:{...process.env,VITE_SUPABASE_URL:api,VITE_SUPABASE_ANON_KEY:'sb_publishable_local_synthetic_only',VITE_GA_MEASUREMENT_ID:'',VITE_TURNSTILE_SITE_KEY:''},stdio:['ignore','pipe','pipe'],windowsHide:true,
})
server.stdout.on('data',d=>serverLog+=d);server.stderr.on('data',d=>serverLog+=d)
async function settled(page){
  await page.locator('header').first().waitFor()
  await page.waitForFunction(()=>document.querySelectorAll('[aria-busy="true"]').length===0)
  await page.getByRole('heading').first().waitFor()
  await page.waitForFunction(()=>{
    let el=document.querySelector('h1,h2')
    for(;el;el=el.parentElement)if(Number(getComputedStyle(el).opacity)<0.99)return false
    return true
  })
}
const results=[];let browser
const check=async(name,fn)=>{await fn();results.push({name,status:'passed'});console.log('PASS '+name)}
let settings={id:1,is_lrc_form_enabled:true,lrc_public_visible:true,interiors_public_visible:true,web_atelier_public_visible:true,interiors_vr_enabled:false,lrc_webshop_enabled:false,lrc_webshop_url:null,lrc_homepage_christmas_active:false}
const products=approvedLrcProducts().map(p=>({code:p.code,is_visible:true,sort_order:p.sortOrder,content:lrcProductContent(p)}))
async function context(options={}){
 const { admin, signedIn, rejectInquiry, expired, ...browserOptions } = options
 const ctx=await browser.newContext(browserOptions)
 void admin; void rejectInquiry
 await ctx.addInitScript(()=>{localStorage.setItem('analytics_consent','declined')})
 if(options.admin || signedIn){
   await ctx.addInitScript(expired=>{
     if(localStorage.getItem('sr2-session-seeded'))return
     localStorage.setItem('sr2-session-seeded','true')
     const sub='22222222-2222-4222-8222-222222222222'
     const exp=Math.floor(Date.now()/1000)+(expired?-100:3600)
     const token=btoa(JSON.stringify({alg:'HS256',typ:'JWT'}))+'.'+btoa(JSON.stringify({sub,exp,role:'authenticated',aud:'authenticated'}))+'.synthetic'
     localStorage.setItem('sb-127-auth-token',JSON.stringify({access_token:token,refresh_token:'synthetic-only',expires_at:exp,expires_in:3600,token_type:'bearer',user:{id:sub,email:'synthetic@example.invalid',aud:'authenticated',app_metadata:{},user_metadata:{},created_at:new Date().toISOString()}}))
   },expired===true)
 }
 await ctx.route('**/*',async route=>{
  const u=new URL(route.request().url())
  if(u.origin===base)return route.continue()
  if(u.origin!==api){return route.abort()}
  const path=u.pathname;const method=route.request().method()
  const reply=(data,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(data),headers:{'Access-Control-Allow-Origin':'*'}})
  if(method==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'*'}})
  if(path==='/rest/v1/settings'){
   if(method==='PATCH'){settings={...settings,...route.request().postDataJSON()};return reply(settings)}
   return reply(settings)
  }
  if(path==='/rest/v1/lrc_products')return reply(products)
  if(path==='/rest/v1/rpc/is_admin')return reply(options.admin===true)
  if(path.startsWith('/auth/v1/')){
    if(path.endsWith('/logout'))return reply({})
    if(path.endsWith('/user'))return reply({id:'22222222-2222-4222-8222-222222222222',email:'synthetic@example.invalid'})
    return reply({error:'invalid_grant',message:'Synthetic expired session'},400)
  }
  if(path==='/rest/v1/lrc_inquiries'&&method==='POST'){
    if(options.rejectInquiry)return reply({message:'department_unavailable'},403)
    return route.fulfill({status:201,body:'',headers:{'Access-Control-Allow-Origin':'*'}})
  }
  return reply([])
 })
 return ctx
}
try{
 for(let i=0;i<80;i++){
   try{if((await fetch(base)).ok)break}catch{}
   if(i===79)throw Error('Local server startup failed: '+serverLog)
   await new Promise(r=>setTimeout(r,250))
 }
 browser=await chromium.launch({channel:'chrome',headless:true})
 const ctx=await context({viewport:{width:1440,height:1000}});const page=await ctx.newPage();const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 for(const path of ['/','/lrc','/lrc/upit','/interijeri','/interijeri/klijenti','/interijeri/stolari','/web-atelier','/web-atelier/upit','/web-atelier/demo/cvjecarna','/web-atelier/demo/grooming','/web-atelier/demo/interijeri','/kontakt','/cjenici','/faq']){
  await check('direct route '+path,async()=>{await page.goto(base+path);await settled(page);assert.ok((await page.locator('body').innerText()).length>150);assert.deepEqual(errors,[])})
 }
 await check('404 page and reload',async()=>{assert.equal((await page.goto(base+'/nepostojeca-sr2')).status(),200);await page.getByRole('heading',{name:/404/}).waitFor();await page.reload();await page.getByRole('heading',{name:/404/}).waitFor()})
 await check('English lang and refresh persistence',async()=>{await page.getByRole('button',{name:'Switch to English',exact:true}).click();assert.equal(await page.locator('html').getAttribute('lang'),'en');await page.reload();await page.getByRole('heading',{name:'404 — Page not found'}).waitFor();assert.equal(await page.locator('html').getAttribute('lang'),'en')})
 await page.getByRole('button',{name:'Prebaci na hrvatski',exact:true}).click()
 await check('anonymous admin route denied',async()=>{await page.goto(base+'/admin/settings');await page.waitForURL('**/admin/login');await page.getByRole('heading',{name:'Admin prijava'}).waitFor()})
 await check('LRC focus trap Escape and return',async()=>{
  await page.goto(base+'/lrc');const opener=page.getByRole('button',{name:/detalj|details/i}).first();await opener.waitFor();await opener.click()
  const dialog=page.getByRole('dialog');await dialog.waitFor();assert.equal(await dialog.evaluate(el=>el.contains(document.activeElement)),true)
  await page.keyboard.press('Shift+Tab');assert.equal(await dialog.evaluate(el=>el.contains(document.activeElement)),true)
  for(let i=0;i<18;i++)await page.keyboard.press('Tab')
  assert.equal(await dialog.evaluate(el=>el.contains(document.activeElement)),true)
  await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});assert.equal(await opener.evaluate(el=>el===document.activeElement),true)
 })
 await check('LRC real photo control and private upload guidance',async()=>{await page.goto(base+'/lrc/upit');await page.getByText(/Fotografije za inspiraciju/).waitFor();assert.equal(await page.locator('input[type=file]').count(),1);await page.getByText(/Fotografije se šalju zajedno/).waitFor()})
 await check('LRC accepted inquiry UI',async()=>{
  await page.locator('#lrc-product').selectOption('LRC-BAB-03');await page.locator('#lrc-description').fill('Synthetic local inquiry');await page.locator('#lrc-name').fill('Synthetic User');await page.locator('#lrc-email').fill('synthetic@example.invalid');await page.getByRole('button',{name:'Pošalji svoju ideju'}).click();await page.getByText('✨ Uspješno! Vaš upit je poslan.',{exact:true}).waitFor()
 })
 await check('contact accepted inquiry UI',async()=>{
   await page.goto(base+'/kontakt');await settled(page)
   await page.locator('#name').fill('Synthetic User');await page.locator('#email').fill('synthetic@example.invalid');await page.locator('#message').fill('Synthetic contact message')
   await page.getByRole('button',{name:'Pošalji poruku',exact:true}).click();await page.getByText('✨ Hvala vam! Vaša poruka je poslana.',{exact:true}).waitFor()
 })
 await check('configurator selection and step survive refresh',async()=>{
   await page.goto(base+'/web-atelier');await settled(page)
   const cfg=page.locator('#web-atelier-configurator');await cfg.locator('input[type=radio]').nth(1).check()
   assert.equal(await page.evaluate(()=>JSON.parse(sessionStorage.getItem('web-atelier-configurator-v1')).packageId),'pro')
   await cfg.getByRole('button',{name:'Dalje',exact:true}).click();await page.reload();await settled(page)
   assert.equal(await page.evaluate(()=>sessionStorage.getItem('web-atelier-configurator-step-v1')),'1')
 })
 await check('desktop light screenshot',async()=>{await page.goto(base+'/');await settled(page);await page.screenshot({path:new URL('desktop-light.png',out).pathname.replace(/^\/(?:([A-Za-z]:))/, '$1'),fullPage:false})})
 await check('desktop dark theme',async()=>{await page.getByRole('button',{name:'Switch to dark mode',exact:true}).click();assert.ok((await page.locator('html').getAttribute('class')).includes('dark'));await page.screenshot({path:new URL('desktop-dark.png',out).pathname.replace(/^\/(?:([A-Za-z]:))/, '$1'),fullPage:false})})
 assert.deepEqual(errors,[]);await ctx.close()
 const mobile=await context({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:1});const mp=await mobile.newPage()
 for(const theme of ['light','dark']){
  await mp.addInitScript(t=>localStorage.setItem('theme',t),theme)
  for(const path of ['/','/lrc','/interijeri','/web-atelier']){
   await check('mobile '+theme+' '+path,async()=>{await mp.goto(base+path);await settled(mp);assert.equal(await mp.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),true)})
  }
  await mp.screenshot({path:new URL('mobile-'+theme+'.png',out).pathname.replace(/^\/(?:([A-Za-z]:))/, '$1'),fullPage:false})
 }
 await check('mobile modal remains within viewport',async()=>{
   await mp.goto(base+'/lrc');await settled(mp);await mp.getByRole('button',{name:/detalj/i}).first().click()
   const dialog=mp.getByRole('dialog');await dialog.waitFor()
   const box=await dialog.boundingBox();assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=391&&box.y+box.height<=845)
   await mp.keyboard.press('Escape');await dialog.waitFor({state:'hidden'})
 })
 await mobile.close()
 const denied=await context({rejectInquiry:true});const dp=await denied.newPage()
 await check('failed inquiry retains entered data',async()=>{await dp.goto(base+'/lrc/upit');await dp.locator('#lrc-product').selectOption('LRC-BAB-03');await dp.locator('#lrc-description').fill('Synthetic retained description');await dp.locator('#lrc-name').fill('Synthetic User');await dp.locator('#lrc-email').fill('synthetic@example.invalid');await dp.getByRole('button',{name:'Pošalji svoju ideju'}).click();await dp.getByText(/Upit nije prihvaćen/).first().waitFor();assert.equal(await dp.locator('#lrc-description').inputValue(),'Synthetic retained description')})
 await denied.close()
 const signed=await context({signedIn:true});const sp=await signed.newPage()
 await check('signed-in nonadmin denied dashboard',async()=>{await sp.goto(base+'/admin/settings');await sp.waitForURL('**/admin/login')})
 await signed.close()
 const expired=await context({signedIn:true,expired:true});const ep=await expired.newPage()
 await check('expired session denied dashboard',async()=>{await ep.goto(base+'/admin/settings');await ep.waitForURL('**/admin/login')})
 await expired.close()
 const admin=await context({admin:true});const ap=await admin.newPage();const adminErrors=[]
 ap.on('pageerror',e=>adminErrors.push(e.message))
 await check('synthetic admin settings access',async()=>{await ap.goto(base+'/admin/settings');await ap.getByRole('switch').first().waitFor();assert.ok(!ap.url().includes('/login'))})
 await check('independent admin switches persist refresh',async()=>{
   const switches=ap.getByRole('switch')
   const before=await switches.evaluateAll(els=>els.map(e=>({name:e.getAttribute('aria-label'),checked:e.getAttribute('aria-checked')})))
   const departmentSwitches=before.filter(x=>/javno|vidljiv/i.test(x.name??''))
   assert.equal(departmentSwitches.length,3)
   for(const item of departmentSwitches){
     const sw=ap.getByRole('switch',{name:item.name,exact:true});await sw.click()
     await ap.waitForFunction(()=>true)
     await ap.reload();await ap.getByRole('switch',{name:item.name,exact:true}).waitFor()
     assert.equal(await ap.getByRole('switch',{name:item.name,exact:true}).getAttribute('aria-checked'),item.checked==='true'?'false':'true')
     await Promise.all([ap.waitForResponse(response=>response.url().includes('/settings')&&response.request().method()==='PATCH'),ap.getByRole('switch',{name:item.name,exact:true}).click()])
   }
 })
 for(const path of ['/admin/preview','/admin/availability','/admin/lrc-inquiries','/admin/interiors-projects','/admin/web-atelier-inquiries']){
   await check('synthetic admin route '+path,async()=>{await ap.goto(base+path);await ap.locator('.admin-scope').first().waitFor();assert.ok(!ap.url().includes('/login'));assert.deepEqual(adminErrors,[])})
 }
 await check('synthetic admin logout and refresh',async()=>{
   await ap.getByRole('button',{name:'Odjava',exact:true}).click()
   await ap.waitForURL('**/admin/login')
   await ap.reload();await ap.waitForURL('**/admin/login')
 })
 await admin.close()
 console.log('SR2 browser checks passed: '+results.length)
}catch(e){results.push({name:'failure',status:'failed',error:e.stack});console.error(e);process.exitCode=1}
finally{if(browser)await browser.close();server.kill();writeFileSync(new URL('browser-results.json',out),JSON.stringify(results,null,2));writeFileSync(new URL('vite-local.log',out),serverLog)}

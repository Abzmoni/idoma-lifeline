const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),path=require('node:path'),{pathToFileURL}=require('node:url');
const base='http://127.0.0.1:3111';let server,browser;
async function req(url,data,token){const r=await fetch(base+url,{method:data?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(data?{body:JSON.stringify(data)}:{})});assert(r.ok,await r.clone().text());return r.headers.get('content-type').includes('json')?r.json():r.text();}
(async()=>{server=spawn(process.execPath,['backend/server.js'],{windowsHide:true,env:{...process.env,PORT:'3111',DATABASE_URL:'',SQLITE_PATH:path.resolve('tmp/numbered-demo-'+Date.now()+'.db'),JWT_SECRET:'test-only'},stdio:['ignore','pipe','pipe']});let log='';server.stdout.on('data',b=>log+=b);server.stderr.on('data',b=>log+=b);
for(let i=0;;i++){try{await req('/api/resources');break}catch{if(i>60)throw Error(log);await new Promise(r=>setTimeout(r,250));}}
const ussd=text=>req('/api/sms/ussd',{text,sessionId:'test',phoneNumber:'+2348000000001'});
assert.match(await ussd('1'),/1. Shelter/);assert.match(await ussd('1*1'),/Choose your area/);assert.match(await ussd('1*1*1'),/1. Town centre/);assert.match(await ussd('1*1*1*1'),/^END Nearest SHELTER/);
assert.match(await ussd('1*9'),/Choose a number/);assert.match(await ussd('1*9*2*1*2'),/^END Nearest WATER/);assert.match(await ussd('1*2*1*0'),/Choose your area/);assert.match(await ussd('3*1*2*1*2'),/^END Help wey near pass/);
const sms=(text,from='+2348000000002')=>req('/api/sms/inbound',{from,text});
assert.match(await sms('0'),/1. Shelter/);assert.match(await sms('2'),/Choose your area/);assert.match(await sms('1'),/Main market/);assert.match(await sms('2'),/Nearest WATER/);assert.match(await sms('0'),/1. Shelter/);assert.match(await sms('2','+2348000000003'),/What do you need/);
const {token}=await req('/api/auth/login',{phone:'+2348012345678',password:'123456'});const reports=await req('/api/reports',null,token);const hazard=reports.find(r=>r.name==='DEMO: Town-centre road blockage');assert(hazard);assert.equal(hazard.status,'pending');assert.equal(hazard.hazard_radius_m,150);assert(!(await req('/api/resources')).some(r=>r.name===hazard.name));
const {chromium}=require('playwright');browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:390,height:844}});
await page.route('**/api/**',async r=>{const u=new URL(r.request().url());const response=await r.fetch({url:base+u.pathname+u.search});await r.fulfill({response});});
// Browser state-transition test uses deterministic roads; the live provider is tested separately.
await page.route('https://router.project-osrm.org/**',r=>{const points=r.request().url().split('/driving/')[1].split('?')[0].split(';');const coordinates=points.length===2?[[8.1345,7.1904],[8.132285,7.193498],[8.125,7.195]]:[[8.1345,7.1904],[8.125,7.1900],[8.125,7.195]];return r.fulfill({json:{routes:[{distance:points.length===2?1300:1700,geometry:{coordinates}}]}});});
await page.goto(base);await page.getByRole('button',{name:'Directions',exact:true}).click();
await page.locator('.route-panel select').nth(1).selectOption('church');await page.getByRole('button',{name:'Show the way',exact:true}).click();
await page.locator('.journey-finish').waitFor();assert.equal(await page.locator('.journey-marker').count(),2);
const {resource}=await req('/api/reports/'+hazard.id+'/approve',{},token);assert.equal(resource.hazard_radius_m,150);
await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
await page.waitForTimeout(500);
await page.locator('.journey-finish').waitFor();
await page.locator('.route-summary').click();
await page.getByText('Went around 1 reported danger(s).',{exact:true}).waitFor({timeout:30000});
await page.screenshot({path:'tmp/town-reroute-mobile.png'});
console.log('PASS mobile route endpoints and automatic reroute after approval');
const {suggestedRoute,routeHazards}=await import(pathToFileURL(path.resolve('frontend/src/routing.js')));const a={lat:7.1904,lng:8.1345},b={lat:7.195,lng:8.125};
const mock=async points=>({points:points.length===2?[a,{lat:hazard.lat,lng:hazard.lng},b]:[a,{lat:7.19,lng:8.125},b],distance:points.length===2?1.3:1.7});
const reroute=await suggestedRoute(a,b,[resource],mock);assert.equal(reroute.avoided,1);assert.equal(reroute.remaining,0);assert.equal(routeHazards([a,b],[resource]).length,0);
console.log('PASS numeric SMS and USSD, Pidgin, invalid retry/back, sender isolation, pending hazard approval/radius and town reroute');
} )().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();server?.kill();});

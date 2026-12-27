// UI placement regression: isolated local fixture, no production writes.
const {chromium}=require("playwright"),http=require("node:http"),fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const root=path.resolve(__dirname,".."),TYPES={".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"text/javascript; charset=utf-8"};
const server=http.createServer((req,res)=>{let f=path.join(root,new URL(req.url,"http://local").pathname);if(fs.existsSync(f)&&fs.statSync(f).isDirectory())f=path.join(f,"index.html");if(!fs.existsSync(f)){res.writeHead(404);return res.end()}res.writeHead(200,{"Content-Type":TYPES[path.extname(f)]||"application/octet-stream"});res.end(fs.readFileSync(f))});
const create=(id,title,featured_order,pinned_at,counts,published=true)=>{const info={title,mode:"기본모드",topics:["힘과 운동"],school_year:2026,members:[{grade:2,room:1,number:1,name:"테스트"}],concept:"",intent:"",description:"",instructions:""},v={id:"v"+id,info,revision:1,state:published?"approved":"pending",submitted_at:"2026-12-27T00:00:00Z",approved_at:published?"2026-12-27T00:00:00Z":null,file_size:300};return{id,featured_order,pinned_at,counts,published:published?v:null,published_version:published?v.id:null,pending:published?null:v,latest:v,hidden:false,deleted:false,created_at:v.submitted_at}}
const works=[create("a","추천 A",1,null,{views:10,comments:1,reactions:{fun:2}}),create("b","추천 B",9,null,{views:5,comments:10,reactions:{fun:3}}),create("c","고정 C",1,"2026-12-28T00:00:00Z",{views:1,comments:0,reactions:{}}),create("d","일반 D",null,null,{views:30,comments:2,reactions:{}}),create("e","대기 E",null,null,{views:0,comments:0,reactions:{}},false)];
const result=(route,body,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(body),headers:{"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"POST,GET,OPTIONS"}});
(async()=>{
 await new Promise(r=>server.listen(0,"127.0.0.1",r));const origin="http://127.0.0.1:"+server.address().port; const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",headless:true,args:["--no-sandbox"]});const ctx=await browser.newContext({viewport:{width:1280,height:900}}),page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
 await ctx.route("**/student-lab/js/config.js",r=>r.fulfill({contentType:"text/javascript",body:'export const CONFIG={supabaseUrl:"https://demo.supabase.co",publishableKey:"mock"};'}));
 await ctx.route("https://demo.supabase.co/**",async route=>{if(route.request().method()==="OPTIONS")return result(route,{});const a=route.request().postDataJSON();
  if(a.action==="admin_me")return result(route,{ok:true,upload_enabled:true,comments_enabled:true,has_password:true});
  if(a.action==="admin_list")return result(route,{items:works,more:false});
  if(a.action==="list")return result(route,{items:works.filter(p=>p.published&&!p.hidden).map(p=>({id:p.id,featured_order:p.featured_order,pinned_at:p.pinned_at,counts:p.counts,info:{...p.published.info,names:["테0트"]},published_at:p.published.approved_at,revision:1})),more:false});
  if(a.action==="admin_placement"){const p=works.find(p=>p.id===a.id);if(!p||!p.published)return result(route,{error:"not public"},400);if(typeof a.recommended==="boolean")p.featured_order=a.recommended?1:null;if(typeof a.pinned==="boolean")p.pinned_at=a.pinned?"2026-12-28T01:00:00Z":null;return result(route,{ok:true,featured_order:p.featured_order,pinned_at:p.pinned_at})}
  return result(route,{error:"unsupported "+a.action},400)
 });
 try{
  await page.goto(origin+"/student-lab/");await page.locator(".pinned-panel .card").waitFor(); assert.deepEqual(await page.locator(".pinned-panel .card h3").allTextContents(),["고정 C"]);assert.deepEqual(await page.locator(".recommend-panel .card h3").allTextContents(),["추천 B","추천 A"]);assert.equal(await page.getByRole("heading",{name:"고정 C",exact:true}).count(),1);assert.deepEqual(await page.locator(".gallery-list-title + .grid .card h3").allTextContents(),["일반 D"]);
  await page.getByRole("searchbox").fill("추천 A");assert.deepEqual(await page.locator(".recommend-panel .card h3").allTextContents(),["추천 A"]);assert.equal(await page.locator(".pinned-panel").count(),0);await page.getByRole("button",{name:"필터 초기화",exact:true}).click();
  await page.goto(origin+"/student-lab/admin.html");await page.evaluate(()=>sessionStorage.setItem("jl-admin-session",JSON.stringify({access_token:"mock",expires_at:Date.now()+3600000})));await page.reload();await page.locator(".admin-row").first().waitFor();
  const row=title=>page.locator(".admin-row").filter({hasText:title});
  assert(await row("대기 E").getByRole("button",{name:"추천 등록"}).isDisabled());assert(await row("대기 E").getByRole("button",{name:"고정 등록"}).isDisabled());
  await row("일반 D").getByRole("button",{name:"추천 등록"}).click();await row("일반 D").getByRole("button",{name:"추천 해제"}).waitFor();assert.equal(works.find(p=>p.id==="d").featured_order,1);
  await row("일반 D").getByRole("button",{name:"고정 등록"}).click();await row("일반 D").getByRole("button",{name:"고정 해제"}).waitFor();
  await page.getByRole("button",{name:/📌 고정/}).filter({has:page.locator(".tab-count")}).click();assert.equal(await page.locator(".admin-row").count(),2);assert((await page.locator(".admin-row .title strong").allTextContents())[0]==="일반 D");
  await row("일반 D").getByRole("button",{name:"추천 해제"}).click();await row("일반 D").getByRole("button",{name:"추천 등록"}).waitFor();assert(works.find(p=>p.id==="d").pinned_at);assert.equal(works.find(p=>p.id==="d").featured_order,null);
  await row("일반 D").getByRole("button",{name:"고정 해제"}).click();await page.locator(".admin-row").filter({hasText:"일반 D"}).waitFor({state:"detached"});
  await page.getByRole("button",{name:/전체/}).filter({has:page.locator(".tab-count")}).click();assert.equal(await page.locator(".admin-row").count(),5);
  for(const width of [1280,768,390,320]){await page.setViewportSize({width,height:900});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"admin overflow "+width)}
  await page.setViewportSize({width:1280,height:900});await page.screenshot({path:"/tmp/junivlab-placement-admin.png",fullPage:true});
  await page.goto(origin+"/student-lab/");await page.locator(".pinned-panel").waitFor();for(const width of [1280,768,390,320]){await page.setViewportSize({width,height:900});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"gallery overflow "+width)}
  assert.deepEqual(errors,[]);console.log("PASS admin quick toggle, independent pin/recommend, filters, rank, no duplicates, 320–1280px responsive");
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exit(1)});

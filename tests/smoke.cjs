// Browser UI smoke test with mocked Supabase responses. No live student or project data.
const { chromium } = require("playwright");
const http=require("http"),fs=require("fs"),path=require("path"),assert=require("assert");
const root=path.resolve(__dirname,"..");
const TYPES={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8"};
const server=http.createServer((req,res)=>{let f=path.join(root,new URL(req.url,"http://x").pathname);if(fs.existsSync(f)&&fs.statSync(f).isDirectory())f=path.join(f,"index.html");if(!fs.existsSync(f)){res.writeHead(404);res.end();return}res.writeHead(200,{"Content-Type":TYPES[path.extname(f)]||"application/octet-stream"});res.end(fs.readFileSync(f))});
const ID="11111111-1111-4111-8111-111111111111",VER="22222222-2222-4222-8222-222222222222";
const info={school_year:2026,title:"테스트 에너지 시뮬레이션",members:[{grade:2,room:5,number:12,name:"가나다"},{grade:2,room:6,number:19,name:"라마바"}],mode:"통합모드",topics:["힘과 운동","에너지"],concept:"에너지 보존",intent:"학습 목적",description:"작품 설명",instructions:"사용법"};
const pub={title:info.title,mode:info.mode,topics:info.topics,names:["가0다","라0바"],concept:info.concept,intent:info.intent,description:info.description,instructions:info.instructions};
const counts={views:1,comments:0,reactions:{}}, comments=[],reactions=[]; let approved=false,received=false,actionLog=[],uploads=0;
const ver={id:VER,project_id:ID,revision:1,state:"pending",info,file_size:100,original_filename:"test.html",submitted_at:"2026-12-27T00:00:00Z",approved_at:null,review_note:"",thumbnail_path:null,thumb_state:"waiting"};
const p={id:ID,created_at:ver.submitted_at,updated_at:ver.submitted_at,published_version:null,pending_version:VER,hidden:false,deleted:false,featured_order:null,counts,latest:ver,pending:ver,published:null};
const result=(route,obj,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(obj),headers:{"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"POST,PUT,GET,OPTIONS"}});
(async()=>{
 await new Promise(r=>server.listen(0,"127.0.0.1",r));const origin="http://127.0.0.1:"+server.address().port;
 const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:["--no-sandbox"]});
 const ctx=await browser.newContext({viewport:{width:1280,height:900},acceptDownloads:true});
 const page=await ctx.newPage();const errors=[];page.on("pageerror",e=>errors.push(e.message));
 await ctx.route("**/student-lab/js/config.js",r=>r.fulfill({contentType:"text/javascript",body:'export const CONFIG={supabaseUrl:"https://demo.supabase.co",publishableKey:"mock"};'}));
 await ctx.route("https://demo.supabase.co/**",async route=>{
  const req=route.request();if(req.method()==="OPTIONS")return result(route,{});
  if(req.url().includes("/mockfile"))return route.fulfill({status:200,contentType:"application/octet-stream",body:'<html><body><p id="output">ready</p><script>let blocked=false;try{parent.document.body.innerText="bad"}catch(e){blocked=true}document.getElementById("output").innerText=blocked?"sandbox OK":"unsafe"</script></body></html>',headers:{"access-control-allow-origin":"*"}});
  if(req.url().includes("/upload")){uploads++;return result(route,{ok:true})}
  const a=req.postDataJSON();actionLog.push(a.action);
  if(a.action.startsWith("admin_")&&req.headers().authorization!=="Bearer mock-admin")return result(route,{error:"관리자 계정이 아닙니다."},403);
  switch(a.action){
   case "list":return result(route,{items:approved?[{id:ID,info:pub,revision:1,featured_order:1,thumbnail:null,published_at:ver.submitted_at,counts}]:[],more:false});
   case "upload_unlock":return result(route,a.password==="common"?{ok:true}:{error:"비밀번호 오류"},a.password==="common"?200:403);
   case "health":return result(route,{configured:true,member_number:true,upload_enabled:true});
   case "reserve":received=a.info.members.length===2&&a.info.members[0].number===12&&a.info.members[1].number===19;return result(route,{project_id:ID,version_id:VER,revision:1,grant:"mock",path:"mock",upload_url:"https://demo.supabase.co/upload",copied:false});
   case "finalize":return result(route,{project_id:ID,revision:1});
   case "edit_unlock":return result(route,a.password==="private"?{project_id:ID,info,revision:1,state:"pending",filename:"test.html",published:approved}:{error:"비밀번호 오류"},a.password==="private"?200:403);
   case "detail":return result(route,{id:ID,info:pub,revision:1,counts,feedback_open:true,featured_order:1});
   case "public_file":case "admin_file":return result(route,{url:"https://demo.supabase.co/mockfile"});
   case "comments":return result(route,{items:comments,more:false});
   case "my_reactions":return result(route,{items:reactions});
   case "view":counts.views++;return result(route,{counts});
   case "react":reactions.push(a.kind);counts.reactions[a.kind]=1;return result(route,{counts});
   case "comment":comments.unshift({id:ID,nickname:a.nickname||"방문자",kind:a.kind,body:a.body,created_at:ver.submitted_at});counts.comments=comments.length;return result(route,{counts});
   case "admin_me":return result(route,{ok:true,upload_enabled:true,comments_enabled:true,has_password:true});
   case "admin_list":return result(route,{items:[p],more:false});
   case "admin_export":return result(route,{project:p,versions:[ver],comments,reactions:[],counts});
   case "admin_review":approved=true;p.published_version=VER;p.pending_version=null;p.pending=null;p.published=ver;ver.state="approved";return result(route,{ok:true});
   default:return result(route,{ok:true});
  }
 });
 try{
  await page.goto(origin+"/student-lab/upload.html");await page.getByPlaceholder("수업용 공통 비밀번호").fill("bad");await page.getByRole("button",{name:"확인",exact:true}).click();await page.getByText("비밀번호 오류").waitFor();
  await page.getByPlaceholder("수업용 공통 비밀번호").fill("common");await page.getByRole("button",{name:"확인",exact:true}).click();await page.getByRole("heading",{name:"제작자 정보"}).waitFor();
  await page.getByLabel("제작 형태").selectOption("team");await page.getByRole("button",{name:"팀원 추가"}).click();await page.getByPlaceholder("번호",{exact:true}).nth(0).fill("12");await page.getByPlaceholder("번호",{exact:true}).nth(1).fill("19");await page.getByPlaceholder("이름",{exact:true}).nth(0).fill("가나다");await page.getByPlaceholder("이름",{exact:true}).nth(1).fill("라마바");
  await page.getByPlaceholder("작품의 제목").fill(info.title);await page.getByText("에너지",{exact:true}).click();
  await page.locator("input[type=file]").first().setInputFiles({name:"test.html",mimeType:"text/html",buffer:Buffer.from("<html><body>test</body></html>")});
  await page.getByPlaceholder("6자 이상 · 다른 서비스 비밀번호 사용 금지").fill("private");await page.getByPlaceholder("비밀번호 다시 입력").fill("private");await page.getByText("공개 배포와 교사 검토에 동의합니다.").click();await page.getByRole("button",{name:"승인 요청하기"}).click();
  await page.getByRole("heading",{name:"승인 요청 완료"}).waitFor();assert(received&&uploads===1);console.log("PASS team upload, gate, finalize");
  await page.goto(origin+"/student-lab/edit.html?id="+ID);await page.getByPlaceholder("작품 수정 비밀번호").fill("private");await page.getByRole("button",{name:"확인",exact:true}).click();await page.getByRole("heading",{name:"작품 정보"}).waitFor();assert(await page.getByText("현재 버전 v1").count());console.log("PASS post password");
  await page.goto(origin+"/student-lab/");await page.getByText("조건에 맞는 공개 작품이 없습니다.").waitFor();
  await page.goto(origin+"/student-lab/admin.html");await page.evaluate(()=>sessionStorage.setItem("jl-admin-session",JSON.stringify({access_token:"mock-admin",expires_at:Date.now()+3600000})));await page.reload();await page.getByRole("button",{name:"검토·승인"}).waitFor();await page.getByRole("button",{name:"검토·승인"}).click();await page.getByRole("button",{name:"승인 및 게시"}).waitFor();
  page.on("dialog",d=>d.accept());await page.getByRole("button",{name:"승인 및 게시"}).click();await page.getByText("게시를 승인했습니다.").waitFor();
  console.log("PASS admin approval");
  await page.goto(origin+"/student-lab/");await page.getByText(info.title,{exact:true}).first().waitFor();assert(await page.getByText("가0다, 라0바").count());assert(!await page.getByText("가나다",{exact:true}).count());
  await page.screenshot({path:path.join(root,"tests/gallery.png"),fullPage:true});await page.getByRole("link",{name:"체험하기"}).first().click();await page.getByText("학습할 수 있는 물리학 개념").waitFor();await page.getByText("학습할 수 있는 물리학 개념").click();await page.getByText("에너지 보존",{exact:true}).waitFor();
  await page.getByRole("button",{name:"체험 시작"}).click();await page.frameLocator("iframe").getByText("sandbox OK").waitFor();assert(await page.locator("iframe").getAttribute("sandbox")==="allow-scripts");
  await page.getByRole("button",{name:/개념이 잘 이해돼요/}).click();await page.getByText("반응이 등록되었습니다.").waitFor();
  await page.getByPlaceholder("체험 소감 또는 물리학적 질문").fill("테스트 피드백");await page.getByRole("button",{name:"댓글 등록"}).click();await page.getByText("테스트 피드백",{exact:true}).waitFor();console.log("PASS public masked gallery, sandbox, reactions, comment");
  await page.screenshot({path:path.join(root,"tests/view.png"),fullPage:true});
  await page.goto(origin+"/student-lab/admin.html");await page.getByRole("button",{name:"상세 관리"}).waitFor();const download=page.waitForEvent("download");await page.getByRole("button",{name:"다운로드",exact:true}).click();const file=await download;await file.saveAs(path.join(root,"tests/export.zip"));console.log("PASS ZIP export");
  await page.screenshot({path:path.join(root,"tests/admin.png"),fullPage:true});
  for(const width of [1440,1024,768,390,320]){
   await page.setViewportSize({width,height:900});
   for(const url of ["/student-lab/","/student-lab/view.html?id="+ID,"/student-lab/upload.html","/student-lab/admin.html"]){
    await page.goto(origin+url);await page.locator("main h1").waitFor();await page.waitForTimeout(150);
    const over=await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1);
    assert(!over,"Horizontal overflow at "+width+"px: "+url);
    assert(await page.getByRole("button",{name:"↻ 새로고침"}).count());
   }
  }
  console.log("PASS responsive layout widths 1440/1024/768/390/320");
  assert.deepEqual(errors,[]);console.log("PASS no uncaught browser errors");
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exit(1)});

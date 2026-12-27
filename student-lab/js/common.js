import {CONFIG} from "./config.js";
export const app=document.querySelector("#app");
export const MODES=["기본모드","게임모드","통합모드"], TOPICS=["힘과 운동","일과 에너지","파동·광학","빛과 방사선","열역학","전자기","양자역학","상대성이론","수학","기타"];
export const REACTIONS=[["understand","💡","개념이 잘 이해돼요"],["fun","🎮","재미있어요"],["creative","🎨","아이디어가 창의적이에요"],["physics","🔬","물리적 구현이 훌륭해요"],["support","❤️","응원해요"]];
export const KINDS=["좋았던 점","개선하면 좋을 점","물리학적 질문","기타 의견"];
export const fields=[["concept","학습할 수 있는 물리학 개념","사용자가 이해하게 될 물리학 개념"],["intent","시뮬레이션 기획 의도","주제 선정 이유와 제작 목적"],["description","작품 설명 및 신경 써서 제작한 부분","구현 기능, 물리적 정확성, 게임화 등"],["instructions","시뮬레이션 사용 방법","조작 방법과 관찰할 내용"]];
export function el(tag,attrs={},...children){const n=document.createElement(tag);for(const [k,v] of Object.entries(attrs)){if(v===undefined||v===null||v===false)continue;if(k==="class")n.className=v;else if(k.startsWith("on")&&typeof v==="function")n.addEventListener(k.slice(2),v);else if(k==="text")n.textContent=v;else if(k==="checked"||k==="disabled"||k==="required"||k==="selected"||k==="hidden")n[k]=!!v;else if(k==="value")n.value=v;else n.setAttribute(k,v===true?"":String(v));}for(const c of children.flat(Infinity)){if(c!==null&&c!==undefined&&c!==false)n.append(c instanceof Node?c:document.createTextNode(String(c)))}return n}
export const fmtDate=(v)=>v?new Intl.DateTimeFormat("ko-KR",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Seoul"}).format(new Date(v)):"—";
export const formatSize=(n)=>n>=1048576?(n/1048576).toFixed(1)+" MB":(n/1024).toFixed(1)+" KB";
export const badge=(s,cls="")=>el("span",{class:"badge "+cls},s);
export const button=(s,fn,cls="")=>el("button",{type:"button",class:cls,onclick:fn},s);
export const link=(s,url,cls="btn")=>el("a",{class:cls,href:url},s);
export const field=(label,control,help="")=>el("div",{class:"field"},el("label",{for:control.id|| (control.id="f"+crypto.randomUUID())},label),control,help?el("small",{},help):null);
export const input=(attrs={})=>el("input",attrs);
export const group=(title,kind,...content)=>el("section",{class:"panel stack group "+kind},el("div",{class:"group-head"},el("h2",{class:"group-title"},title),kind==="required-group"?badge("필수","mode"):null),...content);
export const memberLabel=m=>m.grade+"학년 "+m.room+"반 "+(m.number!=null?m.number+"번 ":"")+m.name;
let healthCheck;export async function requireNumberSupport(){const h=await (healthCheck??=api("health").catch(e=>{healthCheck=null;throw e}));if(h.member_number!==true||h.categories_v2!==true)throw new Error("학생 번호 저장 기능을 준비 중입니다. 교사에게 알려 주세요.");}
let refreshHandler=()=>location.reload();
export function setRefresh(handler){refreshHandler=handler}
const nav=document.querySelector(".topbar .nav");
if(nav){const page=document.body.dataset.page;const back=link(page==="gallery"||page==="admin"?"← 홈":"← 전시관",page==="gallery"||page==="admin"?"../index.html":"index.html","nav-back");nav.prepend(back);const reload=button("↻ 새로고침",async()=>{reload.disabled=true;try{await refreshHandler()}finally{reload.disabled=false}},"nav-refresh");nav.append(reload)}

export function select(list,value,attrs={}){const n=el("select",attrs,...list.map(x=>Array.isArray(x)?el("option",{value:x[0]},x[1]):el("option",{value:x},x)));if(value!==undefined)n.value=String(value);return n}
export function hero(title,desc="",label="STUDENT LAB"){return el("section",{class:"hero"},el("p",{class:"eyebrow"},label),el("h1",{},title),desc?el("p",{},desc):null)}
export function status(){return el("div",{class:"status",role:"status","aria-live":"polite"})}
export function tell(n,msg="",type=""){n.className="status "+type;n.textContent=msg}
export function showError(e,n=app){const x=status();tell(x,e.message||String(e),"error");n.replaceChildren(x)}
export function ready(){return /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(CONFIG.supabaseUrl)&&!!CONFIG.publishableKey}
export const base=()=>CONFIG.supabaseUrl.replace(/\/$/,"");
export async function api(action,data={},token=""){
 if(!ready())throw new Error("서비스 준비 중입니다. 관리자가 Supabase 연동을 완료하면 이용할 수 있습니다.");
 const read=["health","list","detail","feedback_snapshot","comments","my_reactions","public_file","admin_me","admin_list","admin_export","admin_file","admin_versions"].includes(action);
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),read?25000:60000);let res,out;
 try{res=await fetch(base()+"/functions/v1/junivlab-api",{method:"POST",headers:{"Content-Type":"application/json",apikey:CONFIG.publishableKey,...(token?{Authorization:"Bearer "+token}:{})},body:JSON.stringify({action,...data}),cache:"no-store",credentials:"omit",signal:controller.signal});out=await res.json()}
 catch(e){if(e.name==="AbortError")throw new Error(read?"서버 응답이 지연됩니다. 잠시 후 새로고침하세요.":"서버 응답이 지연됩니다. 처리 결과를 확인한 뒤 다시 시도하세요.");throw new Error(navigator.onLine===false?"인터넷 연결을 확인해 주세요.":"서버에 연결하지 못했습니다. 잠시 후 다시 시도하세요.")}
 finally{clearTimeout(timer)}
 if(!res.ok){const e=new Error(out.error||"요청을 완료하지 못했습니다.");e.status=res.status;throw e}return out
}
let ephemeralVisitor;
export function visitor(){if(ephemeralVisitor)return ephemeralVisitor;for(const storage of ["localStorage","sessionStorage"]){try{const s=window[storage];let id=s.getItem("jl-visitor");if(!/^[0-9a-f-]{36}$/i.test(id||"")){id=crypto.randomUUID();s.setItem("jl-visitor",id)}return ephemeralVisitor=id}catch{}}return ephemeralVisitor=crypto.randomUUID()}
export function getId(){return new URLSearchParams(location.search).get("id")||""}
export function mask(n){const c=Array.from(n.replace(/\s/g,""));return c.length<=1?"0":c.length===2?c[0]+"0":c[0]+"0".repeat(c.length-2)+c.at(-1)}
export function metrics(c={}){return el("div",{class:"stats"},el("span",{title:"체험", "aria-label":"체험 "+(c.views||0)},"▶ "+(c.views||0)),el("span",{title:"댓글","aria-label":"댓글 "+(c.comments||0)},"💬 "+(c.comments||0)),el("span",{title:"반응","aria-label":"반응 "+Object.values(c.reactions||{}).reduce((a,b)=>a+Number(b),0)},"♥ "+Object.values(c.reactions||{}).reduce((a,b)=>a+Number(b),0)))}
export function formInfo(initial={}, {requireNumber=true}={}){
 const defaultYear=Number(new Intl.DateTimeFormat("en",{year:"numeric",timeZone:"Asia/Seoul"}).format(new Date()));
 const year=input({type:"number",min:2000,max:2100,value:initial.school_year??defaultYear,required:true});
 const title=input({maxlength:150,required:true,placeholder:"작품의 제목",value:initial.title||""});
 const mode=select(MODES,initial.mode||"기본모드",{required:true});
 const team=select([["individual","개인 제작"],["team","팀 제작"]],(initial.members||[]).length>1?"team":"individual");
 const members=el("div"),addBtn=button("＋ 팀원 추가",()=>{if(members.children.length<30)addMember({});else alert("최대 30명까지 등록할 수 있습니다.")},"small");
 function addMember(m={}){
  const grade=select([1,2,3],m.grade||2,{required:true}),room=select(Array.from({length:30},(_,i)=>i+1),m.room||1,{required:true}),number=input({type:"number",inputmode:"numeric",min:1,max:99,step:1,required:requireNumber,placeholder:"번호",value:m.number??""}),name=input({required:true,maxlength:50,placeholder:"이름",value:m.name||""});
  const row=el("div",{class:"member"},field("학년",grade),field("반",room),field("번호",number),el("div",{class:"name"},field("이름",name)));
  row._values=()=>({grade:Number(grade.value),room:Number(room.value),number:number.value===""?null:Number(number.value),name:name.value.trim()});
  const del=button("삭제",()=>{if(members.children.length>1)row.remove()},"small");row.append(del);members.append(row);
 }
 for(const m of initial.members?.length?initial.members:[{}])addMember(m);
 function sync(){if(team.value==="individual"){while(members.children.length>1)members.lastChild.remove();addBtn.hidden=true}else addBtn.hidden=false;for(const row of members.children)row.lastChild.hidden=team.value==="individual"}
 team.addEventListener("change",()=>{if(team.value==="individual"&&members.children.length>1&&!confirm("대표 제작자 외 입력한 팀원 정보를 지울까요?")){team.value="team";return}sync()});sync();
 const boxes=TOPICS.map(t=>{const chk=input({type:"checkbox",value:t,checked:(initial.topics||[]).map(x=>x==="에너지"?"일과 에너지":x).includes(t)});return [chk,el("label",{class:"check"},chk,t)]});
 const values=fields.map(([key,label,placeholder])=>{const a=el("textarea",{rows:3,maxlength:key==="description"?10000:6000,placeholder},initial[key]||"");return [key,a,field(label,a,"선택 입력")]});
 const node=el("div",{class:"stack form-groups"},
  group("제작자 정보","required-group",el("div",{class:"grid2"},field("학년도",year),field("제작 형태",team)),members,el("div",{class:"row"},addBtn),el("small",{},"학년·반·번호·실명은 교사에게만 공개됩니다. 전시관에는 이름을 마스킹하여 표시합니다.")),
  group("작품 정보","required-group",field("작품 제목",title,"제목은 그대로 공개됩니다. 실명·학번·연락처를 넣지 마세요."),field("시뮬레이션 유형 (1개)",mode),el("fieldset",{},el("legend",{},"물리학 영역 (복수 선택)"),el("div",{class:"grid2 option-grid"},boxes.map(x=>x[1])))),
  group("시뮬레이션 설명 (선택)","optional-group",el("small",{},"워크북 내용을 활용하세요. 전시관에서는 접힌 상태로 표시됩니다."),values.map(x=>x[2])));
 function get(){const topics=boxes.filter(x=>x[0].checked).map(x=>x[0].value);if(!topics.length)throw new Error("물리학 영역을 한 가지 이상 선택하세요.");return{school_year:Number(year.value),title:title.value,mode:mode.value,topics,members:[...members.children].map(n=>n._values()),...Object.fromEntries(values.map(x=>[x[0],x[1].value]))}}
 return {node,get};
}
export async function thumbnail(file){
 if(!file)return null;if(!/^image\/(png|jpeg|webp)$/.test(file.type))throw new Error("PNG, JPG, WebP 이미지만 첨부하세요.");
 const bitmap=await createImageBitmap(file);try{for(const w of [960,640,480,320]){const h=Math.round(w*9/16),c=document.createElement("canvas");c.width=w;c.height=h;const x=c.getContext("2d");x.fillStyle="#101827";x.fillRect(0,0,w,h);const scale=Math.min(w/bitmap.width,h/bitmap.height);x.drawImage(bitmap,(w-bitmap.width*scale)/2,(h-bitmap.height*scale)/2,bitmap.width*scale,bitmap.height*scale);const data=c.toDataURL("image/png").split(",")[1];if(data.length<850000)return data}throw new Error("대표 이미지를 축소할 수 없습니다.")}finally{bitmap.close()}
}

// Short-lived, tab-local public-only cache. Never store passwords, tokens, or administrator data.
const PUBLIC_PREFIX="jl-public-v5:";
try{for(let i=sessionStorage.length-1;i>=0;i--){const k=sessionStorage.key(i);if(k?.startsWith("jl-public-v4:"))sessionStorage.removeItem(k)}}catch{}
export function publicCached(key,maxAge=60000){try{const c=JSON.parse(sessionStorage.getItem(PUBLIC_PREFIX+key)||"null");return c&&Date.now()-c.time<maxAge?c.value:null}catch{return null}}
export function publicCache(key,value){try{const k=PUBLIC_PREFIX+key,raw=JSON.stringify({time:Date.now(),value});if(raw.length>750000)return;sessionStorage.setItem(k,raw)}catch{}}
export function clearPublicCache(){try{for(let i=sessionStorage.length-1;i>=0;i--){const k=sessionStorage.key(i);if(k?.startsWith(PUBLIC_PREFIX))sessionStorage.removeItem(k)}}catch{}}
export async function fetchSource(url){const r=await fetch(url,{credentials:"omit",referrerPolicy:"no-referrer",cache:"no-store"});if(!r.ok)throw new Error("파일 다운로드에 실패했습니다.");return r.text()}
export async function publicSource(p){
 // Called only after live authorization of this published version; only one bounded HTML entry.
 const key="source",cached=publicCached(key,90000);if(p.version_id&&cached?.version===p.version_id)return cached.html;
 let html;try{html=await fetchSource(p.file_url||(await api("public_file",{id:p.id})).url)}catch{const fresh=await api("detail",{id:p.id,include_file:true});if(fresh.version_id!==p.version_id){location.reload();throw new Error("새 버전이 공개되었습니다.")}html=await fetchSource(fresh.file_url||(await api("public_file",{id:p.id})).url)}
 if(p.version_id)publicCache(key,{version:p.version_id,html});return html;
}
// Runs inside the opaque-origin player. Only returns a PNG; no admin data enters the iframe.
function captureBridge(nonce){
 const code=function(nonce){
  window.addEventListener("message",async e=>{
   if(e.source!==parent||e.data?.type!=="jl-capture"||e.data?.nonce!==nonce)return;
   let data=null;
   try{
    const visible=[...document.querySelectorAll("canvas,svg")].map(node=>({node,r:node.getBoundingClientRect()})).filter(x=>x.r.width>=100&&x.r.height>=70&&getComputedStyle(x.node).visibility!=="hidden"&&getComputedStyle(x.node).display!=="none").sort((a,b)=>b.r.width*b.r.height-a.r.width*a.r.height);
    for(const {node,r} of visible.slice(0,3)){
     try{
      let drawable=node,cleanup=()=>{};
      if(node.tagName.toLowerCase()==="svg"){const copy=node.cloneNode(true);copy.setAttribute("xmlns","http://www.w3.org/2000/svg");copy.setAttribute("width",r.width);copy.setAttribute("height",r.height);const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)],{type:"image/svg+xml"}));const img=new Image();cleanup=()=>URL.revokeObjectURL(url);await new Promise((ok,no)=>{img.onload=ok;img.onerror=no;img.src=url});drawable=img}
      try{for(const w of [960,640,480,320]){const c=document.createElement("canvas");c.width=w;c.height=w*9/16;const x=c.getContext("2d");x.fillStyle=getComputedStyle(document.body).backgroundColor; x.fillRect(0,0,c.width,c.height);const sc=Math.min(c.width/r.width,c.height/r.height);x.drawImage(drawable,(c.width-r.width*sc)/2,(c.height-r.height*sc)/2,r.width*sc,r.height*sc);const out=c.toDataURL("image/png").split(",")[1];if(out.length<850000){data=out;break}}}finally{cleanup()}
      if(data)break;
     }catch{}
    }
   }catch{}
   parent.postMessage({type:"jl-thumbnail",nonce,data},"*");
  });
 };
 return "<script>("+code.toString()+")("+JSON.stringify(nonce)+");<"+"/script>";
}
function coverImage(info){
 const c=document.createElement("canvas");c.width=960;c.height=540;const x=c.getContext("2d"),g=x.createLinearGradient(0,0,960,540);g.addColorStop(0,"#14273b");g.addColorStop(1,"#282040");x.fillStyle=g;x.fillRect(0,0,960,540);x.strokeStyle="#385b72";x.lineWidth=2;for(let i=0;i<8;i++){x.beginPath();x.moveTo(0,i*80);x.lineTo(960,i*80);x.stroke()}x.fillStyle="#8bd5e8";x.font="bold 30px sans-serif";x.fillText(info.mode||"시뮬레이션",60,110);x.fillStyle="#fff";x.font="bold 52px sans-serif";const title=(info.topics||[]).slice(0,3).join(" · ")||"물리학";x.fillText(title,60,260,840);x.font="24px sans-serif";x.fillStyle="#b0c7d5";x.fillText("JunivLab  /  대표 표지",60,454);return c.toDataURL("image/png").split(",")[1]
}

export const CSP="default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; worker-src blob:; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
export function isolatedHTML(raw,bridge=""){return '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+CSP+'"><meta name="referrer" content="no-referrer">'+bridge+raw}
export function player(getUrl,{label="시뮬레이션",onStart=()=>{},autoplay=false,getSource=null,capture=false}={}){
 const area=el("div",{class:"framearea"}),exit=button("전체 화면 닫기",()=>document.exitFullscreen?.(),"close-full small"),message=status();
 let iframe=null,busy=false,frameReady=null;const nonce=crypto.randomUUID();
 const fullscreen=button("⛶ 전체 화면",async()=>{try{await area.requestFullscreen()}catch{tell(message,"이 브라우저에서는 전체 화면을 지원하지 않습니다.","error")}},"small");
 const reload=button("↻ 다시 실행",()=>start(),"small");
 const stop=button("■ 종료",()=>{if(!iframe)return;if(document.fullscreenElement===area)document.exitFullscreen?.();iframe.remove();iframe=null;area.replaceChildren(startScreen);tell(message,"체험을 종료했습니다.");stop.disabled=true},"small");stop.disabled=true;
 async function start(){if(busy)return;busy=true;reload.disabled=true;tell(message,"불러오는 중…");try{const content=getSource?await getSource():await fetchSource(await getUrl());
  if(iframe)iframe.remove();iframe=el("iframe",{sandbox:"allow-scripts",referrerpolicy:"no-referrer",title:label,allow:"camera 'none'; microphone 'none'; geolocation 'none'; payment 'none'"});frameReady=new Promise(resolve=>{iframe.addEventListener("load",resolve,{once:true});setTimeout(resolve,2500)});iframe.srcdoc=isolatedHTML(content,capture?captureBridge(nonce):"");area.replaceChildren(iframe,exit);stop.disabled=false;tell(message);Promise.resolve(onStart()).catch(()=>{});
 }catch(e){tell(message,e.message,"error")}finally{busy=false;reload.disabled=false}}
 const startScreen=el("div",{class:"start"},el("div",{},el("h2",{},"시뮬레이션 체험"),el("p",{class:"muted"},"버튼을 누르면 작품을 시작합니다.")),button("▶ 체험 시작",start,"primary"));area.append(startScreen);
 const node=el("section",{class:"frame-shell"},el("div",{class:"frame-toolbar"},el("strong",{},label),el("div",{class:"action-set"},reload,stop,fullscreen)),message,area);
 if(autoplay)start();return {node,start,async capture(info){if(!iframe)await start();if(!iframe)return {data:coverImage(info),kind:"cover"};await frameReady;const frame=iframe;const data=await new Promise(resolve=>{let timer;function done(value){clearTimeout(timer);window.removeEventListener("message",receive);resolve(value)}function receive(e){if(e.source!==frame.contentWindow||e.origin!=="null"||e.data?.nonce!==nonce||e.data?.type!=="jl-thumbnail")return;const value=e.data.data;done(typeof value==="string"&&value.length<850000&&value.startsWith("iVBORw0KGgo")?value:null)}window.addEventListener("message",receive);timer=setTimeout(()=>done(null),2600);frame.contentWindow.postMessage({type:"jl-capture",nonce},"*")});return data?{data,kind:"graphic"}:{data:coverImage(info),kind:"cover"}},stop(){if(iframe){iframe.remove();iframe=null;area.replaceChildren(startScreen);stop.disabled=true}}};
}
export async function directUpload(url,file,onProgress){
 return new Promise((resolve,reject)=>{const x=new XMLHttpRequest();x.open("PUT",url);x.setRequestHeader("Content-Type","application/octet-stream");x.upload.onprogress=e=>{if(e.lengthComputable)onProgress(e.loaded/e.total)};x.onload=()=>x.status>=200&&x.status<300?resolve():reject(new Error("파일 업로드 실패 ("+x.status+"). 용량 및 저장소 상태를 확인해 주세요."));x.onerror=()=>reject(new Error("네트워크 오류로 업로드하지 못했습니다."));x.send(file)});
}

// TUS signed-upload protocol for larger files. In-page retry keeps the offset/URL.
export async function resumableUpload(reservation,file,onProgress){
 const endpoint=base().replace(/\.supabase\.co$/, ".storage.supabase.co")+"/storage/v1/upload/resumable";
 const headers={"Tus-Resumable":"1.0.0","x-signature":reservation.upload_token,apikey:CONFIG.publishableKey};
 const meta=Object.entries({bucketName:"jl-source",objectName:reservation.path,contentType:"application/octet-stream",cacheControl:"3600"}).map(([k,v])=>k+" "+btoa(v)).join(",");
 if(!reservation.tusUrl){
  const r=await fetch(endpoint,{method:"POST",headers:{...headers,"Upload-Length":String(file.size),"Upload-Metadata":meta},credentials:"omit"});
  if(!r.ok||!r.headers.get("Location"))throw new Error("대용량 업로드 시작에 실패했습니다 ("+r.status+").");
  const u=new URL(r.headers.get("Location"),endpoint);
  if(u.origin!==new URL(endpoint).origin&&u.origin!==new URL(base()).origin)throw new Error("업로드 주소가 올바르지 않습니다.");
  reservation.tusUrl=u.href;reservation.offset=0;
 }
 let offset=reservation.offset||0,failures=0,chunk=6*1024*1024;
 if(reservation.needsHead){
  const r=await fetch(reservation.tusUrl,{method:"HEAD",headers,credentials:"omit"});
  if(!r.ok)throw new Error("업로드 세션이 만료되었습니다. 파일을 다시 선택해 제출하세요.");
  offset=Number(r.headers.get("Upload-Offset"));reservation.offset=offset;reservation.needsHead=false;
 }
 while(offset<file.size){
  try{
   const r=await fetch(reservation.tusUrl,{method:"PATCH",headers:{...headers,"Content-Type":"application/offset+octet-stream","Upload-Offset":String(offset)},body:file.slice(offset,Math.min(file.size,offset+chunk)),credentials:"omit"});
   if(!r.ok)throw new Error("업로드 오류 "+r.status);
   const next=Number(r.headers.get("Upload-Offset"));
   if(!Number.isFinite(next)||next<=offset||next>file.size)throw new Error("업로드 오프셋 오류");
   reservation.offset=offset=next;failures=0;onProgress(offset/file.size);
  }catch(e){
   reservation.needsHead=true;
   if(++failures>3)throw new Error("네트워크 오류입니다. 이 화면에서 다시 제출하면 중단된 지점부터 이어서 시도합니다.");
   await new Promise(r=>setTimeout(r,failures*1200));
   try{const h=await fetch(reservation.tusUrl,{method:"HEAD",headers,credentials:"omit"});if(h.ok&&h.headers.get("Upload-Offset")!==null){const n=Number(h.headers.get("Upload-Offset"));if(Number.isFinite(n)&&n>=0&&n<=file.size){reservation.offset=offset=n;reservation.needsHead=false}}}catch{}
  }
 }
}

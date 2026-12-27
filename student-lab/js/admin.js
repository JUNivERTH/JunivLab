import {CONFIG} from "./config.js";
import {clearPublicCache,app,api,base,hero,el,status,tell,button,link,input,field,select,badge,formInfo,fmtDate,formatSize,player,thumbnail,mask,REACTIONS,fields,ready,group,setRefresh,memberLabel,requireNumberSupport} from "./common.js?v=20261228a";
import {isRecommended,isPinned,engagement,reactionCount,recommendSort,pinSort} from "./placement.js?v=20261228b";
import {ZipArchive,saveBlob,csv,safeName} from "./zip.js";
const SESSION="jl-admin-session",VERIFIER="jl-admin-pkce", msg=status();
let session=null,works=[],detail=null,selected=new Set(),adminSettings=null;
function b64url(a){return btoa(String.fromCharCode(...new Uint8Array(a))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")}
function redirectUrl(){return location.origin+location.pathname}
async function authToken(grant,body){const r=await fetch(base()+"/auth/v1/token?grant_type="+grant,{method:"POST",headers:{apikey:CONFIG.publishableKey,"Content-Type":"application/json"},body:JSON.stringify(body),credentials:"omit"});const d=await r.json();if(!r.ok||!d.access_token)throw new Error("GitHub 인증을 완료하지 못했습니다. 다시 로그인하세요.");session={access_token:d.access_token,refresh_token:d.refresh_token,expires_at:Date.now()+Number(d.expires_in||3600)*1000};sessionStorage.setItem(SESSION,JSON.stringify(session));return session}
async function beginLogin(){if(!ready())throw new Error("Supabase 설정 파일을 먼저 작성하세요.");const v=b64url(crypto.getRandomValues(new Uint8Array(48)));sessionStorage.setItem(VERIFIER,v);const challenge=b64url(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v)));const q=new URLSearchParams({provider:"github",redirect_to:redirectUrl(),code_challenge:challenge,code_challenge_method:"s256"});location.assign(base()+"/auth/v1/authorize?"+q)}
let refreshingToken=null;
async function getSession(){if(!session)throw new Error("관리자 로그인이 필요합니다.");if(session.expires_at<Date.now()+60000){if(!session.refresh_token)throw new Error("다시 로그인하세요.");await (refreshingToken??=authToken("refresh_token",{refresh_token:session.refresh_token}).finally(()=>{refreshingToken=null}))}return session.access_token}
async function call(action,data={}){return api(action,data,await getSession())}
async function logout(){try{if(session)await fetch(base()+"/auth/v1/logout",{method:"POST",headers:{apikey:CONFIG.publishableKey,Authorization:"Bearer "+session.access_token}})}catch{}session=null;sessionStorage.removeItem(SESSION);sessionStorage.removeItem(VERIFIER);location.replace(redirectUrl())}
function loginView(error=""){const feedback=status();tell(feedback,error,error?"error":"");const b=button("GitHub 계정으로 로그인",async()=>{b.disabled=true;try{await beginLogin()}catch(e){tell(feedback,e.message,"error");b.disabled=false}},"primary");app.replaceChildren(hero("관리자 페이지","JunivLab 소유자의 GitHub 계정만 관리자 권한을 가질 수 있습니다.","ADMIN"),el("section",{class:"panel stack"},feedback,b,el("p",{class:"help"},"학생 제출 및 댓글에는 GitHub 로그인이나 개인 계정이 필요하지 않습니다.")))}
async function init(){
 try{
  const params=new URLSearchParams(location.search),code=params.get("code");
  if(params.get("error")){history.replaceState(null,"",location.pathname);throw new Error("GitHub 로그인이 취소되었거나 실패했습니다.")}
  if(code){const v=sessionStorage.getItem(VERIFIER);history.replaceState(null,"",location.pathname);sessionStorage.removeItem(VERIFIER);if(!v)throw new Error("로그인 요청이 만료되었습니다.");await authToken("pkce",{auth_code:code,code_verifier:v})}
  else {try{session=JSON.parse(sessionStorage.getItem(SESSION)||"null")}catch{}}
  if(!session){loginView();return}
  adminSettings=await call("admin_me");build();await refresh();
 }catch(e){sessionStorage.removeItem(SESSION);session=null;loginView(e.message)}
}
const dashboard=el("div",{class:"grid4"}),list=el("section",{class:"panel"}),detailHolder=el("div",{class:"admin-details"}),filters=el("div",{class:"toolbar"}),downloadStatus=status(),settingsStatus=status();
const search=input({type:"search",placeholder:"제목·학반·번호·이름"}),year=select([["","전체 학년도"]],""),grade=select([["","전체 학년"],...[[1,"1학년"],[2,"2학년"],[3,"3학년"]]],""),room=select([["","전체 반"],...Array.from({length:30},(_,i)=>[i+1,(i+1)+"반"])],""),state=select([["","전체 상태"],["pending","승인 대기"],["approved","게시 완료"],["rejected","수정 요청"],["hidden","게시 중단"]],"");
const pd=el("div",{class:"row"}),placementTabs=el("nav",{class:"placement-tabs","aria-label":"전시 상태"}),placementStatus=status();
let placementFilter="all";const placementBusy=new Set();
const publicWork=p=>!!p.published&&!p.hidden;
const matchesPlacement=p=>placementFilter==="all"||(placementFilter==="recommended"?isRecommended(p):isPinned(p));
function placementButton(p,kind){
 const isRec=kind==="recommended",active=isRec?isRecommended(p):isPinned(p),label=isRec?"추천":"고정";
 const b=el("button",{type:"button",class:"placement-toggle "+(isRec?"recommend-toggle":"pin-toggle"),"aria-pressed":String(active),"data-placement-id":p.id,"data-placement-kind":kind,disabled:placementBusy.has(p.id)||(!active&&!publicWork(p)),title:active?label+" 해제":publicWork(p)?label+" 등록":"공개 작품에만 "+label+" 가능",onclick:()=>togglePlacement(p.id,kind)},el("span",{"aria-hidden":"true",class:"placement-icon"},isRec?(active?"★":"☆"):"📌"),el("span",{},active?label+" 해제":label+" 등록"));
 return b;
}
function placementControls(p){return el("div",{class:"placement-controls","aria-label":"추천 및 상단 고정"},placementButton(p,"recommended"),placementButton(p,"pinned"))}
function syncPlacementControls(id){
 const p=works.find(x=>x.id===id);if(!p)return;
 for(const old of detailHolder.querySelectorAll("[data-placement-id]"))if(old.dataset.placementId===id)old.replaceWith(placementButton(p,old.dataset.placementKind));
}
async function togglePlacement(id,kind){
 const p=works.find(x=>x.id===id);if(!p||placementBusy.has(id))return;
 if(refreshing){tell(placementStatus,"목록을 불러오는 중입니다. 잠시 후 다시 시도하세요.","error");return}
 const active=kind==="recommended"?isRecommended(p):isPinned(p);
 if(!active&&!publicWork(p)){tell(placementStatus,"공개 중인 작품만 추천·고정할 수 있습니다.","error");return}
 const label=kind==="recommended"?"추천":"상단 고정";
 placementBusy.add(id);draw();syncPlacementControls(id);tell(placementStatus,label+" "+(active?"해제":"등록")+" 중…");
 try{
  const r=await call("admin_placement",{id,[kind]:!active});
  p.featured_order=r.featured_order;p.pinned_at=r.pinned_at;clearPublicCache();
  tell(placementStatus,p.latest.info.title+" · "+label+" "+(active?"해제":"등록")+" 완료","success");
 }catch(e){tell(placementStatus,e.message,"error")}
 finally{placementBusy.delete(id);draw();syncPlacementControls(id)}
}
function drawPlacementTabs(){
 placementTabs.replaceChildren(...[["all","전체",works.length],["recommended","★ 추천",works.filter(isRecommended).length],["pinned","📌 고정",works.filter(isPinned).length]].map(([value,label,count])=>el("button",{type:"button",class:"placement-tab","aria-pressed":String(placementFilter===value),onclick:()=>{placementFilter=value;draw()}},label,el("span",{class:"tab-count"},count))));
}

const uploadOn=input({type:"checkbox"}),commentsOn=input({type:"checkbox"}),common=input({type:"password",autocomplete:"new-password",minlength:6,placeholder:"변경할 때만 입력"});
const noPII=input({type:"checkbox"}),includeHTML=input({type:"checkbox",checked:true}),includeThumb=input({type:"checkbox",checked:true});
function stateOf(p){return p.pending?"pending":p.hidden?"hidden":p.published?"approved":p.latest?.state==="rejected"?"rejected":"pending"}
const stateLabel={pending:"승인 대기",approved:"게시 완료",rejected:"수정 요청",hidden:"게시 중단",superseded:"이전 버전",uploading:"업로드 중"};
function filtered(){const q=search.value.toLocaleLowerCase().trim();return works.filter(p=>{const i=p.latest.info;return matchesPlacement(p)&&(!year.value||String(i.school_year)===year.value)&&(!grade.value&&!room.value||i.members.some(m=>(!grade.value||String(m.grade)===grade.value)&&(!room.value||String(m.room)===room.value)))&&(!state.value||(state.value==="approved"?p.published&&!p.hidden:stateOf(p)===state.value))&&(!q||[i.title,i.school_year,...i.members.map(m=>memberLabel(m)+" "+m.grade+"-"+m.room+(m.number==null?"":"-"+m.number))].join(" ").toLocaleLowerCase().includes(q))})}
function build(){
 uploadOn.checked=adminSettings.upload_enabled;commentsOn.checked=adminSettings.comments_enabled;
 const settingsForm=el("form",{class:"panel stack group settings-group",id:"settings"},el("h2",{class:"group-title"},"운영 설정"),el("div",{class:"grid2 option-grid"},el("label",{class:"check"},uploadOn,"신규 작품 등록 허용"),el("label",{class:"check"},commentsOn,"댓글·반응 등록 허용")),field("수업용 공통 비밀번호",common,adminSettings.has_password?"변경할 때만 입력하세요.":"신규 등록 전 설정하세요."),el("div",{class:"action-set"},el("button",{type:"submit",class:"primary"},"설정 저장")),settingsStatus,el("div",{class:"subgroup stack storage-tools"},el("h3",{},"저장소 관리"),el("p",{class:"help"},"24시간 이상 경과한 미완료 업로드와 삭제 잔여 파일을 정리합니다."),button("미완료·삭제 파일 정리",async()=>{if(!confirm("미완료 업로드와 삭제 잔여 파일을 정리할까요?"))return;try{const r=await call("admin_cleanup");tell(settingsStatus,"정리 완료: 미완료 "+r.removed+"건, 삭제 잔여 "+r.deleted+"건","success")}catch(e){tell(settingsStatus,e.message,"error")}},"small")));
 settingsForm.addEventListener("submit",async e=>{e.preventDefault();const b=settingsForm.querySelector("button");b.disabled=true;try{await call("admin_settings",{upload_enabled:uploadOn.checked,comments_enabled:commentsOn.checked,common_password:common.value||undefined});common.value="";tell(settingsStatus,"설정을 저장했습니다.","success")}catch(e){tell(settingsStatus,e.message,"error")}finally{b.disabled=false}});
 filters.classList.add("admin-filters");filters.replaceChildren(field("검색",search),field("학년도",year),field("학년",grade),field("반",room),field("상태",state));
 for(const f of [search,year,grade,room,state])f.addEventListener(f===search?"input":"change",draw);
 const manage=el("section",{class:"admin-zone",id:"works"},el("div",{class:"section-head"},el("h2",{},"작품 관리"),button("↻ 목록 새로고침",refresh)),el("section",{class:"panel filter-panel"},filters,placementTabs,el("p",{class:"help placement-admin-note"},"☆ 추천: 체험 1 · 댓글 3 · 반응 2점으로 자동 정렬  |  📌 고정: 집계와 관계없이 최상단에 표시"),pd,placementStatus),list,detailHolder);
 const downloads=el("section",{class:"panel stack group download-group",id:"downloads"},el("h2",{class:"group-title"},"활동 자료 다운로드"),el("p",{class:"help"},"목록에서 작품을 선택하거나 현재 검색 결과를 내보냅니다."),el("div",{class:"grid2 option-grid"},el("label",{class:"check"},noPII,"개인정보 축소 (AI 분석용)"),el("label",{class:"check"},includeHTML,"HTML 원본 및 이전 버전 포함"),el("label",{class:"check"},includeThumb,"대표 이미지 포함")),el("small",{},"HTML·이미지에는 개인정보가 남아 있을 수 있습니다."),el("div",{class:"action-set equal-actions"},button("선택 작품 ZIP",()=>downloadZip(works.filter(p=>selected.has(p.id))),"primary"),button("현재 필터 ZIP",()=>downloadZip(filtered())),button("제출 현황 CSV",()=>summaryCSV(filtered()))),downloadStatus);
 app.replaceChildren(el("div",{class:"hero-actions"},hero("JunivLab 관리자","작품 검토 · 피드백 · 활동 자료 관리","ADMIN"),button("로그아웃",logout)),el("nav",{class:"admin-nav","aria-label":"관리 기능"},link("작품 관리","#works"),link("자료 다운로드","#downloads"),link("운영 설정","#settings")),msg,dashboard,manage,downloads,settingsForm);
 setRefresh(refresh);
}
let refreshing=false;
async function refresh(){
 if(refreshing||placementBusy.size)return;refreshing=true;tell(msg,"작품을 불러오는 중…");try{let all=[];for(let page=0;;page++){const r=await call("admin_list",{page});all.push(...r.items);if(!r.more)break}works=all;const y=year.value;year.replaceChildren(el("option",{value:""},"전체 학년도"),...[...new Set(works.map(p=>p.latest.info.school_year))].sort((a,b)=>b-a).map(n=>el("option",{value:n},n+"학년도")));year.value=y;selected=new Set([...selected].filter(id=>works.some(p=>p.id===id)));draw();tell(msg)}catch(e){tell(msg,e.message,"error")}finally{refreshing=false}
}
function stat(label,n,filter){return el(filter===undefined?"div":"button",{class:"stat "+(filter==="pending"?"stat-pending":""),type:filter===undefined?undefined:"button",onclick:filter===undefined?undefined:()=>{state.value=filter;placementFilter="all";draw();document.getElementById("works").scrollIntoView({behavior:"smooth"})}},el("small",{},label),el("strong",{},n))}
function draw(){
 dashboard.replaceChildren(stat("전체 작품",works.length,""),stat("승인 대기",works.filter(p=>p.pending).length,"pending"),stat("공개 작품",works.filter(p=>p.published&&!p.hidden).length,"approved"),stat("피드백 댓글",works.reduce((n,p)=>n+(Number(p.counts.comments||0)),0)));
 drawPlacementTabs();const items=filtered().sort(placementFilter==="pinned"?pinSort:placementFilter==="recommended"?recommendSort:(a,b)=>Number(!!b.pending)-Number(!!a.pending));pd.className="selection-bar";pd.replaceChildren(el("span",{class:"count"},items.length+"개 작품 · "+selected.size+"개 선택"),el("div",{class:"action-set"},button("목록 모두 선택",()=>{items.forEach(p=>selected.add(p.id));draw()}),button("선택 해제",()=>{selected.clear();draw()})));
 list.replaceChildren(...items.map(p=>{const v=p.latest,cb=input({type:"checkbox",checked:selected.has(p.id),"aria-label":v.info.title+" 선택"});cb.addEventListener("change",()=>{if(cb.checked)selected.add(p.id);else selected.delete(p.id);draw()});return el("article",{class:"admin-row "+(p.pending?"pending-row":"")},cb,el("div",{class:"title"},el("div",{class:"badges"},badge(stateLabel[stateOf(p)],p.pending?"warn":p.hidden?"danger":"good"),p.pending&&p.published&&!p.hidden?badge("기존 버전 공개 중","good"):null,isRecommended(p)?badge("★ 추천","featured"):null,isPinned(p)?badge("📌 고정","pinned"):null),el("strong",{},v.info.title),el("p",{},v.info.school_year+"학년도 · "+v.info.members.map(memberLabel).join(", ")),el("p",{},"v"+v.revision+" · "+fmtDate(v.submitted_at)+" · "+formatSize(v.file_size)),el("div",{class:"placement-metrics"},el("span",{},"체험 "+(p.counts?.views||0)),el("span",{},"댓글 "+(p.counts?.comments||0)),el("span",{},"반응 "+reactionCount(p)),isRecommended(p)?el("span",{class:"engagement-score"},"추천 점수 "+engagement(p)):null)),el("div",{class:"admin-action-stack"},placementControls(p),el("div",{class:"action-set equal-actions admin-row-actions"},button(p.pending?"검토·승인":"상세 관리",()=>open(p.id),p.pending?"approve-btn":"primary"),button("다운로드",()=>downloadZip([p],true)))))}));
 if(!items.length)list.append(el("div",{class:"empty"},"표시할 작품이 없습니다."));
}
let openSequence=0;
async function open(id){
 const sequence=++openSequence;let p=works.find(x=>x.id===id);if(!p)return;
 detailHolder.replaceChildren(el("div",{class:"panel"},"작품 정보를 불러오는 중…"));detailHolder.scrollIntoView({behavior:"smooth",block:"start"});
 try{
  const result=await call("admin_export",{id});if(sequence!==openSequence)return;detail=result;const versions=result.versions;p={...p,...result.project,pending:versions.find(x=>x.id===result.project.pending_version),published:versions.find(x=>x.id===result.project.published_version),latest:versions[0],counts:result.counts};const active=p.pending?.id||p.published?.id||versions[0].id,verSelect=select(versions.map(v=>[v.id,"v"+v.revision+" · "+(stateLabel[v.state]||v.state)]),active),section=el("div"),fb=status();
  function renderVersion(){
   const v=versions.find(x=>x.id===verSelect.value),f=formInfo(v.info,{requireNumber:false}),image=input({type:"file",accept:"image/png,image/jpeg,image/webp"}),review=el("textarea",{rows:3,maxlength:4000,placeholder:"승인 의견 또는 수정 요청 사유"},v.review_note||""),pw=input({type:"password",minlength:6,placeholder:"새 작품 수정 비밀번호"});
   const preview=player(async()=>(await call("admin_file",{version_id:v.id})).url,{label:"관리자 검토 v"+v.revision,capture:true});
   const form=el("form",{class:"stack"},f.node,group("대표 이미지","file-group",field("대표 이미지 교체",image)),el("button",{type:"submit",class:"primary"},"작품 정보 저장"));
   form.addEventListener("submit",async e=>{e.preventDefault();await run(async()=>{const data=f.get();if(data.members.some(m=>m.number!==null))await requireNumberSupport();return call("admin_update",{version_id:v.id,info:data,thumbnail:await thumbnail(image.files[0])})},"작품 정보를 저장했습니다.")});
   const controls=el("div",{class:"row"},button("HTML 다운로드",async()=>{try{const r=await call("admin_file",{version_id:v.id});const file=await fetch(r.url,{credentials:"omit"});if(!file.ok)throw new Error("파일 다운로드 실패");saveBlob(await file.blob(),"v"+v.revision+"_"+safeName(v.info.title)+".html")}catch(e){tell(fb,e.message,"error")}},"small"),!v.thumbnail_path?button("대표 이미지 자동 생성",()=>run(async()=>{const c=await preview.capture(v.info);return call("admin_thumbnail",{version_id:v.id,thumbnail:c.data})},"대표 이미지를 생성했습니다."),"small primary"):null);
   const approval=v.id===p.pending?.id?group("승인 대기 · 교사 검토","approval-group",el("p",{class:"help"},"미리보기와 제목·설명을 확인하세요. 제목은 원문 그대로 공개되며 실명·학번·연락처가 없어야 합니다. 대표 이미지가 없으면 자동 생성합니다."),field("검토 의견 (선택)",review),el("div",{class:"action-set equal-actions"},button("승인 및 게시",()=>{if(confirm("실제 실행 화면과 개인정보 포함 여부를 확인하셨나요? 이 버전을 공개할까요?"))run(async()=>{if(!v.thumbnail_path){tell(fb,"대표 이미지 생성 중…");const c=await preview.capture(v.info);await call("admin_thumbnail",{version_id:v.id,thumbnail:c.data})}return call("admin_review",{id,version_id:v.id,approve:true,note:review.value})},"게시를 승인했습니다.")},"approve-btn"),button("수정 요청",()=>{if(!review.value.trim()){tell(fb,"수정 요청 이유를 작성하세요.","error");return}run(()=>call("admin_review",{id,version_id:v.id,approve:false,note:review.value}),"수정 요청을 기록했습니다.")},"danger-btn"))):null;
   section.replaceChildren(...[approval,group("실행 화면 및 원본","file-group",el("div",{class:"stats"},el("span",{},"제출 "+fmtDate(v.submitted_at)),el("span",{},"승인 "+fmtDate(v.approved_at)),el("span",{},"대표 이미지 "+(v.thumbnail_path?"등록 완료":"자동 생성 가능"))),v.thumbnail?el("img",{src:v.thumbnail,alt:"현재 대표 이미지",class:"review-thumbnail"}):null,el("p",{class:"help notice"},"실행 화면과 HTML 원본에서 개인정보·외부 연결·비밀 키를 확인하세요."),preview.node,controls),
   el("details",{class:"panel manage-detail"},el("summary",{},"작품 정보 및 대표 이미지 수정"),form),
   group("게시·추천 관리","settings-group",el("div",{class:"grid2"},el("div",{class:"subgroup stack"},el("h3",{},"공개 상태"),button(p.hidden?"다시 공개":"게시 중단",()=>run(()=>call("admin_hide",{id,hidden:!p.hidden}),"게시 상태를 변경했습니다.")),button("작품 전체 삭제",async()=>{if(!confirm("모든 HTML 버전·댓글·반응을 삭제합니다. 복구할 수 없습니다. 진행할까요?"))return;try{await call("admin_delete",{id});detailHolder.replaceChildren();selected.delete(id);await refresh()}catch(e){tell(fb,e.message,"error")}},"danger-btn")),el("div",{class:"subgroup stack"},el("h3",{},"추천 및 상단 고정"),el("p",{class:"help"},"추천 순서는 참여도에 따라 자동으로 정렬됩니다. 고정 작품은 별도로 최상단에 표시됩니다."),placementControls(works.find(x=>x.id===id)||p)))),
   group("작품 수정 비밀번호","settings-group",field("새 비밀번호",pw),el("div",{class:"action-set"},button("비밀번호 변경",()=>run(async()=>{if(!pw.value||pw.value.length<6)throw new Error("6자 이상의 비밀번호를 입력하세요.");return call("admin_reset_password",{id,password:pw.value})},"비밀번호를 재설정했습니다."),"small")))].filter(Boolean));

  }
  let processing=false;
  async function run(fn,success){if(processing)return;processing=true;try{tell(fb,"처리 중…");await fn();clearPublicCache();await refresh();if(sequence===openSequence)await open(id);tell(msg,success,"success");const local=detailHolder.querySelector(".status");if(local)tell(local,success,"success")}catch(e){tell(fb,e.message,"error")}finally{processing=false}}
  verSelect.addEventListener("change",renderVersion);renderVersion();
  const comments=el("section",{class:"panel stack"},el("h2",{},"댓글 관리 ("+result.comments.length+")"),...result.comments.map(c=>el("article",{class:"comment"},el("div",{class:"row between"},el("div",{class:"row"},badge(c.kind),el("strong",{},c.nickname),el("small",{},fmtDate(c.created_at))),button("삭제",()=>{if(confirm("이 댓글을 삭제할까요?"))run(()=>call("admin_remove_comment",{comment_id:c.id}),"댓글을 삭제했습니다.")},"small danger-btn")),el("p",{},c.body))));
  const reactions=el("section",{class:"panel stack"},el("h2",{},"반응 관리 ("+result.reactions.length+")"),el("div",{class:"row"},REACTIONS.map(([k,emoji,label])=>badge(emoji+" "+label+" "+(result.counts.reactions?.[k]||0)))),...result.reactions.map(r=>el("div",{class:"row between"},el("span",{},REACTIONS.find(x=>x[0]===r.kind)?.[2]||r.kind,el("small",{}," · "+fmtDate(r.created_at))),button("삭제",()=>{if(confirm("이 반응을 삭제할까요?"))run(()=>call("admin_remove_reaction",{reaction_id:r.id}),"반응을 삭제했습니다.")},"small danger-btn"))));
  detailHolder.replaceChildren(el("div",{class:"detail-heading"},el("div",{},el("div",{class:"badges"},badge(stateLabel[stateOf(p)],p.pending?"warn":"good")),el("h2",{},p.latest.info.title)),button("닫기",()=>{openSequence++;detailHolder.replaceChildren();detail=null},"small")),fb,el("section",{class:"panel filter-panel"},field("검토할 버전",verSelect)),section,el("details",{class:"panel manage-detail"},el("summary",{},"댓글 및 반응 관리"),comments,reactions));
  detailHolder.scrollIntoView({behavior:"smooth",block:"start"});
 }catch(e){if(sequence!==openSequence)return;const s=status();tell(s,e.message,"error");detailHolder.replaceChildren(s)}
}

function sanitizeText(s,names,anon){let out=String(s??"");if(anon)for(const n of names.filter(Boolean).sort((a,b)=>b.length-a.length))out=out.split(n).join(mask(n));return out}
function exportReport(r,v,anon){
 const i=v.info,names=i.members.map(m=>m.name),s=x=>sanitizeText(x,names,anon),people=anon?i.members.map(m=>mask(m.name)).join(", "):i.members.map(memberLabel).join(", ");
 return "# "+s(i.title)+"\n\n제작자: "+people+"\n"+(anon?"":"학년도: "+i.school_year+"\n")+"유형: "+i.mode+"\n물리학 영역: "+i.topics.join(", ")+"\n제출: "+fmtDate(v.submitted_at)+"\n버전: "+v.revision+"\n\n"+fields.map(([k,label])=>"## "+label+"\n"+s(i[k]||"(미작성)")).join("\n\n")+"\n\n## 교사 검토 의견\n"+s(v.review_note||"(없음)");
}
function summaryCSV(items){
 if(!items.length){tell(downloadStatus,"표시할 작품이 없습니다.","error");return}
 const rows=[["작품ID","학년도","학년","반","번호","제작자","작품명","유형","영역","상태","제출 시각(KST)","체험","댓글","전체 반응"]];
 for(const p of items){const v=p.latest;for(const m of v.info.members)rows.push([p.id,noPII.checked?"":v.info.school_year,noPII.checked?"":m.grade,noPII.checked?"":m.room,noPII.checked?"":m.number??"",noPII.checked?mask(m.name):m.name,sanitizeText(v.info.title,v.info.members.map(m=>m.name),noPII.checked),v.info.mode,v.info.topics.join(" / "),stateLabel[stateOf(p)],fmtDate(v.submitted_at),p.counts.views,p.counts.comments,Object.values(p.counts.reactions||{}).reduce((a,b)=>a+Number(b),0)])}
 saveBlob(new Blob([csv(rows)],{type:"text/csv;charset=utf-8"}),"JunivLab_제출현황.csv");tell(downloadStatus,"제출 현황 CSV를 생성했습니다.","success");
}
let downloading=false;
async function downloadZip(items,single=false){
 if(downloading)return;if(!items.length){tell(downloadStatus,"다운로드할 작품을 선택하세요.","error");return}
 if((includeHTML.checked||includeThumb.checked)&&noPII.checked&&!confirm("HTML과 이미지에는 이름, 학반, 기타 개인정보가 남아 있을 수 있습니다. AI에 제공하기 전에 검토해야 합니다. 원본 파일을 포함할까요?"))return;
 downloading=true;const anon=noPII.checked,html=includeHTML.checked,thumb=includeThumb.checked,zip=new ZipArchive();tell(downloadStatus,"다운로드 자료를 준비하고 있습니다.");
 try{
  for(let k=0;k<items.length;k++){
   const p=items[k];tell(downloadStatus,`[${k+1}/${items.length}] ${p.latest.info.title} 자료 생성 중…`);
   const r=await call("admin_export",{id:p.id}),v=r.versions.find(x=>x.id===r.project.published_version)||r.versions[0];if(!v)continue;
   const names=[...new Set(r.versions.flatMap(x=>x.info.members.map(m=>m.name)))],s=x=>sanitizeText(x,names,anon),dir=safeName((anon?"":v.info.school_year+"_")+s(v.info.title))+"_"+p.id.slice(0,8)+"/";
   await zip.add(dir+"작품정보.md",exportReport(r,v,anon));
   await zip.add(dir+"제작자정보.csv",csv([["학년도","학년","반","번호","제작자"],...v.info.members.map(m=>[anon?"":v.info.school_year,anon?"":m.grade,anon?"":m.room,anon?"":m.number??"",anon?mask(m.name):m.name])]));
   await zip.add(dir+"댓글피드백.csv",csv([["작성일시(KST)","버전","유형","닉네임","내용"],...r.comments.map(c=>[fmtDate(c.created_at),r.versions.find(x=>x.id===c.version_id)?.revision||"",c.kind,anon?"방문자":c.nickname,s(c.body)])]));
   await zip.add(dir+"반응통계.csv",csv([["반응","건수"],...REACTIONS.map(([key,emoji,label])=>[label,r.counts.reactions?.[key]||0]),["체험(브라우저·일 기준)",r.counts.views],["댓글",r.counts.comments]]));
   const changelog="# 제작 및 수정 이력\n\n"+r.versions.map(x=>"## v"+x.revision+" · "+(stateLabel[x.state]||x.state)+"\n제출: "+fmtDate(x.submitted_at)+"\n승인: "+fmtDate(x.approved_at)+"\n검토: "+s(x.review_note||"")+"\n\n"+exportReport(r,x,anon)).join("\n\n");
   await zip.add(dir+"제작및수정이력.md",changelog);
   const report=exportReport(r,v,anon)+"\n\n## 반응 집계\n"+REACTIONS.map(([key,emoji,label])=>"- "+label+": "+(r.counts.reactions?.[key]||0)).join("\n")+"\n- 체험: "+r.counts.views+"\n\n## 누적 피드백\n"+r.comments.map(c=>"- "+fmtDate(c.created_at)+" / "+c.kind+" / "+s(c.body)).join("\n")+"\n\n## 버전 기록\n"+changelog+"\n\n※ 자유 서술문에는 개인정보가 남을 수 있습니다. 외부 AI에 제공하기 전에 직접 확인하십시오. 학생 기록에 대한 사실 확인 없이 AI 분석을 그대로 사용하지 마십시오.";
   await zip.add(dir+"AI분석용_통합자료.md",report);
   if(thumb&&v.thumbnail){const t=await fetch(v.thumbnail,{credentials:"omit"});if(t.ok)await zip.add(dir+"대표이미지.png",await t.blob())}
   if(html)for(const x of r.versions){const a=await call("admin_file",{version_id:x.id}),res=await fetch(a.url,{credentials:"omit"});if(!res.ok)throw new Error("HTML 다운로드 실패: v"+x.revision);await zip.add(dir+(x.id===v.id?"시뮬레이션.html":"이전버전/v"+x.revision+".html"),await res.blob())}
  }
  saveBlob(zip.finish(),"JunivLab_"+(single?safeName(sanitizeText(items[0].latest.info.title,items[0].latest.info.members.map(m=>m.name),anon)):"활동자료_"+items.length+"작품")+".zip");tell(downloadStatus,"ZIP 다운로드 자료 생성 완료","success");
 }catch(e){tell(downloadStatus,e.message,"error")}finally{downloading=false}
}
init();

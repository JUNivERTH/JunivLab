import {app,api,hero,el,tell,status,badge,link,button,input,field,select,fmtDate,getId,visitor,REACTIONS,KINDS,fields,player,metrics,setRefresh,publicSource,publicCached,publicCache,clearPublicCache} from "./common.js?v=20261228a";
const id=getId(),vid=visitor(),msg=status();let opening=false;
app.replaceChildren(hero("시뮬레이션 체험"),msg);tell(msg,"작품 정보를 불러오는 중…");
const cached=publicCached("detail:"+id);if(cached)app.replaceChildren(hero(cached.title,"최신 공개 버전을 확인 중입니다."),msg);
async function open(){if(opening)return;opening=true;try{const p=await api("detail",{id,include_file:true,visitor:vid});publicCache("detail:"+id,{title:p.info.title});render(p)}catch(e){clearPublicCache();app.replaceChildren(hero(e.status===404?"공개된 작품을 찾을 수 없습니다.":"작품을 불러오지 못했습니다."),msg,el("div",{class:"action-set"},button("다시 불러오기",open,"primary"),link("전시관으로","index.html")));tell(msg,e.message,"error")}finally{opening=false}}
setRefresh(open);open();
function render(p){
 let counts=p.counts||{},selected=new Set(p.feedback?.my_reactions||[]),page=0,loaded=p.feedback?.comments?.items||[],moreAvailable=!!p.feedback?.comments?.more,feedbackOpen=p.feedback_open,commentBusy=false,refreshing=false,writes=0,epoch=0,retired=false,verifiedAt=Date.now();
 const pending=new Set(),stat=el("div",{class:"row"}),rmsg=status(),rbox=el("div",{class:"reaction-grid"}),commentBox=el("div"),cm=status(),more=button("이전 피드백 더 보기",()=>loadComments(true),"small");
 const head=el("section",{class:"detail-top stack"},el("div",{class:"badges"},p.featured_order!=null?badge("교사 추천","featured"):null,badge(p.info.mode,"mode"),p.info.topics.map(t=>badge(t))),el("h1",{},p.info.title),el("div",{class:"row between"},el("p",{class:"muted"},"제작자: "+p.info.names.join(", ")+" · v"+p.revision),el("div",{class:"action-set"},button("공유 링크",async()=>{try{await navigator.clipboard.writeText(location.href);tell(msg,"공유 링크를 복사했습니다.","success")}catch{tell(msg,"주소창의 링크를 복사하세요.")}},"small"),link("내 작품 수정","edit.html?id="+encodeURIComponent(id),"btn small"))));
 const feedbackNotice=el("p",{class:"muted",hidden:feedbackOpen},"현재 새 반응과 댓글 등록이 중단되었습니다.");
 function update(){stat.replaceChildren(metrics(counts));rbox.replaceChildren(...REACTIONS.map(([k,emoji,label])=>{const b=button(emoji+" "+label+" "+(counts.reactions?.[k]||0),async()=>{if(pending.has(k)||selected.has(k)||!feedbackOpen)return;pending.add(k);writes++;epoch++;update();try{const r=await api("react",{id,visitor:vid,kind:k});selected.add(k);counts=r.counts;changed();tell(rmsg,"반응이 등록되었습니다.","success")}catch(e){tell(rmsg,e.message,"error")}finally{pending.delete(k);writes--;epoch++;update()}},"small react-btn");b.setAttribute("aria-pressed",String(selected.has(k)));b.disabled=selected.has(k)||pending.has(k)||!feedbackOpen;return b}))}
 const play=player(null,{label:p.info.title,getSource:async()=>{if(Date.now()-verifiedAt>45000){const d=await api("detail",{id,include_file:true});if(d.version_id!==p.version_id){location.reload();throw new Error("새 버전을 불러오는 중입니다.")}p=d;verifiedAt=Date.now()}return publicSource(p)},onStart:async()=>{writes++;epoch++;try{const r=await api("view",{id,visitor:vid});counts=r.counts;changed();update()}finally{writes--;epoch++}}});
 const descriptions=fields.filter(([k])=>p.info[k]?.trim()).map(([k,label])=>el("details",{},el("summary",{},label),el("p",{},p.info[k])));
 const name=input({maxlength:30,placeholder:"닉네임 (선택)"}),kind=select(KINDS),body=el("textarea",{maxlength:2000,required:true,rows:3,placeholder:"체험 소감 또는 물리학적 질문"}),send=el("button",{type:"submit",class:"primary"},"댓글 등록"),lengthNote=el("small",{class:"count"},"0 / 2000");
 body.addEventListener("input",()=>{lengthNote.textContent=body.value.length+" / 2000"});
 const form=el("form",{class:"stack"},el("div",{class:"grid2"},field("닉네임",name),field("피드백 유형",kind)),field("피드백",body),el("div",{class:"row between"},el("small",{},"실명·학번·연락처·비방 표현은 작성하지 마세요."),lengthNote),send,cm);form.hidden=!feedbackOpen;
 function changed(){// Invalidate list counts after an engagement without dropping remembered filters or HTML.
  const items=publicCached("gallery");if(Array.isArray(items)){const item=items.find(x=>x.id===id);if(item){item.counts=counts;publicCache("gallery",items)}}
 }
 form.addEventListener("submit",async e=>{e.preventDefault();if(send.disabled||!feedbackOpen)return;if(!body.value.trim()){tell(cm,"피드백 내용을 입력하세요.","error");body.focus();return}send.disabled=true;writes++;epoch++;try{const r=await api("comment",{id,visitor:vid,kind:kind.value,nickname:name.value,body:body.value});counts=r.counts;body.value="";lengthNote.textContent="0 / 2000";changed();tell(cm,"피드백이 등록되었습니다.","success");update();await loadComments(false)}catch(e){tell(cm,e.message,"error")}finally{writes--;epoch++;send.disabled=false}});
 function comment(c){return el("article",{class:"comment"},el("div",{class:"row"},badge(c.kind),el("strong",{},c.nickname),el("span",{class:"meta"},fmtDate(c.created_at))),el("p",{},c.body))}
 function drawComments(){commentBox.replaceChildren(...loaded.map(comment));if(!loaded.length)commentBox.append(el("p",{class:"muted"},"아직 피드백이 없습니다."));more.hidden=!moreAvailable}
 function setComments(r){page=0;loaded=r.items;moreAvailable=r.more;drawComments()}
 async function loadComments(older=false){if(commentBusy||retired)return;commentBusy=true;more.disabled=true;try{const r=await api("comments",{id,page:older?page+1:0});if(older){page++;const known=new Set(loaded.map(c=>c.id));loaded.push(...r.items.filter(c=>!known.has(c.id)));moreAvailable=r.more;drawComments()}else setComments(r)}catch(e){tell(cm,e.message,"error")}finally{commentBusy=false;more.disabled=false}}
 const descriptionSection=descriptions.length?el("section",{class:"panel group optional-group description-panel"},el("h2",{class:"group-title"},"작품 설명"),descriptions):null;
 app.replaceChildren(head,msg,descriptionSection?el("nav",{class:"view-links","aria-label":"작품 화면 이동"},link("시뮬레이션","#simulation","btn small"),link("작품 설명","#description","btn small"),link("피드백","#feedback","btn small")):null,el("div",{id:"simulation"},play.node),el("p",{class:"help notice"},"외부 링크 또는 개인정보 입력 요청이 보이면 교사에게 알려주세요."),descriptionSection?el("div",{id:"description"},descriptionSection):null,
  el("section",{class:"panel stack group feedback-group",style:"margin-top:18px",id:"feedback"},el("div",{class:"row between"},el("h2",{class:"group-title"},"반응"),stat),rbox,rmsg,feedbackNotice),
  el("section",{class:"panel stack group feedback-group"},el("h2",{class:"group-title"},"피드백 댓글"),el("div",{class:"feedback-form",hidden:!feedbackOpen},form),commentBox,more));tell(msg);update();drawComments();
 if(!p.feedback){api("my_reactions",{id,visitor:vid}).then(r=>{r.items.forEach(v=>selected.add(v));update()}).catch(()=>{});loadComments()}
 async function refreshFeedback(manual=false){
  if(refreshing||retired||writes||commentBusy)return;refreshing=true;const at=epoch;
  try{
   const d=await api("feedback_snapshot",{id,visitor:vid});
   if(retired||at!==epoch)return;
   if(d.version_id!==p.version_id){tell(msg,"새 버전이 공개되었습니다. 새로고침해 주세요.","success");return}
   verifiedAt=Date.now();counts=d.counts;feedbackOpen=d.feedback_open;selected=new Set(d.feedback.my_reactions);form.hidden=!feedbackOpen;form.parentElement.hidden=!feedbackOpen;feedbackNotice.hidden=feedbackOpen;update();
   if(manual||page===0)setComments(d.feedback.comments);
   tell(msg);
  }catch(e){if(e.status===404){retired=true;play.stop();clearPublicCache();clearInterval(timer);app.replaceChildren(hero("공개가 중단된 작품"),link("전시관으로","index.html"));return}if(manual)tell(msg,e.message,"error")}
  finally{refreshing=false}
 }
 setRefresh(()=>refreshFeedback(true));
 let timer=setInterval(()=>{if(!document.hidden&&page===0)refreshFeedback()},45000);
 window.addEventListener("pagehide",()=>{clearInterval(timer);play.stop()});
 window.addEventListener("pageshow",e=>{if(e.persisted){verifiedAt=0;clearInterval(timer);timer=setInterval(()=>{if(!document.hidden&&page===0)refreshFeedback()},45000);refreshFeedback()}});
}

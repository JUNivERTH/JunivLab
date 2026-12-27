import {app,api,hero,el,tell,status,badge,link,button,input,field,select,fmtDate,getId,visitor,REACTIONS,KINDS,fields,player,metrics} from "./common.js";
const id=getId(),vid=visitor(),msg=status();
app.replaceChildren(hero("시뮬레이션 체험"),msg);tell(msg,"작품 정보를 불러오는 중…");
(async()=>{try{const p=await api("detail",{id});render(p)}catch(e){tell(msg,e.message,"error")}})();
function render(p){
 let counts=p.counts||{},selected=new Set(),page=0,loaded=[],moreAvailable=false,busy=false,feedbackOpen=p.feedback_open;
 const head=el("section",{class:"detail-top stack"},el("div",{class:"badges"},p.featured_order!=null?badge("교사 추천","featured"):null,badge(p.info.mode,"mode"),p.info.topics.map(t=>badge(t))),el("h1",{},p.info.title),el("div",{class:"row between"},el("p",{class:"muted"},"제작자: "+p.info.names.join(", ")+" · v"+p.revision),el("div",{class:"row"},button("공유 링크",async()=>{try{await navigator.clipboard.writeText(location.href);tell(msg,"공유 링크를 복사했습니다.","success")}catch{tell(msg,"주소창의 링크를 복사하세요.")}},"small"),link("작품 수정","edit.html?id="+encodeURIComponent(id),"btn small"))));
 const stat=el("div",{class:"row"}),rmsg=status(),rbox=el("div",{class:"row"}),commentBox=el("div"),cm=status(),more=button("이전 피드백 더 보기",()=>loadComments(true),"small");
 function update(){stat.replaceChildren(metrics(counts));rbox.replaceChildren(...REACTIONS.map(([k,emoji,label])=>{const b=button(emoji+" "+label+" "+(counts.reactions?.[k]||0),async()=>{b.disabled=true;try{const r=await api("react",{id,visitor:vid,kind:k});selected.add(k);counts=r.counts;update();tell(rmsg,"반응이 등록되었습니다.","success")}catch(e){tell(rmsg,e.message,"error");b.disabled=false}},"small react-btn");b.setAttribute("aria-pressed",String(selected.has(k)));b.disabled=selected.has(k)||!feedbackOpen;return b}))}
 const play=player(async()=>(await api("public_file",{id})).url,{label:p.info.title,onStart:async()=>{const r=await api("view",{id,visitor:vid});counts=r.counts;update()}});
 const descriptions=fields.filter(([k])=>p.info[k]?.trim()).map(([k,label])=>el("details",{},el("summary",{},label),el("p",{},p.info[k])));
 const name=input({maxlength:30,placeholder:"닉네임 (선택)"}),kind=select(KINDS),body=el("textarea",{maxlength:2000,required:true,rows:3,placeholder:"직접 체험한 후 느낀 점이나 물리학적 질문을 작성하세요."}),send=el("button",{type:"submit",class:"primary"},"댓글 등록");
 const form=el("form",{class:"stack"},el("div",{class:"grid2"},field("닉네임",name),field("피드백 유형",kind)),field("피드백",body),el("small",{},"개인정보 및 비방 표현을 적지 마세요. 댓글은 누적되며 관리자만 삭제할 수 있습니다."),send,cm);form.hidden=!feedbackOpen;
 form.addEventListener("submit",async e=>{e.preventDefault();send.disabled=true;try{const r=await api("comment",{id,visitor:vid,kind:kind.value,nickname:name.value,body:body.value});counts=r.counts;body.value="";tell(cm,"피드백이 등록되었습니다.","success");await loadComments(false);update()}catch(e){tell(cm,e.message,"error")}finally{send.disabled=false}});
 function comment(c){return el("article",{class:"comment"},el("div",{class:"row"},badge(c.kind),el("strong",{},c.nickname),el("span",{class:"meta"},fmtDate(c.created_at))),el("p",{},c.body))}
 function drawComments(){commentBox.replaceChildren(...loaded.map(comment));if(!loaded.length)commentBox.append(el("p",{class:"muted"},"아직 피드백이 없습니다."));more.hidden=!moreAvailable}
 async function loadComments(older=false){if(busy)return;busy=true;try{const r=await api("comments",{id,page:older?page+1:0});if(older){page++;const known=new Set(loaded.map(c=>c.id));loaded.push(...r.items.filter(c=>!known.has(c.id)))}else{page=0;loaded=r.items}moreAvailable=r.more;drawComments()}catch(e){tell(cm,e.message,"error")}finally{busy=false}}
 app.replaceChildren(head,msg,play.node,el("p",{class:"help"},"학생이 제작한 작품입니다. 외부 링크나 개인정보 입력 요청이 보이면 이용하지 말고 교사에게 알려주세요."),descriptions.length?el("section",{class:"panel",style:"margin-top:18px"},el("h2",{},"작품 설명"),descriptions):null,
  el("section",{class:"panel stack",style:"margin-top:18px"},el("div",{class:"row between"},el("h2",{},"반응"),stat),rbox,rmsg,feedbackOpen?null:el("p",{class:"muted"},"현재 새 반응과 댓글 등록이 중단되었습니다.")),
  el("section",{class:"panel stack"},el("h2",{},"피드백 댓글"),form,commentBox,more));tell(msg);update();
 api("my_reactions",{id,visitor:vid}).then(r=>{selected=new Set(r.items);update()}).catch(()=>{});
 loadComments();
 setInterval(async()=>{if(document.hidden||page>0)return;try{const d=await api("detail",{id});counts=d.counts;feedbackOpen=d.feedback_open;form.hidden=!feedbackOpen;update();await loadComments()}catch{/* leave current comments */}},20000);
}

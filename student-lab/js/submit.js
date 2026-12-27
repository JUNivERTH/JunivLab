import {app,api,hero,status,tell,el,field,input,button,link,formInfo,getId,thumbnail,directUpload,resumableUpload,formatSize,group,setRefresh,requireNumberSupport,badge} from "./common.js?v=20261227d";
const editing=document.body.dataset.page==="edit",id=getId();
const heading=hero(editing?"내 작품 수정":"시뮬레이션 업로드",editing?"게시 완료 후에도 계속 수정할 수 있습니다.":"HTML 작품을 등록하고 교사 승인을 요청하세요.");
const gate=status(),pw=input({type:"password",required:true,autocomplete:"off",placeholder:editing?"작품 수정 비밀번호":"수업용 공통 비밀번호"});
const gateForm=el("form",{class:"panel stack group required-group"},el("h2",{class:"group-title"},editing?"작품 수정 인증":"수업용 비밀번호 확인"),field("비밀번호",pw),gate,el("button",{class:"primary",type:"submit"},"확인"));
app.replaceChildren(heading,gateForm);
if(editing&&!id){
 const address=input({placeholder:"저장해 둔 수정 링크 또는 작품 ID",required:true});
 const go=el("form",{class:"panel stack"},field("작품 수정 링크",address),el("button",{type:"submit",class:"primary"},"이동"),gate);
 go.addEventListener("submit",e=>{e.preventDefault();let v=address.value.trim();try{v=new URL(v).searchParams.get("id")||v}catch{}if(!/^[0-9a-f-]{36}$/i.test(v)){tell(gate,"올바른 작품 수정 링크를 입력하세요.","error");return}location.href="edit.html?id="+encodeURIComponent(v)});
 app.replaceChildren(heading,go);
}
gateForm.addEventListener("submit",async e=>{
 e.preventDefault();const b=gateForm.querySelector("button"),password=pw.value;b.disabled=true;tell(gate,"확인 중…");
 try{await requireNumberSupport();const data=editing?await api("edit_unlock",{id,password}):await api("upload_unlock",{password});pw.value="";render(password,editing?data:null)}catch(e){tell(gate,e.message,"error")}finally{b.disabled=false}
});
function render(gatePassword,previous){
 const form=el("form",{class:"stack"}),msg=status(),f=formInfo(previous?.info);
 setRefresh(()=>{if(confirm("입력 중인 내용이 사라질 수 있습니다. 새로고침할까요?"))location.reload()});
 const file=input({type:"file",accept:".html,.htm,text/html",required:!editing});
 const image=input({type:"file",accept:"image/png,image/jpeg,image/webp"});
 const newPassword=input({type:"password",autocomplete:"new-password",minlength:6,required:true,placeholder:"6자 이상 · 다른 서비스 비밀번호 사용 금지"});
 const confirmPassword=input({type:"password",autocomplete:"new-password",minlength:6,required:true,placeholder:"비밀번호 다시 입력"});
 const progress=el("progress",{class:"progress",max:1,value:0,hidden:true});
 const submit=el("button",{class:"primary wide",type:"submit"},editing?"수정본 재승인 요청":"승인 요청하기");
 form.append(...[f.node,
  group("파일 등록","file-group",
   field(editing?"새로운 HTML 파일 (선택)":"HTML 파일 (필수)",file,editing?"선택하지 않으면 기존 HTML 파일이 유지됩니다.":"권장 용량 10MB 이하 · 단일 HTML 파일"),
   previous?el("small",{class:"file-info"},"기존 파일: "+previous.filename):null,
   field("대표 이미지 (선택)",image,"미첨부 시 교사 승인 단계에서 자동 생성"),
   el("p",{class:"help notice"},"외부 연결, 개인정보, 비밀 키는 제외하세요. 승인 후 일반 방문자에게 공개됩니다.")),
  editing?null:group("작품 수정 비밀번호","required-group",el("div",{class:"grid2"},field("비밀번호",newPassword,"6자 이상 · 팀원과 공유 가능"),field("비밀번호 확인",confirmPassword))),
  group("제출 확인","submit-group",el("label",{class:"check"},input({type:"checkbox",required:true}),"공개 배포와 교사 검토에 동의합니다. 개인정보와 무단 사용 자료가 없음을 확인했습니다."),progress,msg,submit)].filter(Boolean));
 app.replaceChildren(heading);
 if(previous){const notice=status();tell(notice,"현재 버전 v"+previous.revision+" · "+({pending:"승인 대기",approved:"게시 완료",rejected:"수정 요청",superseded:"이전 버전"}[previous.state]||previous.state)+(previous.review_note?"\n교사 피드백: "+previous.review_note:"")+(previous.published?"\n수정본 승인 전까지 기존 공개 버전은 유지됩니다.":""),previous.state==="rejected"?"error":"");app.append(notice)}
 app.append(form);
 let reserved=null,uploaded=false,thumb=null,priorFingerprint="";
 file.addEventListener("change",()=>{reserved=null;uploaded=false;priorFingerprint=""});
 form.addEventListener("submit",async e=>{
  e.preventDefault();submit.disabled=true;progress.hidden=false;
  try{
   const data=f.get(),fl=file.files[0]||null,pass=editing?gatePassword:newPassword.value;
   if(!editing&&pass!==confirmPassword.value)throw new Error("작품 수정 비밀번호가 일치하지 않습니다.");
   if(fl&&!/\.html?$/i.test(fl.name))throw new Error("HTML 파일을 선택해 주세요.");
   if(!editing&&!fl)throw new Error("HTML 파일을 선택해 주세요.");
   if(new TextEncoder().encode(pass).length>72)throw new Error("작품 수정 비밀번호가 너무 깁니다.");
   await requireNumberSupport();
   const fingerprint=JSON.stringify([data,fl?.name,fl?.size,fl?.lastModified,pass,image.files[0]?.name,image.files[0]?.lastModified]);
   if(!reserved||fingerprint!==priorFingerprint){
    thumb=await thumbnail(image.files[0]);uploaded=false;priorFingerprint=fingerprint;
    tell(msg,"파일 업로드 준비 중…");
    reserved=await api("reserve",{id:editing?id:null,password:pass,common_password:editing?undefined:gatePassword,info:data,file:fl?{name:fl.name,size:fl.size}:null});
   }
   if(!uploaded&&!reserved.copied){tell(msg,"파일 업로드 중… "+formatSize(fl.size));const onProgress=p=>{progress.value=p*.9;tell(msg,"파일 업로드 중… "+Math.round(p*100)+"%")};if(fl.size>6*1024*1024&&reserved.upload_token)await resumableUpload(reserved,fl,onProgress);else await directUpload(reserved.upload_url,fl,onProgress);uploaded=true}
   progress.value=.95;tell(msg,"제출 기록 저장 중…");
   const result=await api("finalize",{version_id:reserved.version_id,grant:reserved.grant,thumbnail:thumb});
   progress.value=1;
   const url=new URL("edit.html?id="+encodeURIComponent(result.project_id),location.href).href;
   const copy=button("수정 링크 복사",async()=>{try{await navigator.clipboard.writeText(url);copy.textContent="복사 완료"}catch{copy.textContent="주소를 직접 복사하세요"}},"primary");
   setRefresh(()=>{if(confirm("수정 링크를 저장하셨나요? 새로고침할까요?"))location.reload()});
   app.replaceChildren(hero("승인 요청 완료","교사 승인 후 새 버전이 공개됩니다."),
    el("section",{class:"panel stack success-panel"},el("div",{class:"row between"},el("h2",{},data.title),badge("승인 대기","warn")),el("p",{class:"muted"},"제출 버전 v"+result.revision),el("div",{class:"notice"},el("strong",{},"수정 링크와 작품 비밀번호를 보관하세요."),el("p",{class:"help"},"게시 완료 후에도 이 링크에서 계속 수정할 수 있습니다.")),
      field("작품 수정 링크",input({value:url,readonly:true})),el("div",{class:"action-set equal-actions"},copy,link("작품 수정",url),link("전시관으로","index.html"))));
  }catch(e){tell(msg,e.message+"\n필요하면 다시 제출을 눌러 시도하세요.","error")}finally{submit.disabled=false}
 });
}

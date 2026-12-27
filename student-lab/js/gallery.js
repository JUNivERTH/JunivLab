import {app,api,el,hero,status,tell,badge,link,button,select,field,MODES,TOPICS,metrics,setRefresh,publicCached,publicCache,fmtDate} from "./common.js?v=20261228a";
import {isRecommended,isPinned,splitPlacement} from "./placement.js?v=20261228b";
const msg=status(),search=el("input",{type:"search",placeholder:"제목, 물리학 개념, 제작자 검색"}),mode=select([["","전체 모드"],...MODES],""),topic=select([["","전체 물리학 영역"],...TOPICS],""),sort=select([["new","최신 공개순"],["views","체험순"],["comments","피드백순"],["title","제목순"]],"new"),featured=el("section",{class:"placement-sections"}),cards=el("div",{class:"grid"}),counter=el("span",{class:"count","aria-live":"polite"}),more=button("작품 더 보기",()=>{visible+=24;saveFilters();draw()}),reset=button("필터 초기화",resetFilters,"small");
const listTitle=el("h2",{class:"gallery-list-title"},"전체 작품"),bar=el("div",{class:"toolbar gallery-filters"},field("검색",search),field("시뮬레이션 유형",mode),field("물리학 영역",topic),field("다른 작품 정렬",sort));
app.replaceChildren(el("div",{class:"hero-actions"},hero("학생 제작 시뮬레이션","친구의 작품을 체험하고 피드백을 남겨보세요."),el("div",{class:"action-set equal-actions"},link("＋ 내 작품 등록","upload.html","btn primary"),link("작품 수정","edit.html","btn"))),el("section",{class:"panel filter-panel"},el("div",{class:"row between"},el("h2",{},"작품 찾기"),el("div",{class:"row"},counter,reset)),bar),msg,featured,listTitle,cards,el("div",{class:"row more-works"},more));
more.hidden=true;let works=[],visible=24,loading=false,loaded=false,lastLoaded=0;
const defaultView=()=>!search.value.trim()&&!mode.value&&!topic.value&&sort.value==="new";
function resetFilters(){search.value="";mode.value="";topic.value="";sort.value="new";visible=24;saveFilters();draw();search.focus()}
function card(p){
 const i=p.info,view="view.html?id="+encodeURIComponent(p.id);
 const placeholder=()=>el("div",{class:"thumb placeholder"},el("div",{},el("span",{},i.mode==="게임모드"?"🎮":"⚛"),el("strong",{},i.topics.slice(0,2).join(" · ")),el("small",{},"대표 표지")));
 const pic=p.thumbnail?el("img",{src:p.thumbnail,alt:i.title+"의 대표 화면",class:"thumb",loading:"lazy",decoding:"async",referrerpolicy:"no-referrer"}):placeholder();
 if(pic.tagName==="IMG")pic.addEventListener("error",()=>pic.replaceWith(placeholder()));
 return el("article",{class:"card"},el("a",{href:view,"aria-label":i.title+" 체험"},pic),el("div",{class:"body"},el("div",{class:"badges"},isPinned(p)?badge("📌 상단 고정","pinned"):null,isRecommended(p)?badge("★ 교사 추천","featured"):null,badge(i.mode,"mode")),el("h3",{},i.title),el("div",{class:"meta authors"},"제작자 · "+i.names.join(", ")),el("div",{class:"meta"},i.topics.join(" · ")),p.published_at?el("small",{class:"published-date"},"공개 "+fmtDate(p.published_at).split(". 오후")[0].split(". 오전")[0]):null,metrics(p.counts),el("div",{class:"card-actions"},link("체험하기",view,"btn primary"),link("내 작품 수정","edit.html?id="+encodeURIComponent(p.id),"btn small edit-link"))));
}
function draw(){
 const terms=search.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean),items=works.filter(p=>(!mode.value||p.info.mode===mode.value)&&(!topic.value||p.info.topics.includes(topic.value))&&terms.every(t=>[p.info.title,...p.info.topics,...p.info.names,p.info.concept,p.info.intent,p.info.description].join(" ").toLocaleLowerCase().includes(t)));
 items.sort((a,b)=>sort.value==="views"?(b.counts?.views||0)-(a.counts?.views||0):sort.value==="comments"?(b.counts?.comments||0)-(a.counts?.comments||0):sort.value==="title"?a.info.title.localeCompare(b.info.title,"ko"):new Date(b.published_at)-new Date(a.published_at));
 const {pinned,recommended,ordinary:rest}=splitPlacement(items);
 const section=(title,cls,arr,note)=>el("section",{class:"featured-panel "+cls},el("div",{class:"section-head placement-heading"},el("h2",{},title),el("small",{},arr.length+"개")),el("p",{class:"help placement-note"},note),el("div",{class:"grid"},...arr.map(card)));
 featured.replaceChildren(...(pinned.length?[section("📌 상단 고정 작품","pinned-panel",pinned,"교사가 가장 먼저 체험하도록 고정한 작품")]:[]),...(recommended.length?[section("★ 교사 추천 작품","recommend-panel",recommended,"체험·댓글·반응에 따라 자동으로 순서가 바뀝니다.")]:[]));
 const highlighted=pinned.length+recommended.length;
 listTitle.textContent=highlighted?"다른 작품":defaultView()?"전체 작품":"검색 결과";
 listTitle.hidden=!!highlighted&&!rest.length;
 cards.replaceChildren(...rest.slice(0,visible).map(card));
 counter.textContent=items.length+"개 작품"+(loading?" · 확인 중":"");more.hidden=visible>=rest.length;reset.disabled=defaultView();
 if(!items.length&&loaded)cards.append(el("div",{class:"empty gallery-empty"},el("strong",{},defaultView()?"아직 공개된 작품이 없습니다.":"검색 조건에 맞는 작품이 없습니다."),defaultView()?link("작품 등록","upload.html","btn"):button("필터 초기화",resetFilters,"small")));
}
const filters=publicCached("filters",3600000);if(filters){search.value=filters.search||"";mode.value=filters.mode||"";topic.value=filters.topic||"";sort.value=filters.sort||"new";visible=filters.visible||24}
function saveFilters(){publicCache("filters",{search:search.value,mode:mode.value,topic:topic.value,sort:sort.value,visible})}
for(const node of [search,mode,topic,sort])node.addEventListener(node===search?"input":"change",()=>{visible=24;saveFilters();draw()});
async function load(){
 if(loading)return;loading=true;tell(msg,works.length?"최신 목록 확인 중…":"작품을 불러오는 중…");
 try{const all=new Map();for(let page=0;;page++){const r=await api("list",{page});for(const p of r.items)all.set(p.id,p);works=[...all.values()];draw();if(!r.more)break}loaded=true;lastLoaded=Date.now();publicCache("gallery",works);tell(msg)}
 catch(e){tell(msg,works.length?"최신 목록을 불러오지 못했습니다. 새로고침해 주세요.":e.message,"error");if(!works.length)cards.replaceChildren(el("div",{class:"empty gallery-empty"},button("다시 불러오기",load,"primary")))}
 finally{loading=false;if(loaded||works.length)draw()}
}
const cached=publicCached("gallery");if(Array.isArray(cached)){works=cached;loaded=true;draw()}
setRefresh(load);document.addEventListener("visibilitychange",()=>{if(!document.hidden&&Date.now()-lastLoaded>60000)load()});window.addEventListener("pageshow",e=>{if(e.persisted)load()});load();

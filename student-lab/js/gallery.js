import {app,api,el,hero,status,tell,badge,link,button,select,field,MODES,TOPICS,metrics,setRefresh,publicCached,publicCache} from "./common.js?v=20261227d";
const msg=status(),search=el("input",{type:"search",placeholder:"작품 제목 또는 물리학 개념 검색"}),mode=select([["","전체 모드"],...MODES],""),topic=select([["","전체 물리학 영역"],...TOPICS],""),sort=select([["new","최신 공개순"],["views","체험순"],["comments","피드백순"],["title","제목순"]],"new"),featured=el("section"),cards=el("div",{class:"grid"}),counter=el("span",{class:"count"}),more=button("작품 더 보기",()=>{visible+=24;draw()});
const bar=el("div",{class:"toolbar gallery-filters"},field("검색",search),field("시뮬레이션 유형",mode),field("물리학 영역",topic),field("정렬",sort));
app.replaceChildren(el("div",{class:"hero-actions"},hero("학생 제작 시뮬레이션","친구의 작품을 체험하고 피드백을 남겨보세요."),el("div",{class:"action-set equal-actions"},link("＋ 내 작품 등록","upload.html","btn primary"),link("작품 수정","edit.html","btn"))),featured,el("section",{class:"panel filter-panel"},el("div",{class:"row between"},el("h2",{},"전체 작품"),counter),bar),msg,cards,el("div",{class:"row",style:"justify-content:center;margin-top:20px"},more));
more.hidden=true;let works=[],visible=24;
function card(p,featured=false){
 const i=p.info,view="view.html?id="+encodeURIComponent(p.id);
 const placeholder=()=>el("div",{class:"thumb placeholder"},el("div",{},el("span",{},i.mode==="게임모드"?"🎮":"⚛"),el("strong",{},i.topics.slice(0,2).join(" · ")),el("small",{},"대표 표지")));
 const pic=p.thumbnail?el("img",{src:p.thumbnail,alt:i.title+"의 대표 화면",class:"thumb",loading:"lazy",referrerpolicy:"no-referrer"}):placeholder();
 if(pic.tagName==="IMG")pic.addEventListener("error",()=>pic.replaceWith(placeholder()));
 return el("article",{class:"card"},el("a",{href:view,"aria-label":i.title+" 체험"},pic),el("div",{class:"body"},el("div",{class:"badges"},featured?badge("교사 추천","featured"):null,badge(i.mode,"mode")),el("h3",{},i.title),el("div",{class:"meta"},i.names.join(", ")),el("div",{class:"meta"},i.topics.join(" · ")),metrics(p.counts),el("div",{class:"card-actions"},link("체험하기",view,"btn primary"),link("내 작품 수정","edit.html?id="+encodeURIComponent(p.id),"btn small edit-link"))));
}
function draw(){
 const term=search.value.trim().toLocaleLowerCase(),items=works.filter(p=>(!mode.value||p.info.mode===mode.value)&&(!topic.value||p.info.topics.includes(topic.value))&&(!term||[p.info.title,...p.info.topics,p.info.concept,p.info.intent,p.info.description].join(" ").toLocaleLowerCase().includes(term)));
 items.sort((a,b)=>sort.value==="views"?(b.counts.views||0)-(a.counts.views||0):sort.value==="comments"?(b.counts.comments||0)-(a.counts.comments||0):sort.value==="title"?a.info.title.localeCompare(b.info.title,"ko"):new Date(b.published_at)-new Date(a.published_at));
 cards.replaceChildren(...items.slice(0,visible).map(p=>card(p)));counter.textContent=items.length+"개 작품";more.hidden=visible>=items.length;
 if(!items.length)cards.append(el("div",{class:"empty",style:"grid-column:1/-1"},"조건에 맞는 공개 작품이 없습니다."));
 const rec=works.filter(p=>p.featured_order!==null).sort((a,b)=>a.featured_order-b.featured_order);
 featured.replaceChildren(...(rec.length?[el("section",{class:"featured-panel"},el("div",{class:"section-head"},el("h2",{},"교사 추천 작품")),el("div",{class:"grid"},...rec.map(p=>card(p,true))))]:[]))
}
const filters=publicCached("filters",3600000);if(filters){search.value=filters.search||"";mode.value=filters.mode||"";topic.value=filters.topic||"";sort.value=filters.sort||"new";visible=filters.visible||24;}
function saveFilters(){publicCache("filters",{search:search.value,mode:mode.value,topic:topic.value,sort:sort.value,visible})}
for(const node of [search,mode,topic,sort])node.addEventListener(node===search?"input":"change",()=>{visible=24;saveFilters();draw()});
more.addEventListener("click",saveFilters);
let loading=false;
async function load(){if(loading)return;loading=true;tell(msg,works.length?"최신 목록 확인 중…":"작품을 불러오는 중…");try{let all=[];for(let page=0;;page++){const r=await api("list",{page});all.push(...r.items);works=all.slice();draw();if(!r.more)break}publicCache("gallery",works);tell(msg)}catch(e){tell(msg,works.length?"최신 목록을 불러오지 못했습니다. 새로고침해 주세요.":e.message,"error")}finally{loading=false}}
const cached=publicCached("gallery");if(Array.isArray(cached)){works=cached;draw()}
setRefresh(load);window.addEventListener("pageshow",e=>{if(e.persisted)load()});load();

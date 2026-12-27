// Shared display policy: recommendation is independent of top pinning.
export const isRecommended=p=>p.featured_order!=null;
export const isPinned=p=>!!p.pinned_at;
const n=x=>Math.max(0,Number(x)||0);
export const reactionCount=p=>Object.values(p.counts?.reactions||{}).reduce((sum,x)=>sum+n(x),0);
// Learning-oriented engagement weighting: comments count more than reactions or views.
export const engagement=p=>n(p.counts?.views)+3*n(p.counts?.comments)+2*reactionCount(p);
const time=x=>Date.parse(x)||0;
const date=p=>time(p.published_at||p.published?.approved_at||p.latest?.approved_at||p.created_at);
const stable=(a,b)=>String(a.id).localeCompare(String(b.id));
export const recommendSort=(a,b)=>engagement(b)-engagement(a)||n(b.counts?.comments)-n(a.counts?.comments)||reactionCount(b)-reactionCount(a)||n(b.counts?.views)-n(a.counts?.views)||date(b)-date(a)||stable(a,b);
export const pinSort=(a,b)=>time(b.pinned_at)-time(a.pinned_at)||stable(a,b);
export function splitPlacement(items){
 const pinned=items.filter(isPinned).sort(pinSort);
 const recommended=items.filter(p=>!isPinned(p)&&isRecommended(p)).sort(recommendSort);
 const ordinary=items.filter(p=>!isPinned(p)&&!isRecommended(p));
 return {pinned,recommended,ordinary};
}

// Minimal ZIP (STORE, UTF-8 filenames) writer. No external library or executable attachment.
const enc=new TextEncoder();
const table=Uint32Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++)c=(c&1)?0xedb88320^(c>>>1):c>>>1;return c>>>0});
function crc32(a){let c=0xffffffff;for(const v of a)c=table[(c^v)&255]^(c>>>8);return (c^0xffffffff)>>>0}
function header(n){const a=new Uint8Array(n),d=new DataView(a.buffer);return{a,u16:(p,v)=>d.setUint16(p,v,true),u32:(p,v)=>d.setUint32(p,v,true)}}
export class ZipArchive{
 constructor(){this.parts=[];this.central=[];this.offset=0;this.entries=0}
 async add(name,data){
  const blob=data instanceof Blob?data:new Blob([data]);const bytes=new Uint8Array(await blob.arrayBuffer()),filename=enc.encode(name.replace(/^\/+|\.\.\//g,"_"));if(blob.size>0xffffffff||this.offset+blob.size>0xffffffff-1048576||this.entries>=65534)throw new Error("ZIP 용량이 너무 큽니다. 반별 또는 작품별로 나누어 다운로드하세요.");
  const crc=crc32(bytes),dt=new Date(),date=(Math.max(1980,dt.getFullYear())-1980)<<9|(dt.getMonth()+1)<<5|dt.getDate(),time=dt.getHours()<<11|dt.getMinutes()<<5|(dt.getSeconds()>>1);
  const l=header(30);l.u32(0,0x04034b50);l.u16(4,20);l.u16(6,0x800);l.u16(10,time);l.u16(12,date);l.u32(14,crc);l.u32(18,blob.size);l.u32(22,blob.size);l.u16(26,filename.length);
  const c=header(46);c.u32(0,0x02014b50);c.u16(4,20);c.u16(6,20);c.u16(8,0x800);c.u16(12,time);c.u16(14,date);c.u32(16,crc);c.u32(20,blob.size);c.u32(24,blob.size);c.u16(28,filename.length);c.u32(42,this.offset);
  this.parts.push(l.a,filename,blob);this.central.push(c.a,filename);this.offset+=l.a.length+filename.length+blob.size;this.entries++;
 }
 finish(){let n=this.central.reduce((s,a)=>s+a.length,0),e=header(22);e.u32(0,0x06054b50);e.u16(8,this.entries);e.u16(10,this.entries);e.u32(12,n);e.u32(16,this.offset);return new Blob([...this.parts,...this.central,e.a],{type:"application/zip"})}
}
export function saveBlob(blob,name){const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
export function csv(rows){return "\ufeff"+rows.map(row=>row.map(v=>{let s=String(v??"");if(/^\s*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'}).join(",")).join("\r\n")}
export function safeName(v){return String(v).replace(/[\\/:*?"<>|\u0000-\u001f]/g,"_").trim().slice(0,80)||"작품"}

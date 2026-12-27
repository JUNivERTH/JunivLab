const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),{stripTypeScriptTypes}=require("node:module");
(async()=>{
 const root=path.resolve(__dirname,"..");
 const {ZipArchive,csv}=await import("../student-lab/js/zip.js");
 const archive=new ZipArchive();await archive.add("작품/시뮬레이션.html","<!doctype html>테스트");await archive.add("작품/댓글.csv",csv([["이름","피드백"],["김0수","=1+1"]]));
 const out=Buffer.from(await archive.finish().arrayBuffer());fs.writeFileSync(path.join(__dirname,"unit_export.zip"),out);
 assert(out.readUInt32LE(0)===0x04034b50);assert(out.readUInt32LE(out.length-22)===0x06054b50);assert(csv([["=1+1"]]).includes("'=1+1"));
 console.log("PASS ZIP writer, UTF-8 filenames, formula-safe CSV");
 const code=fs.readFileSync(path.join(root,"supabase/functions/junivlab-api/index.ts"),"utf8");
 const transformed=stripTypeScriptTypes(code,{mode:"transform"}).replace('import { createClient } from "npm:@supabase/supabase-js@2.49.4";','const createClient=globalThis.__mockClient;');
 const project="11111111-1111-4111-8111-111111111111",version="22222222-2222-4222-8222-222222222222";
 const v={id:version,project_id:project,revision:1,info:{title:"fixture",mode:"통합모드",topics:["에너지"],school_year:2026,members:[{grade:2,room:5,name:"김테수"},{grade:2,room:8,name:"박테현"}],concept:"김테수 제작",intent:"",description:"",instructions:""},approved_at:"2026-12-27T00:00:00Z",file_path:"private/path.bin",original_filename:"김테수.html",thumbnail_path:null};
 const p={id:project,published_version:version,hidden:false,deleted:false,featured_order:null};
 let fn,hidden=false,engage=null;
 function query(table){const filters={};let single=false;const q={select(){return q},eq(k,x){filters[k]=x;return q},not(){return q},order(){return q},range(){return q},in(){return q},maybeSingle(){single=true;return q},single(){single=true;return q},then(resolve){let data;if(table==="jl_settings")data={upload_enabled:true,comments_enabled:true,upload_hash:"privateHash"};else if(table==="jl_projects")data=hidden&&(filters.hidden===false)?null:p;else if(table==="jl_versions")data=v;else data=[];if(!single&&data!==null&&!Array.isArray(data))data=[data];resolve({data,error:null})}};return q}
 global.__mockClient=()=>({from:query,storage:{from:()=>({createSignedUrl:async()=>({data:{signedUrl:"https://example.invalid/private"} }),createSignedUrls:async()=>({data:[]})})},auth:{getUser:async t=>t==="owner"?{data:{user:{identities:[{provider:"github",provider_id:"222746730"}]}}}:t==="legacy-owner"?{data:{user:{identities:[{provider:"github",id:"222746730",identity_id:"33333333-3333-4333-8333-333333333333"}]}}}:t==="other"?{data:{user:{identities:[{provider:"github",provider_id:"999"}]}}}:t==="legacy-other"?{data:{user:{identities:[{provider:"github",id:"999"}],user_metadata:{provider_id:"222746730"}}}}:t==="wrong-provider"?{data:{user:{identities:[{provider:"email",id:"222746730"}]}}}:t==="conflict"?{data:{user:{identities:[{provider:"github",provider_id:"999",id:"222746730"}]}}}:{data:{user:null},error:{}}},rpc:async(name,args)=>{if(name==="jl_counts")return{data:[{project_id:project,views:1,comments:2,reactions:{fun:1}}]};if(name==="jl_rate_check")return{data:true};if(name==="jl_engage"){engage=args;return{data:null}};return{data:false}}});
 global.Deno={env:{get:k=>({SUPABASE_URL:"https://test.supabase.co",SUPABASE_SERVICE_ROLE_KEY:"synthetic",JL_SITE_ORIGIN:"https://juniverth.github.io"}[k])},serve:f=>{fn=f}};
 await import("data:text/javascript;base64,"+Buffer.from(transformed).toString("base64"));
 async function req(action,data={},token,origin="https://juniverth.github.io"){const r=await fn(new Request("http://local",{method:"POST",headers:{"Content-Type":"application/json",origin,...(token?{authorization:"Bearer "+token}:{})},body:JSON.stringify({action,...data})}));return{status:r.status,body:await r.json()}}
 assert.equal((await req("admin_me")).status,401);
 assert.equal((await req("admin_me",{},"other")).status,403);
 assert.equal((await req("admin_me",{},"legacy-owner")).status,200);
 for(const token of ["legacy-other","wrong-provider","conflict","invalid"])assert.equal((await req("admin_me",{},token)).status,403);
 let r=await req("admin_me",{},"owner");assert.equal(r.status,200);assert(!JSON.stringify(r.body).includes("privateHash"));
 r=await req("list");assert.equal(r.status,200);assert.deepEqual(r.body.items[0].info.names,["김0수","박0현"]);assert(!JSON.stringify(r.body).includes("김테수"));assert.equal(r.body.items[0].info.concept,"김0수 제작");assert(!JSON.stringify(r.body).includes("school_year"));assert(!JSON.stringify(r.body).includes("file_path"));
 r=await req("detail",{id:project});assert.equal(r.status,200);assert(!JSON.stringify(r.body).includes("original_filename"));
 hidden=true;r=await req("public_file",{id:project});assert.equal(r.status,404);hidden=false;
 r=await req("comment",{id:project,visitor:version,kind:"잘못된 유형",body:"bad"});assert.equal(r.status,400);
 r=await req("comment",{id:project,visitor:version,kind:"좋았던 점",body:"test"});assert.equal(r.status,200);assert.equal(engage.p_nickname,"방문자");assert(engage.p_visitor!==version);
 r=await req("detail",{id:project},undefined,"https://evil.invalid");assert.equal(r.status,403);
 console.log("PASS Edge mock: missing/wrong/owner authorization, masked data, hidden file, comment, origin");
 delete global.Deno;delete global.__mockClient;
})().catch(e=>{console.error(e);process.exit(1)});

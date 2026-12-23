(function(){ // 가짜 supabase. window.__W = {db, me, chat, opt}
const W=window.__W, clone=o=>JSON.parse(JSON.stringify(o));
const docs=[]; for(const c in W.db) for(const id in W.db[c]) docs.push({col:c,id,data:W.db[c][id],updated_at:new Date(Date.now()-3e5).toISOString()});
const T={ops_docs:docs,profiles:W.profiles,chat_msgs:W.chat,chat_reads:[{uid:W.me.user_id,last_id:W.opt.read||0}],sync_state:[{source:'clean',last_ok_at:new Date(Date.now()-11*6e4).toISOString(),last_try_at:new Date(Date.now()-6e4).toISOString(),last_code:'ok',fail_streak:0,rooms_changed:3,sheet_date:'2026-12-02'},{source:'resv',last_ok_at:new Date(Date.now()-6*6e4).toISOString(),last_code:'ok',fail_streak:0,rooms_changed:2}],
 departments:[{id:1,code:'FO',name:'프론트'},{id:2,code:'HK',name:'키핑'},{id:3,code:'FM',name:'시설'},{id:4,code:'MG',name:'관리'}],app_settings:[{idle_logout_min:600}],settle_config:[]};
const gv=(r,c)=>{ if(c.includes('->>')){const[a,b]=c.split('->>');return (r[a]||{})[b];} return r[c]; };
function q(t){ const f=[]; let ord=null,lim=null,rg=null,one=false,ins=null; const a={};
 const run=async()=>{ if(ins){ (T[t]=T[t]||[]); const L=[].concat(ins).map(x=>Object.assign({id:'n'+Math.random()},x,{updated_at:new Date().toISOString()})); L.forEach(x=>{const i=T[t].findIndex(y=>y.col===x.col&&y.id===x.id); if(i>=0)T[t][i]=x; else T[t].push(x);}); return {data:one?L[0]:L,error:null}; }
  let L=(T[t]||[]).filter(r=>f.every(g=>g(r))); if(ord)L=L.slice().sort((x,y)=>(gv(x,ord[0])>gv(y,ord[0])?1:-1)*(ord[1]?1:-1)); if(rg)L=L.slice(rg[0],rg[1]+1); if(lim)L=L.slice(0,lim); return {data:one?(L[0]?clone(L[0]):null):clone(L),error:null,count:L.length}; };
 const add=(n,g)=>{a[n]=(c,v)=>{f.push(r=>g(gv(r,c),v));return a;}};
 add('eq',(x,v)=>String(x)===String(v));add('neq',(x,v)=>x!==v);add('gt',(x,v)=>x>v);add('gte',(x,v)=>x>=v);add('lt',(x,v)=>x<v);add('lte',(x,v)=>x<=v);add('in',(x,v)=>v.includes(x));add('is',(x,v)=>(x==null?null:x)===v);add('contains',(x,v)=>v.every(z=>(x||[]).includes(z)));
 ['select','not','or','filter','ilike','like','match'].forEach(n=>a[n]=()=>a); a.order=(c,o)=>{ord=[c,!(o&&o.ascending===false)];return a;}; a.limit=n=>{lim=n;return a;}; a.range=(x,y)=>{rg=[x,y];return a;}; a.single=a.maybeSingle=()=>{one=true;return a;};
 a.insert=a.upsert=x=>{ins=x;return a;}; a.update=a.delete=()=>a; a.then=(x,y)=>run().then(x,y); a.catch=y=>run().catch(y); return a; }
const nope=fn=>({data:null,error:{code:'PGRST202',message:'Could not find the function public.'+fn}});
const doc=(c,id)=>docs.find(d=>d.col===c&&d.id===id);
const merge=a=>{let d=doc(a.p_col,a.p_id); if(!d){d={col:a.p_col,id:a.p_id,data:{}};docs.push(d);} const lg=(a.p_patch.log||[]).concat(d.data.log||[]).slice(0,20); d.data=Object.assign({},d.data,a.p_patch); if(lg.length)d.data.log=lg; d.updated_at=new Date().toISOString();};
const NAME=W.names; const canG=()=>W.me.role==='super_admin'||W.me.departments.code==='FO';
const R={ops_login_cfg:()=>({legacy:false,signup:true}),ops_patch:merge,ops_merge:merge,ops_merge_if:a=>{merge(a);return true;},
 guest_board:a=>canG()?{rows:Object.entries(NAME).map(([room,v])=>({room,name:v.name,k:v.k}))}:{rows:[]},
 guest_note_board:()=>({rows:W.opt.empty?[]:[{room:W.noteRoom,k:'in',note:'늦은 체크아웃 문의 — 14시까지 안내함'}]}),
 guest_get:a=>({row:NAME[a.p_room]?{room:a.p_room,ci:'2026-11-30',out:'2026-12-05',name:NAME[a.p_room].name,resNo:'ZZ90001234',phone1:'01000001111',phone1Src:'예약표',checkedOut:false,version:1}:null,stale:false,coFail:0}),
 guest_list:()=>({rows:[],stale:false}),
 guest_search:()=>({rows:Object.entries(NAME).slice(0,40).map(([room,v],i)=>({room,ci:'2026-11-'+(10+i%20),out:'2026-12-0'+(1+i%8),nights:3,name:v.name,resLast4:String(1000+i*37),hasPhone:true,platform:['플랫폼1','플랫폼2','플랫폼3','플랫폼4'][i%4],state:'in'})),total:40,more:false,offset:0,stale:false}),
 notice_list:()=>({me:{code:W.me.departments.code,personal:true,lead:false,owner:W.me.role==='super_admin',head:W.me.role==='dept_admin'},items:W.opt.empty?[]:[{id:1,scope:'ALL',title:'12/3(목) 10~12시 본관 단수',body:'본관 전 층 온수 공급이 멈춥니다. 손님 문의 시 템플릿 「단수 안내」를 보내 주십시오.',from:'2026-12-02',to:'2026-12-03',by:'총괄',by_uid:'x',by_dept:'MG',lead:true,at:new Date(Date.now()-2e7).toISOString(),off:null,live:true,mine:false,can_edit:W.me.role!=='staff',reads:9,total:21}]}),
 chat_read:a=>a.p_last,chat_need:()=>W.opt.empty?[]:W.need,chat_ref_status:a=>W.refs.filter(r=>a.p_ids.includes(r.id)),
 stock_moves_list:()=>({items:W.items,moves:W.opt.empty?[]:W.moves,base:W.opt.empty?[]:W.base}),stock_chat_status:()=>[],linen_loss_list:()=>[],
 audit_mine:()=>({rows:[]}),audit_note:()=>null,audit_logout:()=>null,door_pw_can:()=>({view:false}),push_my_subs:()=>[],
 audit_list:()=>({rows:W.opt.empty?[]:W.audit,more:false}),audit_logins:()=>({rows:[]}),guest_contacts:()=>({rows:[]}),guest_recon:()=>({rows:canG()?W.arr:[],full:canG(),lastSync:new Date(Date.now()-36e4).toISOString()})};
const chan=()=>{const c={topic:'t',h:[],on(ev,f,cb){c.h.push([ev,cb]);return c;},subscribe(cb){setTimeout(()=>{cb&&cb('SUBSCRIBED');c.h.forEach(([e,g])=>e==='system'&&g({status:'ok',extension:'postgres_changes'}));},10);return c;},unsubscribe(){},track:async()=>{},untrack(){},presenceState:()=>({}),send(){}};return c;};
const user={id:W.me.user_id,app_metadata:{kind:'staff'},email:'x@x'};
window.__rpc=[]; window.supabase={createClient:()=>({from:q,rpc:(fn,a)=>{window.__rpc.push(fn);const p=(async()=>R[fn]?{data:clone(R[fn](a||{})??null),error:null}:nope(fn))();return p;},channel:chan,removeChannel(){},getChannels:()=>[],realtime:{setAuth(){}},storage:{from:()=>({createSignedUrl:async()=>({data:null,error:{}}),createSignedUrls:async()=>({data:[],error:null})})},functions:{invoke:async()=>({data:null,error:{message:'x'}})},
 auth:{getSession:async()=>({data:{session:W.opt.gate?null:{access_token:'x',user}}}),getUser:async()=>({data:{user:W.opt.gate?null:user}}),onAuthStateChange(){return{data:{subscription:{unsubscribe(){}}}}},signOut:async()=>({}),setSession:async()=>({data:{user}})}})};
})();

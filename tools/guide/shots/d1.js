const G=require('./gseed.js');const {open,chromium}=require('./gcommon.js');const CAP=process.env.CAP,D=G.D;
const SHOTS={'g-maid-list':1,'g-maid-work':1,'g-maid-insp':1,'g-maid-list-en':1,'g-maid-work-en':1,'g-maid-insp-en':1,'g-hm-wait':1,'g-hm-fin':1,'g-hh-asg':1,'g-fm':1,'g-hh':1};
const LANG=process.env.L2;
// 린넨 기준표 · 인스펙 항목(지어낸 값)
const R=G.seed.property.main.rooms;Object.keys(R).forEach((k,i)=>{R[k]=Object.assign({},R[k],{type:'A',sheetType:'A'})});
G.seed.linenCfg={main:{id:'main',sets:{2:{large:2,small:2}},types:{A:2},short:{},tsets:{A:{large:2,small:2,mq:1,tq:1,ms:0,ts:0,pc:4,dc:1}}},
 insp:{id:'insp',on:true,since:D,days:7,v:1,zones:[{id:'za',name:'현관'},{id:'zb',name:'욕실'}],items:[{id:'ia',z:'za',t:'도어락 작동',en:'Door lock works',to:'fm',when:'all'},{id:'ib',z:'za',t:'바닥 청결',en:'Clean floor',to:'hk',when:'all'},{id:'ic',z:'zb',t:'배수 확인',en:'Drain works',to:'fm',when:'all'},{id:'id',z:'zb',t:'거울 물기',en:'Mirror dry',to:'hk',when:'all'}]}};
const MO=G.out.filter(k=>k.startsWith('main-')),MS=G.stay.filter(k=>k.startsWith('main-'));
const who=(uid,name)=>({uid,name});
const S=G.seed.roomSvc,key=id=>D+'__'+id;
// 메이드 담당: 퇴실 완료 2 + 청소 중 1 + 재실 2, 인스펙 대기 2(부서장·하우스맨)
const A=MO.filter(k=>S[key(k)]&&!S[key(k)].start),B=MO.filter(k=>S[key(k)]&&S[key(k)].start&&!S[key(k)].cleaned),C=MO.filter(k=>S[key(k)]&&S[key(k)].done);
const mine=[A[0],A[1],B[0],MS[5],MS[6]];
for(const k of [MS[5],MS[6]]){G.seed.roomDays[D].rooms[k]=Object.assign({},G.seed.roomDays[D].rooms[k],{clean:'재실청소'});}
G.seed.roomDays[D].cleanSheet=Object.assign({},G.seed.roomDays[D].cleanSheet,{[MS[5]]:'재실청소',[MS[6]]:'재실청소'});G.seed.roomDays[D].requests=Object.assign({},G.seed.roomDays[D].requests,{[MS[5]]:{from:'11:00',to:'13:00'},[MS[6]]:{from:'13:00',to:'15:00'}});
const asg={asg:{to:'이메이드',toUid:'u-m',at:Date.parse(D+'T09:00:00+09:00'),by:'한팀장',uid:'u-h',role:'HK'}};
const ROSTER=[['u-m','이메이드','HK'],['u-h','한팀장','HK'],['u-hm','박하우스','HK'],['u-f','김프론','FO'],['u-fm','최시설','FM']];
const shut=p=>p.evaluate(()=>{const d=document.getElementById('dlg');if(d&&d.open)d.close()});
const txt=(p,s)=>p.evaluate(s=>{const e=document.querySelector(s||'body');return e?e.innerText.replace(/\n+/g,' / ').slice(0,1400):'(없음)'},s);
const cl=(p,re,s)=>p.evaluate(([r,s])=>{const R=new RegExp(r);const e=[...(document.querySelector(s||'body')||document).querySelectorAll('button,summary,label')].find(x=>x.getClientRects().length&&R.test(x.textContent.replace(/\s+/g,' ').trim()));if(e)e.click();return !!e},[re,s]);
const {clean,mark}=require('./gmark.js');const O=process.env.S+'/../g/';
const shot=async(p,n)=>{await clean(p);if(!SHOTS[n])return;await p.screenshot({path:O+n+'.png'});return;await p.evaluate(()=>{const t=document.getElementById('opsToast');if(t)t.style.display='none'});await p.screenshot({path:`${CAP}/${n}.png`})};
async function start(b,role,o,mobile,extra){const {page,ctx}=await open(b,{role,mobile,time:D+'T10:30:00+09:00',bmode:'plan'});
 await page.addStyleTag({content:'#conn,.ver,#verBtn{display:none!important}'});
 
 await page.evaluate(async([o,ROSTER,D,mine,C])=>{
  window.__roster=ROSTER.map(([user_id,name,code])=>({user_id,name,active:true,departments:{code}}));
  const q={select(){return q},eq(){return Promise.resolve({data:window.__roster})},order(){return Promise.resolve({data:[]})},in(){return Promise.resolve({data:[]})}};window.OPS.SB={from:()=>q,rpc:async()=>({data:null,error:{message:'x'}})};
  window.OPS.Auth=Object.assign({kind:'personal',role:'staff',owner:false,head:false,lead:false,admin:false,hbKnown:true,homeB:'main',deptName:{HK:'키핑',FM:'시설',FO:'프론트',MG:'관리'}[o.dept],lock(){}},o,{allowed:o.allowed||[o.dept]});
  const n=document.getElementById('myName');if(n)n.value=o.name;
  const Sv=OPS.Svc,St=OPS.Store,HK={role:'HK',name:'한팀장',uid:'u-h'},M={role:'HK',name:'이메이드',uid:'u-m'};
  const g=window.__guardRole;window.__guardRole='HK';
  for(const id of mine){const c=await St.get('roomSvc',D+'__'+id)||null;await Sv.setAsg(D,id,c,HK,'이메이드','u-m').catch(e=>console.log(e.message))}
  window.__guardRole='FO';const F={role:'FO',name:'김프론',uid:'u-f'};
  await OPS.Core.createTask({kind:'repair',toDept:'FM',title:'세면대 물이 안 내려감',room:'1005',building:'main',roomId:'main-1005',priority:'긴급'},F).catch(()=>{});
  await OPS.Core.createTask({kind:'repair',toDept:'FM',title:'거실 전등 깜빡임',room:'907',building:'main',roomId:'main-907',priority:'일반'},F).catch(()=>{});
  await OPS.Core.createTask({kind:'repair',toDept:'FM',title:'에어컨 소음',room:'803',building:'annex',roomId:'annex-803',priority:'일반'},F).catch(()=>{});
  window.__guardRole=g||'';
 },[o,ROSTER,D,mine,C]);
 if(extra)await page.evaluate(extra,[D,C]);
 if(mobile)await require('./greal.js')(page);
 await page.evaluate(async()=>{const g=window.__guardRole;window.__guardRole='MG';await OPS.Store.set('ooo','zz-0',{on:false,roomId:'zz-0',at:Date.now()});window.__guardRole=g});await page.waitForTimeout(500);await shut(page);if(LANG==='en'){await page.evaluate(()=>{const e=[...document.querySelectorAll('#fsView button')].find(x=>x.textContent.trim()==='EN');e?e.click():OPS.I18n.set('en')});await page.waitForTimeout(500)}return {page,ctx};}
const waitInsp=async([D,C])=>{const Sv=OPS.Svc,St=OPS.Store,M={role:'HK',name:'이메이드',uid:'u-m'},F={role:'FO',name:'김프론',uid:'u-f'};const r=(JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[D]).rooms;const ids=Object.keys(r).filter(k=>/퇴실/.test(r[k].stay)&&k.startsWith('main-'));const L=[];for(const id of ids){const c=await St.get('roomSvc',D+'__'+id);if(c&&c.start&&!c.cleaned)L.push(id)}
 const g=window.__guardRole;window.__guardRole='HK';for(const id of L.slice(1,4)){let c=await St.get('roomSvc',D+'__'+id);await Sv.cleaned(D,id,c,M,null);c=await St.get('roomSvc',D+'__'+id);await Sv.inspM(D,id,c,M,{kind:'out',v:1,t0:Date.now()-9e5,ok:['ia','ib','ic','id'],bad:[]});}
 window.__guardRole='FO';if(OPS.Desk&&OPS.Desk.create){}window.__guardRole=g||''};
const num=(p,L,z)=>p.evaluate(([L,z])=>{const miss=[];for(const [s,n,ax,ay] of L){let e;if(s.startsWith('t=')){const R=new RegExp(s.slice(2));e=[...document.querySelectorAll('button,.chip,span,b')].filter(x=>x.getClientRects().length&&R.test(x.textContent.replace(/\s+/g,' ').trim())).sort((a,b)=>a.textContent.length-b.textContent.length)[0]}else e=[...document.querySelectorAll(s)].find(x=>x.getClientRects().length);if(!e){miss.push(s);continue}const r=e.getBoundingClientRect(),d=document.createElement('div');d.textContent=n;d.style.cssText=`position:fixed;z-index:2147483647;left:${r.left+r.width*ax-z/2}px;top:${r.top+r.height*ay-z/2}px;width:${z}px;height:${z}px;border-radius:50%;background:#D7263D;color:#fff;font:800 ${z*.6}px/${z}px sans-serif;text-align:center;box-shadow:0 0 0 3px #fff`;document.body.appendChild(d)}return miss},[L,z]);
const day=p=>p.evaluate(()=>{localStorage.setItem('opsFrameUi:theme','day');document.documentElement.dataset.theme='light'});
const BK=process.env.S+'/../bk/';const EN=LANG==='en',sx=EN?'-en':'';const T=(p,s,n)=>p.evaluate(([s,n])=>{const e=s?document.querySelector(s):document.body;return e?e.innerText.replace(/\n+/g,' / ').slice(0,n||1500):'(없음)'},[s,n]);
// 잘라 찍기: els = 잘라 낼 자리(여럿이면 합친 네모), hit = 누를 곳(가는 테두리)
const hitCss=(p,sel)=>p.evaluate(L=>L.map(s=>{let e;if(s.startsWith('t=')){const[re,root]=s.slice(2).split('@@');const R=new RegExp(re);e=[...document.querySelectorAll((root||'body')+' button,'+(root||'body')+' summary,'+(root||'body')+' label,'+(root||'body')+' a')].filter(x=>x.getClientRects().length&&R.test(x.textContent.replace(/\s+/g,' ').trim()))[0]}else e=[...document.querySelectorAll(s)].find(x=>x.getClientRects().length);if(!e)return s;e.style.setProperty('outline','2.5px solid #111','important');e.style.setProperty('outline-offset','1px','important');return ''}).filter(Boolean),sel);
const snap=async(p,name,els,o)=>{o=o||{};if(o.hit){const m=await hitCss(p,o.hit);if(m.length)console.log('NOHIT',name,m)}
 await p.evaluate(()=>document.activeElement&&document.activeElement.blur());if(!o.raw)await clean(p);
 const r=await p.evaluate(([els,o])=>{const f=s=>{if(s.startsWith('t=')){const[re,root,up]=s.slice(2).split('@@');const R=new RegExp(re);let e=[...document.querySelectorAll((root||'body')+' *')].filter(x=>x.getClientRects().length&&R.test(x.textContent.replace(/\s+/g,' ').trim())).sort((a,b)=>a.textContent.length-b.textContent.length)[0];for(let i=0;i<+(up||0);i++)e=e&&e.parentElement;return e}return [...document.querySelectorAll(s)].find(x=>x.getClientRects().length)};
  const E=els.map(f);if(E.some(x=>!x))return{miss:els.filter((_,i)=>!E[i])};if(!o.noscroll)E[0].scrollIntoView({block:o.block||'center'});const b=E.map(x=>x.getBoundingClientRect());return{x:Math.min(...b.map(x=>x.left)),y:Math.min(...b.map(x=>x.top)),r:Math.max(...b.map(x=>x.right)),b:Math.max(...b.map(x=>x.bottom))}},[els,o]);
 if(r.miss){console.log('MISS',name,r.miss);return}const pad=o.pad==null?10:o.pad;let x=Math.max(0,r.x-pad),y=Math.max(0,r.y-pad),w=r.r-r.x+2*pad,h=r.b-r.y+2*pad;if(o.dx)x+=o.dx;if(o.dy)y+=o.dy;if(o.w)w=Math.min(w,o.w);if(o.h)h=Math.min(h,o.h);
 await p.waitForTimeout(200);await p.screenshot({path:BK+name+'.png',clip:{x,y,width:w,height:h}});console.log('SHOT',name,Math.round(w),Math.round(h))};


const toastOff=p=>p.evaluate(()=>{for(const i of ['opsToast','undoBar']){const t=document.getElementById(i);if(t)t.style.visibility='hidden'}});
const navT=async(p,t)=>{await p.evaluate(t=>{const e=[...document.querySelectorAll('button')].find(x=>x.textContent.trim().startsWith(t)&&!x.closest('#view')&&x.dataset.tab);if(e)e.click()},t);await p.waitForTimeout(800);await toastOff(p)};
let b;const maid=async()=>{const {page:p}=await start(b,'hk',{dept:'HK',uid:'u-m',name:EN?'Maid Lee':'이메이드',title:'룸메이드'},true);await day(p);return p};
const paint=async p=>{await p.evaluate(async()=>{const g=window.__guardRole;window.__guardRole='MG';await OPS.Store.set('ooo','zz-3',{on:false,roomId:'zz-3',at:Date.now()});window.__guardRole=g});await p.waitForTimeout(500)};
const duty=async p=>{await p.evaluate(()=>{const s=document.querySelector('[data-duty="start"]');if(s)s.click()});await p.waitForTimeout(600);await shut(p);await p.evaluate(()=>{const x=[...document.querySelectorAll('#fsView button')].find(b=>b.textContent.trim()==='OK');if(x)x.click()});await p.waitForTimeout(400);await paint(p)};
const btns=p=>p.evaluate(()=>[...document.querySelectorAll('button,a,label,summary')].filter(x=>x.getClientRects().length&&!x.closest('[hidden]')).map(x=>x.textContent.replace(/\s+/g,' ').trim()+'{'+(x.id||Object.keys(x.dataset).map(k=>k+'='+x.dataset[k]).join(','))+'}').join(' | '));
const full=(p,n)=>p.screenshot({path:BK+'_'+n+sx+'.png'});
(async()=>{b=await chromium.launch();const J=[];const O=(process.env.ONLY||'').split(' ').filter(Boolean);const job=(n,f)=>(!O.length||O.includes(n))&&J.push(f().catch(e=>console.log('ERR',n,e.message.slice(0,300))));
const hman=async(m=true)=>{const {page:p}=await start(b,'hk',{dept:'HK',uid:'u-hm',name:'박하우스',title:'하우스맨'},m,waitInsp);await day(p);return p};
const as=(p,r,f,a)=>p.evaluate(async({r,f,a})=>{const g=window.__guardRole;window.__guardRole=r;try{return await (new Function('a','return ('+f+')(a)'))(a)}catch(e){return 'E '+e.message}finally{window.__guardRole=g}},{r,f:f.toString(),a});
const dv=(p,no,items,extra)=>as(p,'FO',a=>OPS.Desk.request(Object.assign({roomId:'main-'+a.no,b:'main',no:a.no,building:'본관',items:a.items,method:'door',to:'HK'},a.extra||{}),{role:'FO',name:'김프론',uid:'u-f'}).then(x=>x.id||JSON.stringify(x).slice(0,200)),{no,items,extra});

const W='http://127.0.0.1:8772/';
const withNotices=async function(page, opt) {
  opt = opt || {};
  await page.evaluate(([opt]) => {
    window.__ntc = (opt.seed || []).map(x => Object.assign({ off: null, edited: null, msg: null, reads: [] }, x)); window.__ncalls = [];
    const me = () => { const a = OPS.Auth || {}; return { code: a.dept, personal: a.kind === 'personal', lead: !!(a.owner || a.head), owner: !!a.owner, head: !!a.head }; };
    const r0 = OPS.SB.rpc.bind(OPS.SB);
    OPS.SB.rpc = async (fn, args) => {
      if (!/^notice_/.test(fn)) return r0(fn, args);
      window.__ncalls.push([fn, args]);
      if (opt.missing) return { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.notice_list' } };
      const m = me(), uid = OPS.Auth.uid, canEdit = n => m.personal && (m.owner || n.by_uid === uid || (m.head && (n.scope === 'ALL' || n.scope === m.code)));
      if (fn === 'notice_list') return { data: { me: m, items: window.__ntc.filter(n => args.p_all || !n.off).map(n => Object.assign({}, n, { live: !n.off, mine: n.reads.some(r => r.uid === uid), can_edit: !n.off && canEdit(n), reads: canEdit(n) ? n.reads.filter(r => r.personal).length : null, total: canEdit(n) ? 7 : null, reads_list: undefined })) }, error: null };
      if (fn === 'notice_put') { if (args.p_id == null) { const id = 100 + window.__ntc.length; window.__ntc.unshift({ id, msg: args.p_msg == null ? null : args.p_msg, scope: args.p_scope, title: args.p_title, body: args.p_body, from: args.p_from, to: args.p_to, by: OPS.Auth.name, by_uid: uid, lead: m.lead, at: new Date().toISOString(), off: null, reads: [] }); return { data: { id }, error: null }; }
        const n = window.__ntc.find(x => x.id === args.p_id); if (args.p_ver && (n.edited || n.at) !== args.p_ver) return { data: null, error: { code: '40001', message: '그 사이 ' + (n.editor || '다른 분') + '님이 고쳤습니다 — 새 내용을 보고 다시 고쳐 주세요' } };   // 0089 판 확인
        Object.assign(n, { title: args.p_title, body: args.p_body, edited: new Date().toISOString() }); return { data: { id: n.id }, error: null }; }
      if (fn === 'notice_ack') { const n = window.__ntc.find(x => x.id === args.p_id); if (!n.reads.some(r => r.uid === uid)) n.reads.push({ uid, name: OPS.Auth.name || '공용', personal: m.personal, at: new Date().toISOString() }); return { data: { ack: true }, error: null }; }
      if (fn === 'notice_off') { const n = window.__ntc.find(x => x.id === args.p_id); n.off = new Date().toISOString(); return { data: { off: true }, error: null }; }
      if (fn === 'notice_reads_of') { const n = window.__ntc.find(x => x.id === args.p_id); return { data: n.reads.map(r => ({ name: r.name, personal: r.personal, at: r.at })), error: null }; }
      return { data: null, error: { code: 'x', message: 'no' } };
    };
  }, [opt]);
  if (!(await page.evaluate(() => !!window.OPS_NOTICE))) await page.addScriptTag({ url: 'http://127.0.0.1:8772/web/notice.js' });
  await page.evaluate(() => window.OPS_NOTICE.mount()); await page.waitForTimeout(400);
};

const nar=async(p,w=600,hh=900)=>{await p.setViewportSize({width:w,height:hh});await p.waitForTimeout(500)};
const FOH={dept:'FO',uid:'u-fh',name:'윤부장',title:'총괄 팀장',head:true,admin:true,role:'dept_admin'};
const js=(p,f)=>p.addScriptTag({url:W+f});const css=(p,f)=>p.addStyleTag({url:W+f});
const boss=async()=>{const {page:p}=await start(b,'fo',FOH,false,waitInsp);await p.setViewportSize({width:1440,height:860});await day(p);
 await p.evaluate(()=>{const iso=new Date().toISOString(),depts=[{id:'d-fo',code:'FO',name:'프론트'},{id:'d-hk',code:'HK',name:'키핑'}];const P=(user_id,name,title,o)=>Object.assign({user_id,login_id:name,name,title,dept_id:'d-fo',role:'staff',lead:false,active:true,pending:false,created_at:iso,home_b:null,clean_name:null,last_login_at:null},o||{});const staff=[P('u-fh','윤부장','총괄 팀장',{role:'dept_admin'}),P('u-f','김프론','매니저'),P('u-n','최신입','',{active:false,pending:true}),P('u-l','정프론','매니저',{guard:{admin_lock:false,fails:6,locked_until:new Date(Date.now()+15e5).toISOString()}}),P('u-n2','오야간','야간 매니저')];
 OPS.callFn=async(fn,b)=>b.action==='list'?{status:200,data:{me:staff[0],staff:staff.map(x=>({...x})),settings:{}}}:b.action==='reset_pin'?{status:200,data:{ok:true,temp_pin:'000000'}}:{status:200,data:{ok:true}};
 const T={departments:depts};const mk=t=>{const q={};['select','eq','order','in','gte','lte','lt','gt','limit','is','neq'].forEach(k=>q[k]=()=>q);q.maybeSingle=()=>Promise.resolve({data:null,error:null});q.then=(f,g)=>Promise.resolve({data:T[t]||(t==='profiles'?staff:[]),error:null}).then(f,g);return q};
 const B=(id,m,who,uid,o)=>Object.assign({id,at:new Date(Date.now()-m*6e4).toISOString(),actor_uid:uid,actor_name:who,actor_kind:'personal',actor_dept:'FO',op:'update',room:null,before:{},after:{},depts:['FO'],paths:[]},o);const st=(n,u)=>({at:Date.now(),by:n,uid:u,role:'FO'});
 const R=[B(9,4,'김프론','u-f',{col:'roomSvc',label:'퇴실 완료',room:'main-1203',paths:['co','log'],after:{co:st('김프론','u-f')}}),B(8,12,'김프론','u-f',{col:'lostFound',label:'분실물 고침',room:'main-518',paths:['log','status'],before:{status:'보관'},after:{status:'고객 전달'}}),B(7,25,'오야간','u-n2',{col:'roomSvc',label:'담당 → 이메이드',room:'main-1105',paths:['asg','log'],before:{asg:{name:'박메이드'}},after:{asg:{name:'이메이드'}}})];
 OPS.SB={from:mk,channel(){const c={on(){return c},subscribe(){return c}};return c},removeChannel(){},rpc:async(fn,a)=>fn==='push_coverage'?{data:{scope:'dept',dept:'FO',on:3,total:5,people:[{name:'오야간',on:false},{name:'정프론',on:false},{name:'김프론',on:true}]},error:null}:fn==='audit_list'?{data:{rows:R.filter(r=>!a.p.before_id||r.id<a.p.before_id),all:true},error:null}:fn==='audit_logins'?{data:{rows:[],all:false},error:null}:fn==='audit_undo'?{data:a.p_confirm?{ok:true,method:'R'}:{ok:false,preview:true,method:'R',siblings:1,note:'OPS 안의 기록만 되돌립니다.'},error:null}:{data:null,error:{code:'PGRST202',message:'Could not find the function'}}}});
 await require('./gtop.js')(p,'FO');await js(p,'web/staff.js');if(!(await p.evaluate(()=>!!window.OPS_AUDITLOG)))await js(p,'web/auditlog.js');await p.addStyleTag({content:'#myName{display:none!important}'});await p.evaluate(()=>{try{const l=document.getElementById('lockBtn'),w=document.querySelector('#acctDD .wpop');if(l&&w&&!w.contains(l))w.appendChild(l);OPS_STAFF.mount()}catch(e){console.log('ST',e.message)}try{OPS_AUDITLOG.mount()}catch(e){console.log('AL',e.message)}});await duty(p);await toastOff(p);await p.waitForTimeout(600);return p};
job('acct',async()=>{const p=await boss();await p.evaluate(()=>{const w=document.querySelector('#acctDD .wpop');document.querySelector('#acctDD .wddb').click()});await p.waitForTimeout(500);await p.evaluate(()=>document.querySelectorAll('.rail *').forEach(e=>{if(e.textContent.trim()==='연결 중'&&!e.children.length)e.textContent='연결됨'}));await full(p,'dacct');console.log('APOS',await p.evaluate(()=>[...document.querySelectorAll('#acctDD button,.rail button')].map(x=>{const r=x.getBoundingClientRect();return x.textContent.trim().slice(0,10)+' '+[r.x,r.y,r.width,r.height].map(Math.round)}).join(' | ')));console.log('ACCT',await T(p,'#acctDD .wpop',600));});
job('staff',async()=>{const p=await boss();await p.evaluate(()=>{const x=document.createElement('button');x.dataset.staffopen='staff';document.body.appendChild(x);x.click()});await p.waitForTimeout(1300);await toastOff(p);await nar(p,1240,1300);await full(p,'dstaff');console.log('SPOS',await p.evaluate(()=>[...document.querySelectorAll('#staffPanel [data-sp],#staffPanel .sp-card,#staffPanel .sp-pin')].filter(x=>x.getClientRects().length).map(x=>{const r=x.getBoundingClientRect();return (x.dataset.sp||x.id||'card')+(x.dataset.u||'')+' '+[r.x,r.y,r.width,r.height].map(Math.round)}).join(' | ')));console.log('SP',await T(p,'#staffPanel',2200));await p.evaluate(()=>document.querySelector('#staffPanel [data-sp="reset_pin"][data-u="u-f"]').click());await p.waitForTimeout(900);await full(p,'dpin');await p.locator('.sp-pin').screenshot({path:BK+'_dpin2.png'})});
job('audit',async()=>{const p=await boss();await p.evaluate(()=>document.getElementById('auditBtn').click());await p.waitForTimeout(900);await nar(p,640,1100);await toastOff(p);await full(p,'daudit');console.log('AU',await T(p,'#auditPanel',1500));await p.evaluate(()=>document.querySelector('[data-alundo]').click());await p.waitForTimeout(800);await full(p,'dundo');console.log('DLG',await p.evaluate(()=>[...document.querySelectorAll('dialog[open],[role=alertdialog]')].map(x=>x.innerText).join('||').slice(0,500)))});

job('ntc',async()=>{const p=await boss();await withNotices(p,{seed:[{id:1,scope:'ALL',title:'본관 1층 로비 공사',body:'12월 5일까지 엘리베이터 한 대만 움직입니다',from:'2026-12-01',to:'2026-12-05',by:'윤부장',by_uid:'u-fh',lead:true,at:'2026-12-01T23:00:00Z',reads:[{uid:'a',name:'김프론',personal:true,at:'2026-12-02T00:10:00Z'},{uid:'b',name:'오야간',personal:true,at:'2026-12-02T00:20:00Z'}]}]});await p.evaluate(()=>OPS.Notices.load());await p.waitForTimeout(300);await p.evaluate(()=>{const x=document.createElement('button');x.dataset.ntcopen='1';document.body.appendChild(x);x.click()});await p.waitForTimeout(700);await nar(p,600);await toastOff(p);await full(p,'dntc');console.log('NTC',await T(p,'dialog[open]',900));await p.evaluate(()=>document.querySelector('dialog[open] [data-ntcnew]').click());await p.waitForTimeout(500);await full(p,'dntc2');console.log('NEW',await T(p,'dialog[open]',900),await p.evaluate(()=>[...document.querySelectorAll('dialog[open] input,dialog[open] textarea,dialog[open] select')].map(x=>x.id+'/'+x.name+'/'+x.placeholder).join('|')));});
job('excl',async()=>{const p=await boss();await navT(p,'설정');await p.waitForTimeout(500);console.log('EXCL',await T(p,'#exclCard',700));await nar(p,600);await p.fill('#exNo','1205').catch(e=>console.log(e.message.slice(0,80)));await p.fill('#exWhy','위탁 종료').catch(()=>{});await p.locator('#exclCard').screenshot({path:BK+'_dexcl.png'})});
job('kpi',async()=>{const p=await boss();await navT(p,'커맨드 센터');await p.waitForTimeout(900);await toastOff(p);await nar(p,620);await p.evaluate(()=>{const f=[...document.querySelectorAll('#view section,#view .card')].filter(x=>/부서별 업무 현황/.test(x.textContent)).pop();f.classList.add('zzd')});await p.locator('.zzd').screenshot({path:BK+'_ddept.png'});console.log('CC',await p.evaluate(()=>[...document.querySelectorAll('.chst')].map(x=>x.textContent).join('|')))});
job('hv',async()=>{const p=await boss();await p.evaluate(async()=>{const g=window.__guardRole;window.__guardRole='FO';const at=Date.now()-6*3600e3;await OPS.Store.set('handovers','hz1',{dept:'FO',at,b:'',by:'오야간',uid:'u-n2',rule:3,toAt:at+2*3600e3,memo:'1203호 23시 도착 예정',why:'다음 근무로 인계',items:[]});window.__guardRole=g});await paint(p);console.log('OB',await T(p,'#openbar',400));await navT(p,'인수인계 기록');await p.waitForTimeout(500);await nar(p,640);await full(p,'dhv');console.log('HV',await T(p,'#view',900))});
job('sos',async()=>{const p=await boss();await css(p,'web/sos.css');await p.evaluate(()=>{const o=OPS.SB.rpc,now=Date.now(),iso=t=>new Date(t).toISOString();const L=[{id:7,msg_id:301,kind:'person',rid:'main-1713',by_name:'이메이드',at:iso(now-12e4),armed_at:iso(now-12e4),acks:[],msgs:[302],reopened:[]}];OPS.SB.rpc=async(n,a)=>/^chat_sos/.test(n)?{data:n==='chat_sos_list'?JSON.parse(JSON.stringify(L)):{}}:o(n,a);OPS.Chat=OPS.Chat||{open(){}}});if(!(await p.evaluate(()=>!!window.OPS_SOS)))await js(p,'web/sos.js');await p.evaluate(()=>OPS_SOS.mount());await p.waitForTimeout(500);await nar(p,560);await p.waitForTimeout(400);await p.locator('#sosbar').screenshot({path:BK+'_dsos.png'});console.log('SOS',await T(p,'#sosbar',300))});
job('tpl',async()=>{const p=await boss();await navT(p,'보관함');await p.waitForTimeout(400);console.log('AR',await p.evaluate(()=>[...document.querySelectorAll('#view [data-ak]')].map(x=>x.dataset.ak+x.textContent.trim()).join('|')));await navT(p,'템플릿');await p.waitForTimeout(600);console.log('TPL',await T(p,'#view',900));await full(p,'dtpl')});

await Promise.all(J);await b.close()})();

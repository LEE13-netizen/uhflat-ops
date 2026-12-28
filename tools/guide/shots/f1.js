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

const fmp=async()=>{const {page:p}=await start(b,'fm',{dept:'FM',uid:'u-fm',name:'최시설',title:''},true);await day(p);return p};
const mk=(p,o)=>as(p,o.from||'FO',a=>OPS.Core.createTask(Object.assign({building:'main',priority:'일반',kind:'repair',toDept:'FM'},a),{role:a.from||'FO',name:a.from==='HK'?'이메이드':'김프론',uid:a.from==='HK'?'u-m':'u-f'}).then(x=>x.id),o);
const row=(p,re)=>p.evaluate(re=>{document.querySelectorAll('.zz1').forEach(e=>e.classList.remove('zz1'));const r=[...document.querySelectorAll('#fsView [data-fsrow]')].find(x=>new RegExp(re).test(x.textContent));r.classList.add('zz1');return r.dataset.fsrow},re);
job('w1',async()=>{const p=await fmp();await clean(p);await full(p,'f0');await snap(p,'fstart',['.fsduty'],{pad:6,noscroll:1,hit:['[data-duty="start"]']});console.log(await T(p,'#fsView',1500));await duty(p);await toastOff(p);
 console.log(await mk(p,{room:'1108',roomId:'main-1108',title:'에어컨 찬바람 안 나옴',category:'냉방/난방',priority:'긴급'}),await mk(p,{room:'1106',roomId:'main-1106',title:'비번 변경 필요',kind:'pwchange'}));await p.waitForTimeout(700);await full(p,'f1');console.log(await T(p,'#fsView',2500));
 await snap(p,'fnew',['.fsnews[role=alert]'],{pad:4,noscroll:1,hit:['.fsnews[role=alert] .fsok']});await p.evaluate(()=>document.querySelector('.fsnews[role=alert] .fsok')?.click());await p.waitForTimeout(500);await toastOff(p);await p.evaluate(()=>{const e=document.querySelector('[data-fspush]');if(e)e.parentElement.style.display='none'});await full(p,'f2');
 const id=await p.evaluate(()=>[...document.querySelectorAll('#fsView [data-fsrow]')].find(x=>/1108/.test(x.textContent)).dataset.fsrow),R=`[data-fsrow="${id}"]`;const ck=async(sel,w)=>{await p.evaluate(s=>document.querySelector(s).click(),sel);await p.waitForTimeout(w||700);await toastOff(p)};const sn=async(n,els,o)=>{await p.evaluate(s=>{const e=document.querySelector(s);if(e&&!document.querySelector('dialog[open]')){window.scrollTo(0,0);window.scrollTo(0,Math.max(0,e.getBoundingClientRect().top-200))}},els[0]);await p.waitForTimeout(500);await snap(p,n,els,Object.assign({pad:4,noscroll:1},o||{}))};
 const plain=()=>p.evaluate(()=>document.querySelectorAll('[data-fmact="plan"]').forEach(e=>e.classList.add('plain')));
 await plain();await full(p,'f2');console.log('POS',await p.evaluate(()=>['.fsh .snd','[data-fslang]','[data-duty="end"]','.fssum','[data-fsrow] .fsbd','[data-fsrow] .fsn','[data-fsrow] .fspr','[data-fsrow] [data-fmact="start"]','[data-fsrow] [data-fmact="plan"]','[data-fsrow] [data-fmopen="hold"]','[data-fsrow] [data-fmopen="ooo"]','[data-fsopen="rep"]','[data-fsopen="help"]','.fsbar .fscc'].map(s=>{const e=[...document.querySelectorAll(s)].find(x=>x.getClientRects().length);if(!e)return s+' x';const r=e.getBoundingClientRect();return s+' '+[r.x,r.y,r.width,r.height].map(Math.round)}).join('\n')));
 await sn('frow',[R],{hit:[R+' [data-fmact="start"]']});await ck(R+' [data-fmact="plan"]');await sn('fplan',[R]);
 await ck(R+' [data-fmopen="hold"]');await sn('fhold',['dialog[open] .fsgrid'],{pad:8});await ck('[data-fmpick="hold"][data-code="part"]');await sn('feta',['dialog[open] .fseta'],{pad:8});await ck('[data-fmpick="eta"]');await sn('fheld',[R],{hit:[R+' [data-fmact="start"]']});
 await ck(R+' [data-fmact="start"]');await sn('fing',[R],{hit:[R+' [data-fmopen="done"]']});await ck(R+' [data-fmopen="ooo"]');await sn('fooo',['dialog[open] .fsgrid'],{pad:8});await p.evaluate(()=>document.querySelector('#dlgX').click());
 await ck(R+' [data-fmopen="done"]');await sn('fdone',['dialog[open] .fsgrid'],{pad:8});await ck('[data-fmpick="done"]',1000);await p.evaluate(()=>{const d=document.querySelector('[data-fold="fmsent"]');if(d)d.open=true});await sn('fsent',['[data-fold="fmsent"]'],{pad:6});});
job('w3',async()=>{const p=await fmp();await p.evaluate(()=>{const m=new Proxy({},{get:(t,k)=>typeof k==='string'&&/^main-/.test(k)?{pw:'0000*',at:new Date(Date.now()-864e5).toISOString(),by:'한팀장'}:undefined});OPS.DoorPw=Object.assign({},OPS.DoorPw||{},{can:()=>({edit:true,b:''}),map:()=>m,err:()=>''})});await duty(p);await toastOff(p);await p.evaluate(()=>document.querySelector('#fsView .fsn').closest('button').click());await p.waitForTimeout(700);console.log('PW',await T(p,'dialog[open]',400));await snap(p,'fpw',['dialog[open]'],{pad:0,noscroll:1});await p.evaluate(()=>document.querySelector('#dlgX').click());await p.click('.fsbar .fscc');await p.waitForTimeout(700);await toastOff(p);await full(p,'fchat');});
job('w2',async()=>{const p=await fmp();await duty(p);await toastOff(p);await p.evaluate(()=>document.querySelector('#fsView .fsn').closest('button').click());await p.waitForTimeout(700);await full(p,'f7');console.log('HIST',await T(p,'dialog[open]',900));await snap(p,'fhist',['dialog[open]'],{pad:0,noscroll:1});await p.evaluate(()=>document.querySelector('#dlgX').click());
 await p.evaluate(()=>document.querySelector('[data-fsopen="rep"]').click());await p.waitForTimeout(500);await toastOff(p);await full(p,'f8');await snap(p,'fprob',['dialog[open] h3','dialog[open] .fsroom','dialog[open] .fsgrid'],{pad:8,noscroll:1});await p.evaluate(()=>document.querySelector('#dlgX').click());await p.evaluate(()=>document.querySelector('[data-fsopen="help"]').click());await p.waitForTimeout(500);await full(p,'f9');await snap(p,'fhelp',['dialog[open] .fsgrid'],{pad:8,noscroll:1});await p.evaluate(()=>document.querySelector('#dlgX').click());await snap(p,'fend',['.fsh'],{pad:10,noscroll:1,hit:['[data-duty="end"]']});await p.evaluate(()=>document.querySelector('[data-duty="end"]').click());await p.waitForTimeout(600);await full(p,'f10');});

await Promise.all(J);await b.close()})();

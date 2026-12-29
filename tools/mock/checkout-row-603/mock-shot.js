process.env.S=__dirname; const {open,chromium}=require('./ui-common.js'); const fs=require('fs');
const D='2026-12-02',T=s=>new Date(D+'T'+s+':00+09:00').getTime(),css=fs.readFileSync(__dirname+'/v603.css','utf8');
const f=(t,role='FO',o={})=>Object.assign({at:T(t),by:'가짜직원',role},o);
const I=['1001','1006','1007','1101','1104','1105','1106','1108','1201','1202','202','204'].map(n=>'main-'+n);
const SV={ [I[0]]:{}, [I[1]]:{co:f('11:20')}, [I[2]]:{co:f('11:05','HK')}, [I[3]]:{co:f('10:40'),start:f('10:55','HK'),cleaned:f('11:40','HK'),done:f('11:50','HK')},
 [I[4]]:{late:f('09:30','FO',{time:'13:00'})}, [I[5]]:{prio:f('09:10','FO',{time:'15:00'}),co:f('10:30'),vip:f('09:00','FO',{note:'가짜'})}, [I[6]]:{stillIn:f('11:45','HK')},
 [I[7]]:{late:f('09:30','FO',{time:'14:00'}),pwGiven:f('09:40')}, [I[8]]:{co:f('10:10'),start:f('10:30','HK')}, [I[9]]:{co:f('10:15'),memo:f('09:00','FO',{text:'가짜 메모: 유아 침대 회수'})}, [I[10]]:{pwGiven:f('09:40'),co:f('11:10'),start:f('11:20','HK'),cleaned:f('11:58','HK')}, [I[11]]:{} };
const MEMO={[I[1]]:'13시 체크아웃 가짜 지시',[I[4]]:'가짜 지시: 짐 보관 요청, 침구 교체는 나중에\n소음 주의, 오후에 방문'};
async function shot(b,{v,name,role='fo',w=1440,h=900,theme='day',en,edit,clip,phone}){
 const ctx=await b.newContext({viewport:{width:w,height:h},locale:'ko-KR',timezoneId:'Asia/Seoul',deviceScaleFactor:2,isMobile:!!phone,hasTouch:!!phone});
 const seed=JSON.parse(fs.readFileSync(__dirname+'/data/seed.json','utf8')); seed.roomSvc={}; for(const id in SV) seed.roomSvc[D+'__'+id]=Object.assign({date:D,roomId:id,propertyId:'p1',updatedAt:T('11:58')},SV[id]);
 const rd=seed.roomDays[D]; rd.cleanSheet=Object.fromEntries(Object.entries(rd.rooms).map(([k,x])=>[k,x.clean]).filter(x=>x[1])); rd.cleanType=Object.fromEntries(Object.keys(rd.rooms).map((k,i)=>[k,['1A','2B','1C'][i%3]])); rd.assign=Object.fromEntries(Object.keys(rd.rooms).map((k,i)=>[k,['가짜하나','가짜두리','가짜세나'][i%3]])); rd.src={clean:{file:'구글 연동',at:T('11:30')}};
 seed.tasks={t1:{id:'t1',title:'가짜: 샤워기 물샘',room:'1201',roomId:I[8],building:'본관',fromDept:'FO',toDept:'FM',status:'접수',priority:'보통',createdAt:T('09:00'),updatedAt:T('09:00'),date:D}};
 seed.property.cleanRules={id:'cleanRules',[I[8]]:{mode:'req',from:'2026-11-01'}};
 await ctx.addInitScript(([s,v,th,en,memo])=>{window.__v603=v;try{['FO','HK','FM','MG'].forEach(r=>localStorage.setItem('opsFrameUi:guided:'+r,'1'));localStorage.setItem('opsFrameUi:theme',th);if(en)localStorage.setItem('opsFrameUi:lang','en');for(const c in s)localStorage.setItem('opsFrame:v1:'+c,JSON.stringify(s[c]))}catch(e){}
  let m;Object.defineProperty(window.OPS=window.OPS||{},'SheetMemo',{configurable:true,enumerable:true,get:()=>m,set:x=>{m=x;x.read=async()=>Object.entries(memo).map(([room_id,txt])=>({room_id,txt}))}})},[seed,v,theme,en,MEMO]);
 const p=await ctx.newPage(); const er=[];p.on('pageerror',e=>er.push(e.message)); await p.clock.install({time:new Date(T('12:05'))}); await p.goto('http://127.0.0.1:8765/local.html#'+role); await p.waitForTimeout(700);
 const k=p.locator('#lock button:visible',{hasText:{fo:/프론트|Front/,mg:/관리자|Management/}[role]}).first(); if(await k.count())await k.click().catch(()=>0); await p.waitForTimeout(600);
 await p.addStyleTag({content:css+'.opstoast,#opsToast,.undobar{display:none!important}'});
 await p.evaluate(()=>{const d=document.getElementById('dlg');if(d&&d.open)d.close();document.querySelector('[data-tab="svc"]').click()}); await p.waitForTimeout(900);
 await p.evaluate(v=>v&&document.body.classList.add('v6on'),v);await p.evaluate(()=>{const c=document.querySelector('[data-svcb="main"]');if(c)c.click()}); await p.waitForTimeout(500);
 if(edit){await p.evaluate(id=>{const e=document.querySelector(`#ctCard [data-ctroom="${id}"] [data-svc="edit"]`);if(e)e.click()},edit);await p.waitForTimeout(500);}
 const m=await p.evaluate(ids=>{const vis=e=>e.getClientRects().length;const o=ids.map(id=>{const g=document.querySelector(`[data-ctroom="${id}"]`);if(!g)return id+' 없음';const r=g.getBoundingClientRect();return [id.slice(5),Math.round(r.height),[...g.querySelectorAll('button,input,select')].filter(vis).length]});const t=document.querySelector('table.ct');return{rows:o,over:document.documentElement.scrollWidth-innerWidth,tw:t.offsetWidth,ww:t.parentElement.clientWidth,cls:t.parentElement.className,small:[...t.querySelectorAll('button')].filter(vis).filter(e=>e.getBoundingClientRect().height<43.5).length}},I);
 console.log(name,JSON.stringify(m),er.join('|'));
 await p.evaluate(()=>{const t=document.querySelector('[data-ctrow="main-1001"]');scrollTo(0,t.getBoundingClientRect().top+scrollY-(document.querySelector('header').offsetHeight||0)-96)}); await p.waitForTimeout(300);
 await p.screenshot({path:__dirname+'/out/'+name+'.png'}); await ctx.close();
}
module.exports={shot,I}; if(require.main===module)(async()=>{fs.mkdirSync(__dirname+'/out',{recursive:true});const b=await chromium.launch();const L=eval(process.argv[2]);await Promise.all(L.map(o=>shot(b,o).catch(e=>console.log(o.name,'ERR',e.message.slice(0,300)))));await b.close()})();

// qa:skip 시안 그림 · 흐름 확인 스크립트(run-all 대상 아님). 사용: 저장소 맨 위에서 python3 -m http.server 8799 를 켜고 node tools/mock/work-chat-v4/shoot.js (그림 없이: noshot)
const {chromium}=require('playwright');
const OUT=__dirname+'/',URL='http://localhost:8799/tools/mock/work-chat-v4/mock.html',SHOT=process.argv[2]!=='noshot';
(async()=>{
 const b=await chromium.launch();const errs=[];
 const ctx=await b.newContext({viewport:{width:1480,height:1000},deviceScaleFactor:2,acceptDownloads:true});
 const p=await ctx.newPage();p.setDefaultTimeout(5000);p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 await p.goto(URL);
 const S=()=>p.evaluate(()=>window.MOCK.state());
 const ok=(c,m)=>{console.log((c?'OK  ':'FAIL')+' '+m);if(!c)process.exitCode=1;};
 const clr=()=>p.evaluate(()=>{const s=window.MOCK.state();s.toast=null;window.MOCK.render();});
 const shot=async(name,sel,wait)=>{if(!SHOT)return;await p.waitForTimeout(wait||500);await p.locator(sel).first().screenshot({path:OUT+name+'.png'});};
 const mb=async(a,v)=>p.click(`#mockbar [data-a=${a}][data-v="${v}"]`);
 const send=async t=>{await p.fill('#ti',t);await p.click('[data-a=send]');};
 const close=async()=>{if(await p.locator('.scrim,.drawer').count())await p.evaluate(()=>{const x=document.querySelector('[data-a=close]');x&&x.click();});};
 const selRow=async re=>{const id=(await S()).msgs.find(m=>m.text&&re.test(m.text)).id;await p.click(`#${id} .c`);return id;};
 const overflow=async tag=>{const r=await p.evaluate(()=>{const fr=document.querySelector('.ph,.pc');const fb=fr.getBoundingClientRect(),bad=[];
   fr.querySelectorAll('button,.row,.tag,.code,.kpi,.al,.gg').forEach(e=>{if(e.closest('.chips,.ex,.flrs,.pbody'))return;const q=e.getBoundingClientRect();if(q.width&&(q.right>fb.right+1||q.left<fb.left-1))bad.push(e.className);
     const pr=e.closest('.row');if(pr&&e!==pr){const w=pr.getBoundingClientRect();if(q.width&&q.right>w.right+1)bad.push('row:'+e.className);}});return bad;});ok(r.length===0,'넘침 0 '+tag+(r.length?' '+JSON.stringify(r.slice(0,4)):''));};
 // PC 같이 · 다크
 ok((await S()).tab.fo==='center'&&(await S()).mode.pc==='both','295 첫 화면 = 커맨드 센터(같이)');
 await p.fill('#ti','1713호 생수 3병');ok(/DLV[\s\S]*1713[\s\S]*생수 3/.test(await p.locator('#pvw').innerText()),'보내기 전 인식 미리보기');
 await p.click('[data-a=send]');
 ok(await p.locator('#link path').count()===1,'연결선(기록 → 배치도 칸)');
 ok(await p.locator('#rc1713 .bg').count()===1&&await p.locator('#rc1713.hasjob').count()===1,'배치도 1713 배지(열린 일 1)');
 await shot('pc-together-dark','.pc',700);await overflow('PC 같이');
 await clr();await mb('theme','day');await shot('pc-together-day','.pc');await mb('theme','dark');
  // 배치도 방 → 기록 거름 + 객실 상세 / 기록 호수 → 배치도 깜빡임
 await p.click('[data-a=floor][data-f="14"]');await p.click('#rc1405');let s=await S();ok(s.roomF==='1405'&&s.drawer&&s.drawer.room==='1405','배치도 1405 → 기록 1405만 + 객실 상세');
 await close();await p.click('[data-a=roomf]');
 await p.click('[data-a=mode][data-v=plan]');ok(await p.locator('.rp .rf').count()>=30&&await p.locator('.rf .cc.hasjob').count()>=3,'현황판 크게 = 운영판과 같은 실제 배치도 · 할 일 있는 방만 살아 있음');
 {const fl=await p.$$eval('.rp .rr:not(.hd)',rs=>rs.map(r=>r.querySelectorAll('.cc.hasjob').length>0));const k=fl.indexOf(false);ok(k>0&&!fl.slice(k).includes(true),'324 할 일 있는 층 '+k+'개가 맨 위');}await shot('pc-plan-dark','.pc');await overflow('PC 현황판 크게');
 await p.click('[data-a=mode][data-v=both]');
 await p.click('[data-a=floor][data-f="17"]');await p.click('.row .rmc[data-room="1409"] >> nth=0');s=await S();ok(s.mode.pc==='both'&&s.floor['본관']===14,'기록 호수 → 배치도 그 층 · 깜빡임');
 // 하우스맨 완료 → 프론트 ✓
 await mb('view','hk');await selRow(/^1713호 생수/);await p.click('.drawer [data-a=done]');
 s=await S();ok(s.tasks.find(t=>t.room==='1713').status==='done','하우스맨 [전달 완료]');
 await mb('view','fo');const st=await p.locator('#'+s.tasks.find(t=>t.room==='1713').msgId+' .s').innerText();ok(/전달 완료 · 박하우스맨/.test(st),'센터 상태 ✓ '+st.replace(/\n/g,' '));
 // 시설: 답장 완료 · 1405 완료 → 어느 일?
 await mb('view','fm');await selRow(/세면대/);await p.click('.drawer [data-a=reply]');await send('완료');
 s=await S();ok(s.tasks.find(t=>t.label==='세면대 막힘').status==='done','296 답장 "완료"');
 await send('1405 완료');ok(await p.locator('.drawer [data-a=pick]').count()===2,'296 "1405 완료" → 어느 일? 2건');
 await p.click('.drawer [data-a=pick] >> nth=0');await p.click('.toast [data-a=undo]');s=await S();ok(s.tasks.filter(t=>t.room==='1405'&&t.status!=='done').length===2,'[되돌리기]');
 // 같은 호수 두 동(근무 동 없는 시설) → [본관 | 신관] 1번
 await send('1606 에어컨 고장');s=await S();let am=s.msgs[s.msgs.length-1];ok(am.p.needBld==='1606','두 동 같은 호수 → 동 고르기');
 await p.click(`#${am.id} .c`);await clr();await shot('pc-bld-ask-dark','.pc');await p.click('.drawer [data-a=bldpick][data-b="신관"]');s=await S();ok(s.tasks.some(t=>t.room==='N1606'&&t.type==='fix'),'[신관] 1번 → 신관 1606 시설 업무');await close();
 // 확인 필요 → 불출로 → 품목 · 수 고치기 → 사전 후보
 await mb('view','fo');await p.click('.chips [data-c="확인 필요"]');await selRow(/물 좀 더/);await p.click('.drawer [data-k=deliv]');
 await p.click('.drawer [data-a=qty][data-d="1"]');s=await S();ok(s.tasks.some(t=>t.room==='1610'&&/생수 2/.test(t.label)),'[불출로] 뒤 수 고치기(+1)');ok(await p.locator('.drawer .dict').count()===1,'확인 필요 → [불출로] → 사전 후보');await clr();await shot('pc-confirm-dark','.pc');
 await p.click('.drawer [data-a=dict]');await close();await p.click('.chips [data-c="전체"]');await send('1702 물 좀 더 부탁해요');
 s=await S();ok(s.tasks.some(t=>t.room==='1702'&&t.type==='deliv'),'사전 추가 뒤 바로 불출');
 // 데이터 보관소(프론트 · 키핑)
 await clr();await p.click('.rail [data-t=vault]');const nf=await p.locator('.vt').count();await shot('pc-vault-front','.pc');
 await mb('view','hk');await p.click('.rail [data-t=vault]');const nh=await p.locator('.vt').count();await shot('pc-vault-hk','.pc');
 ok(nf>nh,`데이터 보관소 부서별 칸 프론트 ${nf} · 키핑 ${nh}`);
 await p.click('.vt[data-v=TALK]');const dl=p.waitForEvent('download');await p.click('[data-a=csv]');ok(/work-chat_20261218_mock\.csv/.test((await dl).suggestedFilename()),'업무 대화 CSV');
 await mb('view','fo');await p.click('.rail [data-t=ops]');await clr();await mb('theme','day');await shot('pc-ops-day','.pc');ok(await p.locator('.rf .cc').count()>500&&await p.locator('.rf .ow').count()>=30,'운영판 = 실제 배치도 모든 층(바깥 벽 포함)');await mb('theme','dark');await shot('pc-ops-dark','.pc');
  // 휴대폰
 await p.setViewportSize({width:640,height:960});await mb('dev','phone');await p.click('.tabbar [data-t=center]');await clr();
 await shot('phone-center-dark','.stage');await overflow('휴대폰 센터');console.log('     '+await p.locator('#meas').innerText());
   await p.click('.ph .hd [data-a=mode][data-v=plan]');ok(await p.locator('.ph .fr').count()>=30,'휴대폰 현황판 = 층 줄(운영판과 같은 축소판)');
 if(await p.locator('.ph [data-a=ctrf][data-f="본관14"][aria-expanded=false]').count())await p.click('.ph [data-a=ctrf][data-f="본관14"]');await p.evaluate(()=>document.querySelector('.ph [data-f="본관15"]').scrollIntoView({block:'start'}));await clr();await shot('phone-plan-dark','.ph');await p.click('.ph #rc1405');ok(await p.locator('.sheet').count()===1,'휴대폰 방 → 객실 상세');await close();
 await p.click('.ph .hd [data-a=mode][data-v=chat]');
 await mb('view','maid');ok(await p.locator('.tabbar button').count()===2,'메이드 탭 2개');
 await p.click('.tabbar [data-t=center]');await send('guest left a charger behind');s=await S();const lt=s.tasks.find(t=>t.room==='N1820'&&t.type==='lost');
 ok(lt&&lt.src==='ai'&&lt.guess,'294 AI 해석 분실물 · 1820(추정)');await clr();await shot('phone-maid-ai-dark','.ph');await overflow('메이드 센터');
 await mb('view','fo');await mb('theme','day');await p.click('.tabbar [data-t=ops]');await p.click('[data-a=opsf][data-f="본관16"]');ok(await p.locator('.exp .cc').count()===18,'휴대폰 운영판 층 누름 → 그 층 펼침');
 const top=f=>p.evaluate(f=>document.querySelector(`[data-f="${f}"]`).scrollIntoView({block:'start'}),f);
 await top('본관17');await shot('phone-ops-day','.ph');await mb('theme','dark');await top('본관17');await shot('phone-ops-dark','.ph');
 await p.click('[data-a=opsf][data-f="신관12"]');await top('신관12');await shot('phone-ops-shin-dark','.ph');await p.click('.tabbar [data-t=center]');
 const small=await p.evaluate(()=>[...document.querySelectorAll('.ph button')].filter(e=>!e.closest('.ex,.chips,.rep,.flrs')&&!e.matches('.rmc')).map(e=>[e.className,Math.round(e.getBoundingClientRect().height)]).filter(x=>x[1]<44));
 ok(small.length===0,'휴대폰 단추 44px '+JSON.stringify(small.slice(0,4)));
 ok(errs.length===0,'콘솔 오류 0 '+errs.join('|'));
 await b.close();
})();

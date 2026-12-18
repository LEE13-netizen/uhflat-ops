// qa:skip 시안 그림 · 흐름 확인 스크립트(run-all 대상 아님). 사용: 저장소 맨 위에서 python3 -m http.server 8799 를 켜고 node tools/mock/work-chat-v4/shoot.js (그림 없이: noshot)
const {chromium}=require('playwright');
const path=require('path'),fs=require('fs');
const ROOT=path.resolve(__dirname,'../../..');const OUT=__dirname+'/';
const URL='http://localhost:8799/tools/mock/work-chat-v4/mock.html';
const SHOT=process.argv[2]!=='noshot';
(async()=>{
 const b=await chromium.launch();const errs=[];
 const ctx=await b.newContext({viewport:{width:640,height:960},deviceScaleFactor:2,acceptDownloads:true});
 const p=await ctx.newPage();p.setDefaultTimeout(5000);p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 await p.goto(URL);
 const S=()=>p.evaluate(()=>window.MOCK.state());
 const shot=async(name,sel)=>{ if(!SHOT)return; await p.waitForTimeout(500); await p.locator(sel||'.ph').first().screenshot({path:OUT+name+'.png'}); };
 const ok=(c,m)=>{console.log((c?'OK  ':'FAIL')+' '+m); if(!c)process.exitCode=1;};
 const overflow=async(tag)=>{const r=await p.evaluate(()=>{const fr=document.querySelector('.ph,.pc');const fb=fr.getBoundingClientRect();const bad=[];
   fr.querySelectorAll('button,.row,.tag,.rmc,.kpi,.cell,.kp').forEach(e=>{if(e.closest('.chips,.ex'))return;const r=e.getBoundingClientRect();if(r.width&&(r.right>fb.right+1||r.left<fb.left-1))bad.push('out:'+e.className);
     const pr=e.closest('.row');if(pr&&e!==pr){const q=pr.getBoundingClientRect();if(r.width&&r.right>q.right+1)bad.push('row-out:'+e.className+':'+e.textContent.slice(0,20));}});return bad;});
   ok(r.length===0,'넘침 0 '+tag+(r.length?' '+JSON.stringify(r.slice(0,4)):''));};
 const send=async t=>{await p.fill('#ti',t);await p.click('[data-a=send]');};
 const close=async()=>{if(await p.locator('.scrim').count())await p.$eval('.scrim',e=>e.click());};
 const view=async v=>{await p.click(`[data-a=view][data-v=${v}]`);const c=p.locator('[data-a=tab][data-t=center]');if(v!=='maid'&&await c.count())await c.first().click();};
 const selRow=async re=>{const id=(await S()).msgs.find(m=>m.text&&re.test(m.text)).id;await p.click(`#${id} .c`);return id;};
 await shot('phone-login');
 // 1 로그인 → 센터
 await p.click('[data-a=login]');let s=await S();ok(s.tab.fo==='center','1 첫 화면 = 센터');
 // 2 1713 생수 3병
 await p.fill('#ti','1713호 생수 3병');ok(/키핑 불출[\s\S]*생수 3/.test(await p.locator('#pvw').innerText()),'2 보내기 전 인식 미리보기');
 await p.click('[data-a=send]');
 s=await S();const t1713=s.tasks.find(t=>t.room==='1713');ok(t1713&&t1713.label.startsWith('생수 3'),'2 키핑 불출 1713 생수 3');
 await close();
 await shot('phone-center','.stage');await overflow('휴대폰 센터');
 const meas=await p.locator('#meas').innerText();console.log('     '+meas);
 await p.click('.sumline [data-a=panel] >> nth=0');ok(await p.locator('.sheet.top .imp button').count()<=3,'298 중요 최대 3');
 await shot('phone-panel');await close();
 await p.click('.tabbar [data-t=board]');ok(await p.locator('.cell[data-room="1713"] .bg').count()===1,'2 현황판 1713 칸 숫자');
 ok(/키핑 불출\s*2/.test(await p.locator('.kp').first().innerText()),'2 알림 띠 키핑 불출 2');
 await shot('phone-board');
 // 3 하우스맨 완료 → 센터 ✓
 await view('hk');await selRow(/^1713호 생수/);await shot('phone-detail');
 await p.click('.sheet [data-a=done]');s=await S();ok(s.tasks.find(t=>t.room==='1713').status==='done','3 하우스맨 [전달 완료]');
 await view('fo');const st=await p.locator('#'+t1713.msgId+' .s').innerText();ok(/전달 완료 · 박하우스맨/.test(st),'3 센터 상태 ✓ '+st);
 // 4 시설: 답장 완료 · 1405 완료 → 어느 일?
 await view('fm');await selRow(/세면대/);await p.click('.sheet [data-a=reply]');await send('완료');
 s=await S();ok(s.tasks.find(t=>t.label==='세면대 막힘').status==='done','4 답장 "완료" → 세면대 완료');
 await send('1405 완료');ok(await p.locator('.sheet [data-a=pick]').count()===2,'4 "1405 완료" → 어느 일? 2건');
 await shot('phone-which');await p.click('.sheet [data-a=pick] >> nth=0');
 await p.click('.toast [data-a=undo]');s=await S();ok(s.tasks.filter(t=>t.room==='1405'&&t.status!=='done').length===2,'4 [되돌리기]');
 // 5 메이드
 await view('maid');ok(await p.locator('.tabbar button').count()===2,'5 메이드 탭 2개');await shot('phone-maid');await overflow('메이드 배정');
 await p.click('.tabbar [data-t=center]');await send('guest left a charger behind');await close();
 s=await S();const lt=s.tasks.find(t=>t.room==='1820'&&t.type==='lost');ok(lt&&lt.src==='ai'&&lt.guess,'6 AI 해석 분실물 · 1820(추정)');
 ok(/충전기를 두고/.test(await p.locator('#'+lt.msgId).innerText()),'6 AI 번역 줄');
 await shot('phone-maid-ai');await overflow('메이드 센터');
 // 확인 필요 · 사전 후보 · 인사
 await view('fo');ok(await p.locator('.row.greet').count()>=2,'인사 = 회색 한 줄');
 ok((await S()).msgs.filter(m=>m.check).length===2,'확인 필요 2건');
 await p.click('.chips [data-c="확인 필요"]');await shot('phone-confirm-list');
 await selRow(/물 좀 더/);await p.click('.sheet [data-k=deliv]');
 s=await S();ok(s.tasks.some(t=>t.room==='1610'&&t.type==='deliv'),'확인 필요 → [불출로] 1번');
 ok(await p.locator('.sheet .dict').count()===1,'사전 후보 · 미리보기 · 충돌 경고');await shot('phone-dict');
 await p.click('.sheet [data-a=dict]');await close();await p.click('.chips [data-c="전체"]');
 await send('1702 물 좀 더 부탁해요');await close();s=await S();ok(s.tasks.some(t=>t.room==='1702'&&t.type==='deliv'),'사전에 추가 뒤 바로 불출');
 // 7 현황판 방 → 객실 창 → 이 방 기록
 await p.click('.tabbar [data-t=board]');await p.click('.cell[data-room="1405"]');ok(await p.locator('.sheet [data-a=roomchat]').count()===1,'7 객실 창 "이 방 기록 n건" 한 줄');
 await shot('phone-room');await p.click('.sheet [data-a=roomchat]');s=await S();ok(s.tab.fo==='center'&&s.roomF==='1405','7 → 센터 1405만');
 // 8 기록 보관
 await p.click('.tabbar [data-t=vault]');await p.click('[data-a=vault] >> nth=0');await p.click('[data-a=af][data-k=kind][data-v=불출]');
 const dl=p.waitForEvent('download');await p.click('[data-a=csv]');ok(/work-chat_20261218_mock\.csv/.test((await dl).suggestedFilename()),'8 CSV');
 await shot('phone-vault');
 // 휴대폰 44px
 await p.click('.tabbar [data-t=center]');
 const small=await p.evaluate(()=>[...document.querySelectorAll('.ph button')].filter(e=>!e.closest('.ex,.chips,.rep')).map(e=>[e.className,Math.round(e.getBoundingClientRect().height)]).filter(x=>x[1]<44));
 ok(small.length===0,'휴대폰 단추 44px '+JSON.stringify(small.slice(0,4)));
 // PC
 await p.evaluate(()=>{window.MOCK.state().toast=null;window.MOCK.render();});await p.setViewportSize({width:1480,height:960});await p.click('[data-a=dev][data-v=pc]');await p.click('.lside [data-t=center]');await p.click('.chips [data-c="전체"]');
 await p.evaluate(()=>{const s=window.MOCK.state();s.roomF=null;});
 await selRow(/세면대/);await shot('pc-center','.pc');await overflow('PC 센터');
 await view('fo');await p.click('[data-a=dev][data-v=pc]');await p.click('.lside .kpi.w');await selRow(/수건 좀 빨리/);await shot('pc-confirm','.pc');
 await p.click('.lside [data-t=board]');await shot('pc-board','.pc');await overflow('PC 현황판');
 await p.click('[data-a=vaultpc] >> nth=0');await p.evaluate(()=>{window.MOCK.state().toast=null;window.MOCK.render();});await shot('pc-vault','.pc');
 await p.click('.lside [data-t=center]');await p.click('.chips [data-c="전체"]');await selRow(/1713호 생수/);await p.click('[data-a=theme][data-v=dark]');await shot('pc-center-dark','.pc');await p.click('[data-a=theme][data-v=day]');
 for(const n of ['운영 센터','커뮤니케이션 센터','커맨드 센터']){await p.click(`[data-a=name][data-v="${n}"]`);ok((await p.locator('.chd h1').innerText())===n,'이름 후보 '+n);}
 ok(errs.length===0,'콘솔 오류 0 '+errs.join('|'));
 await b.close();
})();

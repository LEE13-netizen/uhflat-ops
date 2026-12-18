// qa:skip 시안 그림 · 흐름 확인 스크립트(run-all 대상 아님). 사용: 저장소 맨 위에서 python3 -m http.server 8799 를 켜고 node tools/mock/work-chat-v4/shoot.js (그림 없이: noshot)
const {chromium}=require('playwright');
const path=require('path');
const ROOT=require('path').resolve(__dirname,'../../..');const OUT=ROOT+'/tools/mock/work-chat-v4/';
const URL='http://localhost:8799/tools/mock/work-chat-v4/mock.html';
const SHOT=process.argv[2]!=='noshot';
(async()=>{
 const b=await chromium.launch();const errs=[];
 const ctx=await b.newContext({viewport:{width:430,height:960},deviceScaleFactor:2,acceptDownloads:true});
 const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 await p.goto(URL);
 const S=()=>p.evaluate(()=>window.MOCK.state());
 const shot=async(name,sel)=>{ if(!SHOT)return; await p.waitForTimeout(700); await p.locator(sel||'.ph,.pc').first().screenshot({path:OUT+name+'.png'}); };
 const ok=(c,m)=>{console.log((c?'OK  ':'FAIL')+' '+m); if(!c)process.exitCode=1;};
 const overflow=async(tag)=>{const r=await p.evaluate(()=>{const fr=document.querySelector('.ph,.pc');const bad=[];fr.querySelectorAll('*').forEach(e=>{if(e.closest('.ex,.body,.pcfull,.sheet'))return; if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).overflowX==='visible'&&e.clientWidth>0)bad.push(e.className||e.tagName)});const fb=fr.getBoundingClientRect();fr.querySelectorAll('button,.bub,.rl,.cell,.tk,.kp').forEach(e=>{const r=e.getBoundingClientRect();if(r.width&&(r.right>fb.right+1||r.left<fb.left-1)){const sc=e.closest('.ex');if(!sc)bad.push('out:'+e.className)}});return bad;});ok(r.length===0,'넘침 0 '+tag+(r.length?' '+JSON.stringify(r.slice(0,5)):''));};
 const send=async t=>{await p.fill('#ti',t);await p.click('[data-a=send]');};
 // 1 로그인 → 채팅
 await shot('phone-login');
 await p.click('[data-a=login]');
 let s=await S();ok(s.tab.fo==='chat','1 첫 화면 채팅');
 const todo0=await p.locator('.todo .n').innerText();ok(todo0==='1','1 내 할 일 1건 → '+todo0);
 await overflow('프론트 채팅');
 // 2 1713 생수 3병
 await send('1713호 생수 3병');
 const rl=await p.locator('.msg.me .rl').last().innerText();ok(/키핑 불출 · 1713 · 생수 3/.test(rl),'2 결과 줄: '+rl);
 ok((await p.locator('.todo .n').innerText())==='2','2 내 할 일 2');
 await shot('phone-front-chat');
 await p.click('.tabbar [data-t=board]');
 ok(await p.locator('.cell[data-room="1713"] .bg').count()===1,'2 현황판 1713 배지');
 const kp=await p.locator('.kp').first().innerText();ok(/키핑 불출\s*2/.test(kp),'2 알림 띠 키핑 불출 2: '+kp.replace(/\n/g,' '));
 await shot('phone-front-board');await overflow('현황판');
 // 3 하우스맨 알림판 완료
 await p.click('[data-a=view][data-v=hk]');await p.click('.tabbar [data-t=todo]');
 await shot('phone-hk-todo');
 await p.click('.tk:has(button[data-room="1713"]) [data-a=done]');
 s=await S();ok(s.tasks.find(t=>t.room==='1713').status==='done','3 1713 완료');
 await p.click('[data-a=view][data-v=fo]');await p.click('.tabbar [data-t=chat]');
 const rl2=await p.locator('.msg.me .rl').last().innerText();ok(/✓ 전달 완료 · 박하우스맨/.test(rl2),'3 채팅 ✓ '+rl2);
 ok((await p.locator('.todo .n').innerText())==='1','3 프론트 할 일 1');
 await shot('phone-front-done');
 // 4 시설 답장 완료 + 1405 완료 → 어느 일?
 await p.click('[data-a=view][data-v=fm]');
 const mid=(await S()).msgs.find(m=>/세면대/.test(m.text)).id;
 await p.click(`#${mid} [data-a=reply]`);await send('완료');
 s=await S();ok(s.tasks.find(t=>t.label==='세면대 막힘').status==='done','4 답장 완료 → 세면대 완료');
 
 await send('1405 완료');
 ok(await p.locator('.sheet').count()===1,'4 어느 일? 창');
 const opts=await p.locator('.sheet [data-a=pick]').count();ok(opts===2,'4 고르기 2개 → '+opts);
 await shot('phone-fm-which');
 await p.click('.sheet [data-a=pick] >> nth=0');
 ok(await p.locator('.toast [data-a=undo]').count()===1,'4 되돌리기 단추');
 await p.click('[data-a=undo]');s=await S();ok(s.tasks.filter(t=>t.room==='1405'&&t.status!=='done').length===2,'4 되돌리기 → 열린 일 2');
 // 5 메이드 2탭
 await p.click('[data-a=view][data-v=maid]');
 ok(await p.locator('.tabbar button').count()===2,'5 메이드 탭 2개');
 await shot('phone-maid-assign');await overflow('메이드');
 // 6 영어 글
 await p.click('.tabbar [data-t=chat]');
 await send('guest left a charger behind');
 const rl3=await p.locator('.msg.me .rl').last().innerText();ok(/분실물 · 1820/.test(rl3)&&/AI 해석/.test(rl3),'6 '+rl3.replace(/\n/g,' '));
 ok(/충전기를 두고/.test(await p.locator('.msg.me .tr').last().innerText()),'6 번역 줄');
 await shot('phone-maid-ai');await overflow('메이드 채팅');
 // 7 객실 창 ↔ 채팅
 await p.click('[data-a=view][data-v=fo]');await p.click('.tabbar [data-t=board]');
 await p.click('.cell[data-room="1405"]');
 ok(await p.locator('.sheet .cl[data-a=jump]').count()>=3,'7 객실 창 안 채팅 글');
 await shot('phone-room-sheet');
 await p.click('.sheet .cl[data-a=jump] >> nth=1');
 s=await S();ok(s.tab.fo==='chat'&&!s.sheet,'7 글로 이동');
 await p.click('.bub [data-a=room][data-room="1405"] >> nth=0');ok(await p.locator('.sheet').count()===1,'7 채팅 → 객실 창');
 await p.click('.scrim');
 // 8 보관함
 await p.click('.tabbar [data-t=arch]');
 await p.click('[data-a=af][data-k=kind][data-v=불출]');
 const dl=p.waitForEvent('download');await p.click('[data-a=csv]');const d=await dl;ok(/work-chat_20261218_mock\.csv/.test(d.suggestedFilename()),'8 CSV '+d.suggestedFilename());
 await shot('phone-archive');
 // PC
 await p.setViewportSize({width:1480,height:1000});
 await p.click('[data-a=view][data-v=fo]');await p.click('[data-a=dev][data-v=pc]');await p.click('[data-a=tab][data-t=chat]');
 await shot('pc-front-chat','.pc');await overflow('PC 채팅');
 await p.click('.pcr .cell[data-room="1405"]');await shot('pc-room-sheet','.pc');await p.click('.scrim');
 await p.click('.nav [data-t=arch]');await p.click('[data-a=af][data-k=kind][data-v=전체]');await shot('pc-archive','.pc');
 await p.click('.nav [data-t=board]');await shot('pc-board','.pc');await overflow('PC 현황판');
 ok(errs.length===0,'콘솔 오류 0 '+errs.join('|'));
 // 44px 검사(휴대폰 · 시안 막대 제외)
 await p.setViewportSize({width:430,height:960});await p.click('[data-a=dev][data-v=phone]');await p.click('.tabbar [data-t=chat]');
 const small=await p.evaluate(()=>[...document.querySelectorAll('.ph button')].filter(e=>!e.closest('.ex')&&!e.matches('.rm,.mini,.rl button,.meta button,.rep button')).map(e=>[e.className,e.getBoundingClientRect().height]).filter(x=>x[1]<43.5));
 ok(small.length===0,'주 단추 44px '+JSON.stringify(small.slice(0,5)));
 await b.close();
})();

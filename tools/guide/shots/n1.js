// 「프론트 야간」 그림. 자료는 모두 지어낸 것
const path=require('path'),fs=require('fs');const {chromium}=require('playwright');const BASE='http://127.0.0.1:8772/',O=__dirname+'/../nb/';
(async()=>{const ROOT=path.dirname(fs.realpathSync(__dirname+'/site8/js')),X=require(path.join(ROOT,'web/vendor/xlsx-0.20.3.full.min.js')),L=require(path.join(ROOT,'tools/qa/settle-case-lib.js'))(ROOT,X),{AG,COL,memo}=L;
const D='2026-12-27',E='2026-12-28',SK='00FFFF';
const main=[[501,D,1,150000,AG,memo('1800005678')],[502,D,1,70000,AG,memo('1800009999')],[503,D,1,60000,AG,memo('1800007777')],[504,D,1,90000,AG,memo('1800006666')],[506,D,1,110000,COL['에어비앤비'],'에어비앤비 - 시험\n\n예약 번호\nHMZZ123456'],[507,D,1,80000,SK,memo('48200','링크페이')]];
const S=L.sync({start:'2026-12-01',days:62,main},['2026-11','2026-12','2027-01']),months={};S.parts.forEach(p=>{(months[p.ym]=months[p.ym]||[]).push({bld:p.bld,fp:'x',synced_at:D+'T14:02:00Z',payload:p.payload})});
const WH=['예약번호','상태','객실번호','고객명','입실일자','퇴실일자','객실타입','고객수','총금액','거래처','국적','예약일자','OTA번호'];
const wings=rows=>{const wb=X.utils.book_new();X.utils.book_append_sheet(wb,X.utils.aoa_to_sheet([['시험(서초)'],['시험(서초)'],WH].concat(rows.map((r,i)=>['W'+(700001+i),'CO',r[1],'Fake Guest',D,E,'A','2',999999,'아고다','KOR','2026-10-01',r[0]]))),'S');return [...new Uint8Array(X.write(wb,{type:'buffer',bookType:'xlsx'}))]};
const f=(no,a)=>[no,a,D,E],PF=[['아고다.xlsx',[...L.file('아고다.xlsx',[f('1800005678',150000),f('1800009999',70000),f('1800007777',60000),f('1800006666',80000)]).bytes]]];
const WF=[['윙스.xlsx',wings([['1800005678','501'],['1800009999','512'],['1800007777','503'],['1800006666','504'],['HMZZ123456','506'],['48200','507']])]];
const b=await chromium.launch();const c=await b.newContext({viewport:{width:+(process.env.W||1180),height:900},deviceScaleFactor:2,locale:'ko-KR',timezoneId:'Asia/Seoul'});await c.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/,r=>r.abort());await c.clock.setFixedTime(new Date(E+'T01:20:00+09:00'));
await c.addInitScript(s=>{try{localStorage.setItem('opsSettleLocal:sheetSync',s);localStorage.setItem('opsFrameUi:theme','day')}catch(e){}},JSON.stringify({salt:S.salt,months}));
const p=await c.newPage();p.on('pageerror',e=>console.log('PE',e.message.slice(0,200)));const T=async t=>console.log(t,await p.evaluate(()=>document.querySelector('main').innerText.replace(/\s*\n\s*/g,' / ').slice(0,2400)));
const take=async F=>{await p.evaluate(async F=>{await window.__settleTake(F.map(([n,a])=>new File([new Uint8Array(a)],n)))},F);await p.waitForTimeout(800)};const nm=()=>p.evaluate(()=>{const w=document.createTreeWalker(document.body,4);let n;while(n=w.nextNode())if(n.data.includes('이 기기 ·'))n.data=n.data.replace('이 기기 ·','김프론 ·')});const full=async n=>{await nm();await p.evaluate(()=>document.activeElement&&document.activeElement.blur());return p.screenshot({path:O+(process.env.P||'')+n+'.png',fullPage:true})};
await p.goto(BASE+'settle/index.html?grade=staff&d='+D);await p.waitForTimeout(900);await full('a0');await T('A0');
await take(PF.concat(WF));await full('a1');await T('A1');
await p.evaluate(()=>{const e=[...document.querySelectorAll('button')].find(x=>/모두 펼치기/.test(x.textContent));if(e)e.click()});await p.waitForTimeout(400);await full('a2');await T('A2');
await p.evaluate(()=>{const e=[...document.querySelectorAll('details>summary')].find(x=>/근거 보기/.test(x.textContent));if(e)e.click()});await p.waitForTimeout(300);await full('a3');await p.locator('details[open]:has-text("근거 보기")').last().screenshot({path:O+(process.env.P||'')+'ev.png'}).catch(e=>console.log('EV',e.message));

const iss=async(room,t,ac)=>{await p.evaluate(r=>{const li=[...document.querySelectorAll('li.pl-sub')].find(x=>x.textContent.includes('· '+r));li.querySelector('[data-issue]').click()},room);await p.waitForTimeout(200);const F=p.locator('li.pl-sub form').first();await F.locator('textarea').first().fill(t);await F.locator('textarea').nth(1).fill(ac)};
await p.evaluate(()=>{const e=[...document.querySelectorAll('details[open]')].find(x=>/근거 보기/.test(x.textContent));if(e)e.open=false});
await iss('504','예약표에 판매가로 적혀 있었음','예약표 금액을 입금가로 고침');await full('b1');await p.locator('li.pl-sub form [type=submit]').first().click();await p.waitForTimeout(500);await full('b2');await T('B2');
await iss('502','윙스 객실 배정이 512호로 되어 있음','윙스를 502호로 고침');await p.locator('li.pl-sub form [type=submit]').first().click();await p.waitForTimeout(500);
await p.evaluate(()=>{const e=document.querySelector('[data-dx="ok"]');e.click()});await p.waitForTimeout(600);await full('b3');await T('B3');
await p.evaluate(()=>{const e=document.querySelector('[data-dx="ok"]');if(e)e.click()});await p.waitForTimeout(600);await full('b4');await T('B4');
await b.close()})();

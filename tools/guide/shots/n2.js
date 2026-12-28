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

await take(PF);await p.addStyleTag({content:'header,.sv7-top,.top{position:static!important}#issBox{padding:16px 14px!important;background:#fff;width:440px;box-sizing:border-box}'});
const sh=async n=>{await nm();await p.evaluate(()=>document.activeElement&&document.activeElement.blur());await p.waitForTimeout(150);await p.locator('#issBox').screenshot({path:O+n+'.png'})};
await p.click('[data-ntadd]');await sh('t1');await p.fill('#ntq','504');await p.click('.nt-f [data-pl] [data-b]');await p.click('.nt-f [data-t="환불 대기"]');await p.fill('.nt-f [name=z]','0');await p.fill('.nt-f [name=t]','손님 취소. 플랫폼 환불 확인 전');await sh('t2');
await p.click('.nt-f [type=submit]');await p.waitForTimeout(500);await sh('t3');
await p.evaluate(()=>[...document.querySelectorAll('#issBox button')].find(x=>/처리로 바꾸기/.test(x.textContent)).click());await p.waitForTimeout(500);await sh('t4');console.log(await p.evaluate(()=>document.querySelector('#issBox').innerText));
await p.evaluate(()=>[...document.querySelectorAll('#issBox button')].find(x=>/미처리로/.test(x.textContent)).click());await p.waitForTimeout(500);
await p.evaluate(()=>[...document.querySelectorAll('#issBox button')].find(x=>/잘못 적음/.test(x.textContent)).click());await p.waitForTimeout(500);await p.evaluate(()=>document.querySelectorAll('#issBox details').forEach(d=>d.open=true));await sh('t7');console.log('OFF',await p.evaluate(()=>document.querySelector('#issBox').innerText));
await p.fill('#dPick','2026-12-26');await p.dispatchEvent('#dPick','change');await p.waitForTimeout(500);await sh('t5');
await p.evaluate(()=>[...document.querySelectorAll('#issBox button')].find(x=>/이상 없음 확인/.test(x.textContent)).click());await p.waitForTimeout(500);await sh('t6');console.log(await p.evaluate(()=>document.querySelector('#issBox').innerText));
{const C=X.CFB.utils.cfb_new();X.CFB.utils.cfb_add(C,'/EncryptionInfo',Buffer.alloc(200));X.CFB.utils.cfb_add(C,'/EncryptedPackage',Buffer.alloc(9000));await p.setViewportSize({width:440,height:900});await take([['야놀자_정산.xlsx',[...X.CFB.write(C,{type:'buffer'})]]]);await p.waitForTimeout(600);const q=p.locator('.pwbox').first();console.log('PW',await q.count());await q.screenshot({path:O+'pw.png'})}
await b.close()})();

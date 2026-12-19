// qa:skip 화면 목록(허브) 실시간 진단(시험 DB 필요 — 손으로 돌림). docs/동시사용-50명-점검.md 11장 문제 1
//   6화면 로그인 → 각 화면 앱 구독 채널 상태 · 토큰 역할 출력 → 불출 1건 만들고 3초 뒤 각 화면 Store(허브)에 들어왔는지. 만든 불출은 취소(지우지 않음 — 끝나면 SQL로 지움)
//   실행: (저장소 뿌리에서 python3 -m http.server 8780 --bind 127.0.0.1) QA50_PINS=… SBJS=… node tools/qa/conc-hub-diag.js
const {chromium,login,wait,PROXY}=require('./conc-l2b.js');
(async()=>{
  const b = await chromium.launch({ proxy: PROXY ? { server: PROXY, bypass: '127.0.0.1,localhost' } : undefined, args: ['--ignore-certificate-errors'] });
  const plan=[['F1','qa50-01','FO'],['F2','qa50-02','FO'],['K4','qa50-04','HK'],['K5','qa50-05','HK'],['F3','qa50-03','FO'],['K6','qa50-06','HK']];
  const got=await Promise.all(plan.map(([k,id,d],i)=>wait(i*200).then(()=>login(b,id,d,{mobile:d==='HK'})).then(x=>[k,x])));
  await wait(3000);
  for (const [k,P] of got) { const r=await P.page.evaluate(()=>{ const role=t=>{ try{ return JSON.parse(atob(String(t).split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).role; }catch(e){ return t?'?':'없음'; } };
      return { rt: role(OPS.SB.realtime.accessTokenValue), ch: OPS.SB.getChannels().filter(c=>/deliveries|tasks|roomSvc/.test(c.topic)).map(c=>c.topic.replace('realtime:ops:','')+'='+role(c.joinPush&&c.joinPush.payload&&c.joinPush.payload.access_token)+'/'+c.state) }; });
    console.log(k, JSON.stringify(r)); }
  // 실제 수신 확인: 새 불출 하나 → 각 화면 허브에 들어왔나
  const id=await got[0][1].page.evaluate(async()=>(await OPS.Desk.request({roomId:'main-1203',b:'main',building:'본관',no:'1203',items:{water:1},method:'hang'},window.__me())).id);
  await wait(3000);
  for (const [k,P] of got) console.log(k,'허브에 새 불출', await P.page.evaluate(id=>new Promise(r=>{OPS.Store.watch('deliveries',l=>r(!!l.find(x=>x.id===id)));}),id));
  await got[0][1].page.evaluate(async id=>{ const d=await OPS.Store.get('deliveries',id); await OPS.Desk.cancel(Object.assign({id},d),window.__me()); },id);
  await b.close();
})().catch(e=>{console.error(e);process.exit(1);});

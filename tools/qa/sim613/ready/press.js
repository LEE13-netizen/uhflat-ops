// 직원이 OPS 단추를 다 누르지 않을 때: 안마다 하루에 몇 방을 놓치고(안 치운 방이 초록) 몇 방을 헛되이 막나(치운 방이 정비 전 / 정비 확인). 지어낸 호텔 231실 · 실제 owed 함수 사용
const vm=require('vm'),fs=require('fs');const g={console};g.globalThis=g;g.window=undefined;vm.createContext(g);for(const f of ['js/model.js','js/svc.js'])vm.runInContext(fs.readFileSync(process.argv[2]+'/'+f,'utf8'),g);
const W=g.OPS.Svc.owed;let sd=1;const R=()=>{sd=sd*1103515245+12345&0x7fffffff;return sd/0x7fffffff};
const N=231,DAYS=40,add=(d,n)=>new Date(Date.parse(d)+n*864e5).toISOString().slice(0,10),D0='2027-01-01',at=(d,h)=>Date.parse(add(D0,d)+'T00:00:00+09:00')+h*36e5;
function run(pf,ph,ps,hour,reps){const out={};const K=['지금','가','나','다'];K.forEach(k=>out[k]={miss:0,bad:0,ask:0});let seen=0,dirtyN=0;
 for(let q=0;q<reps;q++){const st=[],sv=[],sh=[],truth=[];/* 방마다 숙박 */for(let r=0;r<N;r++){st[r]=[];sv[r]=[];sh[r]=[];truth[r]=[];let d=-3,free=0;const stay=[];while(d<DAYS+2){if(R()<.22){stay[d+3]=0;d++;continue}const n=1+Math.floor(R()*R()*6);for(let i=0;i<n;i++)stay[d+3+i]=d*100+n;d+=n}
  let dirty=0;for(let x=0;x<DAYS;x++){const y=stay[x+2],t=stay[x+3],o=y&&y!==t;st[r][x]=o?(t?'퇴실·입실':'퇴실'):t?(y===t?'연박':'입실'):'공실';const s={};if(o){dirty=1;const co=R()<pf,cl=R()<(t?.995:.95);if(co)s.co={at:at(x,11)};if(cl){dirty=0;if(R()<ph){s.start={at:at(x,12)};s.cleaned={at:at(x,13)};if(R()<.97)s.done={at:at(x,14),kind:'객실청소'}}if(R()<ps)sh[r][x]=1}else if(R()<ph&&R()<.5)s.start={at:at(x,15)}}
   else if(dirty&&(R()<.8||t)){/* 다음 날 아침 뒤 치움 */truth[r][x]=1;dirty=0;if(R()<ph)s.done={at:at(x,15),kind:'객실청소'};if(R()<ps)sh[r][x]=1;}
   sv[r][x]=s;if(truth[r][x]===undefined)truth[r][x]=dirty;}}
  for(let x=10;x<DAYS;x++){let a=0,b=0;for(let r=0;r<N;r++){const s=sv[r][x-1];if(s&&s.co){a++;if(s.done)b++}}const uses=a>0&&b*5>=a*4,T=add(D0,x);
   for(let r=0;r<N;r++){const z=st[r][x];if(z!=='공실'&&z!=='입실')continue;const di=!!truth[r][x];seen++;dirtyN+=di;const ix=d=>Math.round((Date.parse(d)-Date.parse(D0))/864e5);
    const o=W({T,id:'main-1',add,stay:d=>ix(d)<0?null:{stay:st[r][ix(d)]},svc:d=>d===T?{}:(v=>Object.keys(v).length?v:null)(sv[r][ix(d)]||{}),uses:()=>uses,kind:()=>'',sheet:d=>ix(d)<x-1||hour>=9?!!sh[r][ix(d)]:false});
    let l=-1;for(let d=x-1;d>=x-7;d--)if(/^퇴실/.test(st[r][d])){l=d;break}const v=l<0?null:sv[r][l],rec=l<0||v.done||(()=>{for(let d=l+1;d<x;d++)if(sv[r][d].done)return 1})()||(()=>{for(let d=l;d<x;d++)if(sh[r][d]&&(d<x-1||hour>=9))return 1})();
    const V={'지금':0,'가':o&&o.sure&&(o.start||o.cleaned)&&o.d>=add(T,-1)?2:0,'나':!o?0:o.sure?2:1,'다':rec?0:2};
    K.forEach(k=>{if(di&&!V[k])out[k].miss++;if(!di&&V[k]===2)out[k].bad++;if(!di&&V[k]===1)out[k].ask++;if(di&&V[k]===1)out[k].hitask=(out[k].hitask||0)+1})}}}
 const dd=reps*(DAYS-10);const f=n=>(n/dd).toFixed(1);return {seen:f(seen),dirty:f(dirtyN),r:K.map(k=>`${k}: 놓침 ${f(out[k].miss)} 헛정비전 ${f(out[k].bad)} 헛확인 ${f(out[k].ask)}`).join(' | ')}}
for(const [pf,ph,t] of [[.9,0,'키핑 0%'],[.9,.3,'키핑 30%'],[.9,.6,'키핑 60%'],[.98,.95,'키핑 95%']])for(const ps of [0,.85])console.log(t,'· 청소표 완료',ps?'85%':'안 읽힘',JSON.stringify(run(pf,ph,ps,10,30)));

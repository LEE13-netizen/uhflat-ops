// 가짜 하루: 10:30, 퇴실 일부 처리 · 청소 진행 · 재실 안내 3실 남음
const {seed}=require('./gcommon.js');const D='2026-12-02';const day=seed.roomDays[D].rooms;
const at=t=>Date.parse(`${D}T${t}:00+09:00`),by=(t,role,n,u)=>({at:at(t),by:n,uid:u,role});
const FO=t=>by(t,'FO','김프론','u-fo1'),HK=t=>by(t,'HK','이메이드','u-m');
seed.roomSvc={};const ids=Object.keys(day).sort();
const out=ids.filter(k=>/퇴실/.test(day[k].stay)),stay=ids.filter(k=>day[k].stay&&!/퇴실|입실$/.test(day[k].stay)&&day[k].stay==='연박'),inn=ids.filter(k=>day[k].stay==='입실');
out.forEach((id,i)=>{const m=i%5;const o={date:D,roomId:id};if(m<4){o.co=FO('09:40');o.hkAck=HK('09:42')}if(m<3)o.start=HK('09:50');if(m<2){o.cleaned=HK('10:10')}if(m<2){o.done=HK('10:20');o.foAck=FO('10:22')}if(m<4)seed.roomSvc[D+'__'+id]=o;});
stay.forEach((id,i)=>{const o={date:D,roomId:id,sent:Object.assign(FO('08:30'),{via:'문자'})};if(i>2)seed.roomSvc[D+'__'+id]=o;});
inn.slice(0,6).forEach(id=>{seed.roomSvc[D+'__'+id]={date:D,roomId:id,ci:FO('10:05')}});
const T=['본사 A','A','B','C','SD 2인'];
module.exports={D,seed,out,stay,inn,ids};

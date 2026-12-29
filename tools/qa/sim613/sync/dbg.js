const {one}=require('./a1.js'),L=require('./lib.js'),Wd=require('./world.js');const [,,s,id,mode,T]=process.argv;const R=one(+s,{mode:mode&&mode!=='-'?mode:undefined,T});console.log(R.T,R.mode,R.warn,JSON.stringify(R.own&&R.own[id.split('-')[0]]));
R.W.rooms[id].filter(b=>b.e>=L.add(R.T,-40)&&b.s<=L.add(R.T,20)).forEach(b=>console.log(b.s,b.e,b.ch,b.g.name,b.resNo,'style',b.style,b.ext?'ext '+b.ext:'',b.cross?'cross':'',b.second,'red',b.mk));
console.log(R.res.guests.filter(x=>x.room===id),R.res.apply.days[R.T][id],R.res.apply.stayIndex.rooms[id]);console.log(R.bad.filter(b=>b.includes(id)));

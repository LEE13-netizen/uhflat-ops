const U='http://127.0.0.1:8772/';   // 머리줄 · 의견 · 공지 · 알림(운영 index.html에 있는 것)
module.exports=async(p,dept)=>{await p.evaluate(dept=>{OPS.SB=OPS.SB||{};const o=OPS.SB.rpc,f=OPS.SB.from,ch={on(){return ch},subscribe(){return ch}};
 OPS.SB.rpc=async(n,a)=>n==='notice_list'?{data:{me:{code:dept},items:[]},error:null}:n==='chat_sos_list'?{data:[],error:null}:o?o(n,a):{data:null,error:null};
 const mk=()=>{const api=new Proxy(function(){}, {get:(_,k)=>k==='then'?(res,rej)=>Promise.resolve({data:[],count:0,error:null}).then(res,rej):()=>api});return api};
 OPS.SB.from=t=>/feedback|linen_log/.test(t)||!f?mk():f(t);if(!OPS.SB.channel)OPS.SB.channel=()=>ch;if(!OPS.SB.removeChannel)OPS.SB.removeChannel=()=>{};},dept);
 for(const n of ['feedback','header','notice'])await p.addScriptTag({url:U+'web/'+n+'.js'});
 await p.evaluate(()=>{if(!document.getElementById('loginWho')){const w=document.createElement('span');w.id='loginWho';w.hidden=true;w.textContent=OPS.Auth.name;document.querySelector('.me').appendChild(w)}for(const k of ['OPS_FEEDBACK','OPS_HEADER','OPS_NOTICE'])try{window[k].mount()}catch(e){console.log('MT',k,e.message)}});await p.waitForTimeout(500);
 await p.evaluate(async()=>{const g=window.__guardRole;window.__guardRole='MG';await OPS.Store.set('ooo','zz-2',{on:false,roomId:'zz-2',at:Date.now()});window.__guardRole=g});await p.waitForTimeout(500);};

// 실제 index.html처럼 채팅 · 긴급 · 알림 파일까지 붙임(가짜 서버, 알림은 이미 켠 기기)
const U='http://127.0.0.1:8772/';
module.exports=async p=>{await p.evaluate(()=>{
 const mk=t=>{const api=new Proxy(function(){}, {get:(_,k)=>k==='then'?(res,rej)=>Promise.resolve({data:t==='profiles'?(window.__roster||[]):[],error:null}).then(res,rej):k==='maybeSingle'?()=>Promise.resolve({data:null,error:null}):()=>api});return api};
 const ch={on(){return ch},subscribe(cb){setTimeout(()=>cb&&cb('SUBSCRIBED'),0);return ch}};
 OPS.SB={from:mk,rpc:async n=>n==='push_my_subs'?{data:{subs:[{id:1,device:'안드로이드 · 크롬',on:true}],sent7:0,opened7:0}}:({data:/list|need|status/.test(n)?[]:null,error:null}),channel:()=>ch,removeChannel(){},functions:{invoke:async()=>({data:{pub:'B'+'A'.repeat(86)}})}};
 const sub={endpoint:'https://push.example.test/f',options:{applicationServerKey:new Uint8Array(65).buffer},toJSON:()=>({endpoint:'https://push.example.test/f',keys:{p256dh:'P'.repeat(87),auth:'A'.repeat(22)}}),unsubscribe:async()=>true};
 window.Notification={permission:'granted',requestPermission:async()=>'granted'};window.PushManager=function(){};const reg={pushManager:{getSubscription:async()=>sub,subscribe:async()=>sub}};
 Object.defineProperty(navigator,'serviceWorker',{configurable:true,value:{register:async()=>reg,ready:Promise.resolve(reg),getRegistration:async()=>reg,addEventListener(){}}});});
 for(const c of ['chat.css','ops-board.css','sos.css'])await p.addStyleTag({url:U+'web/'+c});
 for(const f of ['web/push.js','js/chatparse.js','web/chat-data.js','web/chat-en.js','web/sos.js','web/chat.js'])await p.addScriptTag({url:U+f});
 await p.evaluate(()=>{window.OPS_PUSH.mount();window.OPS_CHAT.mount();window.OPS_SOS.mount()});await p.evaluate(async()=>{for(let i=0;i<3;i++)await OPS.LinenLedger.api({}).list('2026-11-01T00:00:00Z').catch(e=>console.log('LL',e.message));if(!OPS.LinenLedger.flowOn())console.log('FLOW off')});await p.waitForTimeout(500);};

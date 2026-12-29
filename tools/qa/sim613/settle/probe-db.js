// DB 명단에 드문 값(금액 글자 · 상태 말 · 시각 붙은 날짜 · 객실 적는 법)을 한 줄씩 넣어 보기 — node probe-db.js <저장소 전체 경로> <xlsx 모듈>
const X=require(process.argv[3]);const F=require(process.argv[2]+'/tools/qa/settle-fuzz-lib.js')(process.argv[2],X);const w=F.world(),D=w.SettleDb,SD=w.OPS.Settle.sdb,RC=w.SettleDbRecon;
const H=['예약번호','상태','객실번호','고객명','입실일자','퇴실일자','고객수','총금액','거래처','국적','예약일자','OTA번호'];
const go=(tag,ch)=>{const base={예약번호:'W1',상태:'RR',객실번호:'506',고객명:'가짜',입실일자:'2026-12-05',퇴실일자:'2026-12-07',고객수:2,총금액:120000,거래처:'야놀자 (서초)',국적:'KOR',예약일자:'2026-12-01',OTA번호:'2612010000000001'};
 const rows=[Object.assign({},base,ch)];const wb=X.utils.book_new();X.utils.book_append_sheet(wb,X.utils.aoa_to_sheet([['x'],['서초'],H,...rows.map(r=>H.map(h=>r[h]))]),'a');
 const k=SD.readWings(wb);if(k.error){console.log(tag,'→ 못 읽음:',k.error.slice(0,60));return}k.ota=RC.addOta(k.rows,wb,X);D.commonSts(k.rows);const o=D.convertNoSheet(k,{rooms:{'main-506':{no:'506',b:'main',sheetType:'A (2인실)'},'annex-506':{no:'506',b:'annex',sheetType:'A (2인실)'}}},{tripLabel:'씨트립',airbnbLabel:'비엔비'},{rows:[]});
 const r=['main','annex'].flatMap(b=>D.rowsDate(o,b,null).map(x=>b+' '+x.join('|')));const u=D.unread(k,'2099-01-01');console.log(tag,'→',r.join(' // ')||'(안 나감)',u.date.length+u.late.length+u.resno.length?'못 읽은 줄 안내':'',D.stateRows(o,'unknown').length?'모르는 상태 안내':'',o.r.issues.map(i=>i.text).join(';').slice(0,90))};
['₩120,000','120,000원','120000.5','KRW 120,000',null,'-',-50000].forEach(v=>go('금액 '+v,{총금액:v}));
['취소불가','부분취소','취소요청','No Show(취소)','Void','무효','환불','체크인완료','Checked In','C/I','CXLD','Canceled','Not cancelled','예약 취소 철회'].forEach(v=>go('상태 '+v,{상태:v}));
[46361.65,'2026-12-05 15:00','12/05/2026','2026년 12월 5일','20261205'].forEach(v=>go('입실 '+v,{입실일자:v}));
[46357.8,'2026-12-01 23:10','12-01-2026'].forEach(v=>go('예약일 '+v,{예약일자:v}));
['506호','신관 506','3506','A-506','506-1','0506','30506','3001','2901'].forEach(v=>go('객실 '+v,{객실번호:v}));
['=1+1','+821000000000','-홍',"  앞뒤 공백  "].forEach(v=>go('성함 '+v,{고객명:v}));
['트립닷컴(서초점)','트립닷컴 (서초) ','Trip.com (서초)','에어비앤비(서초)','유에이치플랫 더 서초'].forEach(v=>go('거래처 '+v,{거래처:v}));
go('퇴실 = 입실',{퇴실일자:'2026-12-05'});go('퇴실 < 입실',{퇴실일자:'2026-12-03'});go('예약일 > 입실',{예약일자:'2026-12-06'});

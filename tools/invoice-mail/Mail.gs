/* UHC OPS — 인보이스 메일 바로 보내기(대표 결정 625 = 가, 2027-01-01)
 * 이 파일이 기준이다(저장소 tools/invoice-mail/Mail.gs). **예약표 · 청소표 연동과 다른 새 Apps Script 프로젝트**에 붙여 넣는다
 *   → 이 프로젝트의 권한은 「메일 보내기」 하나뿐이고, 권한 · 배포를 바꿔도 연동은 멈추지 않는다.
 * 하는 일: OPS 서버 함수(invoice-mail)가 웹 앱 주소로 부르면 메일 1통을 보낸다(받는 사람 1명 · PDF 1개). 메일을 읽는 권한은 없다.
 * 한 통만: 요청 번호(id)마다 보내기 전에 "go", 보낸 뒤 "ok"를 적는다. 같은 번호가 다시 오면 보내지 않고 앞 결과를 돌려준다.
 *   "go"에서 멈춘 것은 갔는지 알 수 없으므로 다시 보내지 않는다(stuck → 사람이 보낸 편지함을 본다).
 * 막는 것: 비밀이 다르면 거절 · 하루 60통 · 한 사람 10분에 8통 · 구글 하루 한도(일반 계정 받는 사람 100명).
 * 남기는 것: 스크립트 속성에 요청 번호 · 상태 · 시각, 보낸 수, 직원 번호를 뒤섞은 값만. 받는 주소 · 제목 · PDF는 속성에도 실행 기록에도 남기지 않는다.
 * 보내는 주소 = 이 스크립트를 만들고 배포한 구글 계정(코드에 주소를 적지 않는다). 다른 계정으로 보내려면 그 계정에서 새로 만든다.
 * 스크립트 속성(프로젝트 설정에서 보고 고침. 채팅 · 메신저 · 저장소에 넣지 않는다):
 *   MAIL_SECRET = 운영 Supabase의 INVOICE_MAIL_SECRET과 같은 값
 *   MAIL_SECRET_TEST = 시험 Supabase의 INVOICE_MAIL_SECRET과 같은 값 — 이 비밀로는 TEST_TO 주소로만 나간다(시험 화면에서 손님에게 가는 일 없음)
 *   TEST_TO = 시험 메일을 받을 본인 주소(대표가 직접 적음)
 * 대표가 누르는 함수: mailSetup(처음 1번 — 비밀 만들기 · 권한 허용) · mailTest(TEST_TO로 시험 1통) · mailCheck(준비됐는지 · 오늘 남은 수)
 */
var ML_DAY = 60, ML_WHO = 8, ML_WHO_MS = 10 * 60e3, ML_KEEP_MS = 3 * 864e5, ML_PDF = 2100000;   // PDF = base64 글자 수(약 1.5MB)
function mlP_() { return PropertiesService.getScriptProperties(); }

function mailSetup() {
  var left = MailApp.getRemainingDailyQuota();   // 여기서 권한 허용 창이 뜬다
  ['MAIL_SECRET', 'MAIL_SECRET_TEST'].forEach(function (k) { if (!mlP_().getProperty(k)) mlP_().setProperty(k, (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '')); });
  if (mlP_().getProperty('TEST_TO') == null) mlP_().setProperty('TEST_TO', '여기에 본인 메일 주소');
  console.log('준비됨. 오늘 보낼 수 있는 수: ' + left + ' — 다음: 프로젝트 설정 → 스크립트 속성에서 TEST_TO에 본인 메일 주소를 적고 저장한 뒤 mailTest를 실행하세요');
}
function mailTest() {
  var to = String(mlP_().getProperty('TEST_TO') || '').trim();
  if (!mlAddr_(to)) throw new Error('프로젝트 설정 → 스크립트 속성의 TEST_TO에 본인 메일 주소를 먼저 적으세요');
  MailApp.sendEmail(to, '[시험] OPS 인보이스 메일', 'OPS에서 보낸 시험 메일입니다. 이 메일이 왔고 보낸 편지함에도 있으면 준비가 끝난 것입니다.', { name: 'UHC OPS 시험' });
  console.log('시험 메일 1통을 보냈습니다 — TEST_TO 주소의 받은 편지함과, 이 계정 Gmail의 보낸 편지함을 확인하세요');
}
function mailCheck() {
  console.log('비밀: ' + (mlP_().getProperty('MAIL_SECRET') ? '있음' : '없음(mailSetup을 먼저)') + ' · 오늘 보낸 수: ' + mlDay_(mlP_().getProperty('day'), Date.now()).n + '/' + ML_DAY + ' · 구글에 남은 수: ' + MailApp.getRemainingDailyQuota());
}

function doPost(e) {
  var out = function (o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); };
  var b;
  try { b = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (x) { return out({ ok: false, code: 'form' }); }
  var hit = function (k) { var s = mlP_().getProperty(k); return !!s && s.length >= 32 && mlEq_(String(b.secret || ''), s); };
  var live = hit('MAIL_SECRET'), test = !live && hit('MAIL_SECRET_TEST');
  if (!live && !test) return out({ ok: false, code: 'auth' });
  if (!mlForm_(b)) return out({ ok: false, code: 'form' });
  if (test && b.to.toLowerCase() !== String(mlP_().getProperty('TEST_TO') || '').trim().toLowerCase()) return out({ ok: false, code: 'testonly' });
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return out({ ok: false, code: 'busy' });   // 아직 아무것도 안 함 → 안 보냄
  try { return out(mlSend_(b)); }
  catch (x) { console.error('invoice-mail: ' + String(x && x.name || 'err')); return out({ ok: false, code: 'stuck' }); }   // 어디서 멈췄는지 모름 → 안 갔다고 하지 않는다
  finally { lock.releaseLock(); }
}

function mlSend_(b) {
  var P = mlP_(), now = Date.now(), k = 'i:' + b.id, st = P.getProperty(k);
  if (st) return st.charAt(0) === 'o' ? { ok: true, dup: true, at: +st.slice(2) } : { ok: false, code: 'stuck' };
  var day = mlDay_(P.getProperty('day'), now), wk = 'w:' + b.by;
  var who = JSON.parse(P.getProperty(wk) || '[]').filter(function (t) { return now - t < ML_WHO_MS; });
  if (day.n >= ML_DAY) return { ok: false, code: 'day' };
  if (who.length >= ML_WHO) return { ok: false, code: 'rate' };
  if (MailApp.getRemainingDailyQuota() < 1) return { ok: false, code: 'quota' };
  mlPrune_(P, now);
  var opt = { attachments: [Utilities.newBlob(Utilities.base64Decode(b.pdf), 'application/pdf', b.file)], name: b.from };
  if (b.reply) opt.replyTo = b.reply;
  P.setProperty(k, 'g:' + now);
  try { MailApp.sendEmail(b.to, b.subject, b.body, opt); }
  catch (x) {
    // 주소가 틀려 구글이 받지 않은 것만 "안 감"이 확실하다. 그 밖은 갔는지 모름으로 둔다
    if (/invalid (email|recipient)|잘못된 (이메일|수신)|이메일 주소가 잘못/i.test(String(x && x.message || ''))) { P.deleteProperty(k); return { ok: false, code: 'addr' }; }
    console.error('invoice-mail: 보내기 오류'); return { ok: false, code: 'stuck' };
  }
  P.setProperty(k, 'o:' + now);
  // 이미 보낸 뒤다 → 아래 세는 줄이 실패해도 "보냄"은 그대로
  try { who.push(now); day.n++; P.setProperty('day', JSON.stringify(day)); P.setProperty(wk, JSON.stringify(who)); } catch (x) { console.error('invoice-mail: 수 적기 실패'); }
  return { ok: true, at: now };
}

function mlForm_(b) {
  var one = function (s, n) { return typeof s === 'string' && s.length > 0 && s.length <= n && !/[\r\n]/.test(s); };
  return /^[A-Za-z0-9-]{16,64}$/.test(String(b.id || '')) && /^[a-f0-9]{16,64}$/.test(String(b.by || '')) && mlAddr_(b.to) && (!b.reply || mlAddr_(b.reply)) &&
    one(b.subject, 200) && one(b.from, 100) && typeof b.body === 'string' && b.body.length > 0 && b.body.length <= 3000 &&
    /^Invoice_[A-Za-z0-9_-]{1,60}\.pdf$/.test(String(b.file || '')) && typeof b.pdf === 'string' && b.pdf.length <= ML_PDF && /^JVBERi0[A-Za-z0-9+\/]+={0,2}$/.test(b.pdf);
}
function mlAddr_(s) { return typeof s === 'string' && s.length <= 120 && /^[^\s@,;:<>()"\[\]\\]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(s); }   // 한 명만
function mlDay_(s, now) { var d = Utilities.formatDate(new Date(now), 'Asia/Seoul', 'yyyy-MM-dd'), o = null; try { o = JSON.parse(s || 'null'); } catch (x) {} return o && o.d === d ? o : { d: d, n: 0 }; }
function mlPrune_(P, now) {
  var all = P.getProperties();
  Object.keys(all).forEach(function (k) {
    if (k.slice(0, 2) === 'i:' && now - (+all[k].slice(2)) > ML_KEEP_MS) P.deleteProperty(k);
    if (k.slice(0, 2) === 'w:') { var a = []; try { a = JSON.parse(all[k]); } catch (x) {} if (!a.length || now - a[a.length - 1] > ML_WHO_MS) P.deleteProperty(k); }
  });
}
function mlEq_(a, b) { if (a.length !== b.length) return false; var x = 0; for (var i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; }

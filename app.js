// Lesson 웹 앱 — 데이터: data/index.json, data/lessons/<날짜>.json, 음성: audio/<키>.mp3
'use strict';
const $view = document.getElementById('view');
const $title = document.getElementById('title');
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { localStorage.setItem(k, JSON.stringify(v)); }
};
// 기록: known[표현키]=true(외움), seen[날짜]=true(열어봄), quiz[날짜]={done, right, total}
const known = store.get('known', {}), seen = store.get('seen', {}), quizRec = store.get('quiz', {});
const save = () => { store.set('known', known); store.set('seen', seen); store.set('quiz', quizRec); };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const kos = t => String(t).replace('🏠 생활', '').replace('🏠', '').replace(/~/g, '').trim();
const isLife = t => String(t).includes('🏠');
const cache = {};
let INDEX = null;

/* ---------- 사용 기록 (회사 구글 시트로 전송) ---------- */
const LOG_URL = 'https://script.google.com/macros/s/AKfycbz1biiGo1djQBWqYN_Y_DQ0NJoLx4FBZ3Bo0lbrvmlPzvB2biFT7IAh0kXBTQB44AFzMA/exec';   // 구글 Apps Script 웹 앱 주소(/exec). 비어 있으면 기록하지 않음
let user = store.get('user', null);
const uid = store.get('uid', null) || (() => { const v = Math.random().toString(36).slice(2, 10) + Date.now().toString(36); store.set('uid', v); return v; })();
const DEVICE = /iPhone|iPad|iPod/.test(navigator.userAgent) ? 'iPhone' : /Android/.test(navigator.userAgent) ? 'Android' : 'PC';
const MODE = (matchMedia('(display-mode: standalone)').matches || navigator.standalone) ? 'app' : 'browser';
let visit = null;
function visitStart() {
  if (visit || document.visibilityState !== 'visible') return;
  visit = { t: Date.now(), lessons: new Set(), plays: 0, playAll: 0, qr: 0, qt: 0 };
}
function visitEnd() {
  if (!visit) return;
  const v = visit; visit = null;
  const sec = Math.round((Date.now() - v.t) / 1000);
  if (!LOG_URL || !user || sec < 3) return;
  const body = JSON.stringify({ uid, name: user.name, dept: user.dept, device: DEVICE, mode: MODE, sec,
    lessons: [...v.lessons].join(', '), plays: v.plays, playAll: v.playAll, quizRight: v.qr, quizTotal: v.qt });
  try { if (navigator.sendBeacon && navigator.sendBeacon(LOG_URL, body)) return; } catch (e) {}
  fetch(LOG_URL, { method: 'POST', body, mode: 'no-cors', keepalive: true }).catch(() => {});
}
const track = f => { visitStart(); if (visit) f(visit); };
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' ? visitStart() : visitEnd());
addEventListener('pagehide', visitEnd);

async function getIndex() {
  if (!INDEX) INDEX = (await (await fetch('data/index.json', { cache: 'no-cache' })).json()).lessons;
  return INDEX;
}
async function getLesson(d) {
  if (!cache[d]) {
    const r = await fetch(`data/lessons/${d}.json`, { cache: 'no-cache' });
    if (!r.ok) throw new Error('NOT_YET');
    cache[d] = await r.json();
  }
  return cache[d];
}

/* ---------- 음성 ---------- */
let audio = null, audioBtn = null;
function stopClip() { if (audio) { audio.pause(); audio = null; } if (audioBtn) audioBtn.classList.remove('on'); audioBtn = null; }
function playKey(k, btn) {
  stopPlaylist(); const same = btn && btn === audioBtn; stopClip(); if (same || !k) return;
  track(v => v.plays++);
  audio = new Audio(`audio/${k}.mp3`); audioBtn = btn; btn && btn.classList.add('on');
  audio.onended = () => stopClip(); audio.play().catch(() => stopClip());
}
// 전체 듣기 (연속 재생)
let pl = null;
const $player = document.getElementById('player'), $plText = document.getElementById('pl-text');
function startPlaylist(L) {
  stopClip(); stopPlaylist(); track(v => v.playAll++);
  pl = { seq: L.seq, i: 0, paused: false, a: new Audio(), timer: null };
  $player.hidden = false; document.getElementById('pl-toggle').textContent = '⏸ Pause · Tạm dừng';
  nextItem();
}
function nextItem() {
  if (!pl) return;
  if (pl.i >= pl.seq.length) { stopPlaylist(); return; }
  const [k, pause, text] = pl.seq[pl.i];
  $plText.textContent = `${pl.i + 1}/${pl.seq.length}  ${text}`;
  pl.a.src = `audio/${k}.mp3`;
  pl.a.onended = () => { pl.timer = setTimeout(() => { if (pl) { pl.i++; nextItem(); } }, pause * 1000); };
  pl.a.onerror = () => { pl.i++; nextItem(); };
  pl.a.play().catch(() => {});
}
function stopPlaylist() { if (!pl) return; clearTimeout(pl.timer); pl.a.pause(); pl = null; $player.hidden = true; }
document.getElementById('pl-stop').onclick = stopPlaylist;
document.getElementById('pl-toggle').onclick = e => {
  if (!pl) return; pl.paused = !pl.paused;
  if (pl.paused) { clearTimeout(pl.timer); pl.a.pause(); e.target.textContent = '▶ Continue · Tiếp tục'; }
  else { e.target.textContent = '⏸ Pause · Tạm dừng'; if (pl.a.ended) { pl.i++; nextItem(); } else pl.a.play(); }
};

/* ---------- 공통 조각 ---------- */
function btn(L, lang, text, small) {
  const k = L.keys[`${lang}|${text}`];
  return k ? `<button class="p${small ? ' s' : ''}" data-k="${k}" aria-label="재생">▶</button>` : '';
}
const starKey = (lang, expr) => `${lang}|${expr}`;
function star(lang, expr) {
  const k = starKey(lang, expr);
  return `<button class="star${known[k] ? ' on' : ''}" data-star="${esc(k)}" title="외웠어요">⭐</button>`;
}

/* ---------- 3개 언어 표시 (English · Tiếng Việt · 한국어) ---------- */
const TX = {
  play_all: { en: 'Play all', vi: 'Nghe tất cả', ko: '전체 듣기' },
  en_sec: { en: 'English expressions', vi: 'Mẫu câu tiếng Anh', ko: '영어 표현' },
  vi_sec: { en: 'Vietnamese expressions', vi: 'Mẫu câu tiếng Việt', ko: '베트남어 표현' },
  practice: { en: 'Practice', vi: 'Thực hành', ko: '실전 예시' },
  dialog: { en: 'Conversation', vi: 'Hội thoại', ko: '실전 대화' },
  tip: { en: 'Tip', vi: 'Mẹo', ko: '포인트 팁' },
  quiz: { en: 'Mini quiz', vi: 'Câu đố nhỏ', ko: '미니 퀴즈' },
  last: { en: 'Last score', vi: 'Kết quả trước', ko: '지난 결과' },
  result: { en: 'Score', vi: 'Kết quả', ko: '결과' },
  life: { en: 'Daily life', vi: 'Đời sống', ko: '생활' },
  list: { en: 'Lessons', vi: 'Danh sách bài học', ko: '레슨 목록' },
  legend: { en: '🆕 New · 👀 Opened · ✅ Quiz done', vi: '🆕 Mới · 👀 Đã xem · ✅ Đã làm câu đố', ko: '🆕 새 레슨 · 👀 열어봄 · ✅ 퀴즈 완료' },
  none: { en: 'No lessons yet.', vi: 'Chưa có bài học.', ko: '아직 레슨이 없습니다.' },
  review: { en: 'Review cards', vi: 'Thẻ ôn tập', ko: '복습 카드' },
  preparing: { en: 'Preparing cards…', vi: 'Đang chuẩn bị thẻ…', ko: '카드 준비 중…' },
  all: { en: 'All', vi: 'Tất cả', ko: '전체' },
  english: { en: 'English', vi: 'Tiếng Anh', ko: '영어' },
  vietnamese: { en: 'Vietnamese', vi: 'Tiếng Việt', ko: '베트남어' },
  unknown_only: { en: 'Not learned yet', vi: 'Chưa thuộc', ko: '아직 모르는 것만' },
  every: { en: 'Every expression', vi: 'Tất cả mẫu câu', ko: '모든 표현' },
  tap: { en: 'Tap the card to see the meaning', vi: 'Chạm vào thẻ để xem nghĩa', ko: '카드를 누르면 뜻이 보여요' },
  dont: { en: 'Not yet', vi: 'Chưa thuộc', ko: '아직 몰라요' },
  know: { en: 'I know it', vi: 'Đã thuộc', ko: '외웠어요' },
  finished: { en: 'You finished all cards!', vi: 'Bạn đã xem hết thẻ!', ko: '이번 카드를 다 봤어요!' },
  empty: { en: 'No cards to review.', vi: 'Không có thẻ để ôn.', ko: '복습할 카드가 없어요.' },
  shuffle: { en: 'Shuffle again', vi: 'Trộn lại', ko: '다시 섞기' },
  me: { en: 'My progress', vi: 'Tiến độ của tôi', ko: '내 기록' },
  seen: { en: 'Lessons opened', vi: 'Bài đã xem', ko: '본 레슨' },
  known: { en: 'Learned', vi: 'Đã thuộc', ko: '외운 표현' },
  rate: { en: 'Quiz score', vi: 'Tỉ lệ đúng', ko: '퀴즈 정답률' },
  install: { en: 'Add to Home Screen', vi: 'Thêm vào màn hình chính', ko: '홈 화면에 추가하기' },
  install_ios: { en: 'In Safari, tap <b>Share (□↑)</b> → <b>Add to Home Screen</b>.', vi: 'Trong Safari, bấm <b>Chia sẻ (□↑)</b> → <b>Thêm vào MH chính</b>.', ko: 'Safari 아래쪽 <b>공유(□↑)</b> → <b>홈 화면에 추가</b>' },
  install_and: { en: 'In Chrome, tap <b>⋮</b> → <b>Install app</b> or <b>Add to Home screen</b>.', vi: 'Trong Chrome, bấm <b>⋮</b> → <b>Cài đặt ứng dụng</b> hoặc <b>Thêm vào MH chính</b>.', ko: 'Chrome 오른쪽 위 <b>⋮</b> → <b>앱 설치</b> 또는 <b>홈 화면에 추가</b>' },
  note: { en: 'Learned expressions and quiz results are saved on this phone. Usage (name, time, lessons) is sent to the company for learning management. A new lesson is added every morning around 8:00.', vi: 'Mẫu câu đã thuộc và kết quả câu đố được lưu trên điện thoại này. Thông tin sử dụng (tên, thời gian, bài học) được gửi về công ty để quản lý việc học. Mỗi sáng khoảng 8 giờ có bài học mới.', ko: '외운 표현과 퀴즈 결과는 이 휴대폰에 저장되고, 사용 기록(이름·시간·레슨)은 학습 관리를 위해 회사로 전송됩니다. 매일 오전 8시쯤 새 레슨이 올라옵니다.' },
  reset: { en: 'Reset progress', vi: 'Xóa tiến độ', ko: '기록 초기화' },
  reset_q: { en: 'Delete all your progress?', vi: 'Xóa toàn bộ tiến độ?', ko: '외운 표현·퀴즈 기록을 모두 지울까요?' },
  not_yet: { en: 'This lesson is still being uploaded. Please try again in 1–2 minutes.', vi: 'Bài học đang được tải lên. Vui lòng thử lại sau 1–2 phút.', ko: '이 레슨은 아직 앱에 올라오는 중이에요. 1~2분 뒤에 다시 열어 주세요.' },
  offline: { en: 'Could not load. Please check your internet connection.', vi: 'Không tải được. Vui lòng kiểm tra kết nối mạng.', ko: '불러오지 못했어요. 인터넷 연결을 확인해 주세요.' },
  to_list: { en: 'Lesson list', vi: 'Danh sách bài học', ko: '레슨 목록' },
  welcome: { en: 'Welcome to Lesson', vi: 'Chào mừng đến với Lesson', ko: 'Lesson에 오신 것을 환영합니다' },
  name: { en: 'Your name', vi: 'Họ tên của bạn', ko: '이름' },
  dept: { en: 'Department', vi: 'Bộ phận', ko: '부서' },
  consent: { en: 'For learning management, your name, department and app usage (time used, lessons opened, audio played, quiz scores) are sent to the company. Your phone\'s other information is not collected.',
    vi: 'Để quản lý việc học, họ tên, bộ phận và việc sử dụng ứng dụng (thời gian, bài đã xem, số lần nghe, điểm câu đố) sẽ được gửi về công ty. Các thông tin khác trên điện thoại không bị thu thập.',
    ko: '학습 관리를 위해 이름·부서와 앱 사용 기록(사용 시간, 본 레슨, 음성 재생 수, 퀴즈 점수)이 회사로 전송됩니다. 휴대폰의 다른 정보는 수집하지 않습니다.' },
  agree: { en: 'Agree and start', vi: 'Đồng ý và bắt đầu', ko: '동의하고 시작' },
  need_name: { en: 'Please enter your name.', vi: 'Vui lòng nhập họ tên.', ko: '이름을 입력해 주세요.' },
  me_user: { en: 'Name', vi: 'Tên', ko: '이름' },
  change: { en: 'Change', vi: 'Đổi', ko: '변경' },
};
const WD = { 월: ['Mon', 'Thứ Hai'], 화: ['Tue', 'Thứ Ba'], 수: ['Wed', 'Thứ Tư'], 목: ['Thu', 'Thứ Năm'], 금: ['Fri', 'Thứ Sáu'], 토: ['Sat', 'Thứ Bảy'], 일: ['Sun', 'Chủ Nhật'] };
const wd = w => WD[w] ? `${WD[w][0]} · ${WD[w][1]} · ${w}` : w;
// 제목형: 영어 굵게 + 아래 작은 글씨로 베트남어 · 한국어
const h3 = t => `<span class="t3"><span class="t3a">${t.en}</span><span class="t3b">${t.vi} · ${t.ko}</span></span>`;
// 한 줄형
const l3 = t => `${t.en} · ${t.vi} · ${t.ko}`;
// 레슨 데이터의 *_t 필드(없으면 한국어만)
const tr3 = (t, ko) => t ? { en: esc(t.en), vi: esc(t.vi), ko: esc(t.ko || ko) } : { en: esc(ko), vi: '', ko: '' };
const h3d = (t, ko) => { const x = tr3(t, ko); return x.vi ? h3(x) : `<span class="t3"><span class="t3a">${x.en}</span></span>`; };
function tip3(L, t, ko, exLang, ex) {
  const lines = [];
  if (t && t.en) lines.push(`<div>🇬🇧 ${esc(t.en)}</div>`);
  if (t && t.vi) lines.push(`<div>🇻🇳 ${esc(t.vi)}</div>`);
  lines.push(`<div>🇰🇷 ${esc(ko)}</div>`);
  return `<div class="tip"><div class="tip-h">💡 ${l3(TX.tip)}</div>${lines.join('')}${ex ? `<div class="row"><span class="tx"><b>${esc(ex)}</b></span>${btn(L, exLang, ex)}</div>` : ''}</div>`;
}

/* ---------- 레슨 화면 ---------- */
function renderLesson(L) {
  seen[L.date] = true; save(); track(v => v.lessons.add(L.date.slice(5)));
  $title.textContent = `Lesson · ${L.date.slice(5).replace('-', '/')}`;
  const life = `<span class="badge life">🏠 ${l3(TX.life)}</span><br>`;
  const en = L.en.items.map((it, i) => `
    <div class="card"><div class="expr"><span class="n">${i + 1}</span><div class="main">
      <div class="row"><span class="tx t">${esc(it.expr)}</span>${btn(L, 'en', it.say)}${star('en', it.expr)}</div>
      ${isLife(it.ko) ? life : ''}
      ${it.vi ? `<div class="row"><span class="tx">🇻🇳 ${esc(it.vi)}</span>${btn(L, 'vi', it.vi, 1)}</div>` : ''}
      <div class="row"><span class="tx">🇰🇷 ${esc(kos(it.ko))}</span>${btn(L, 'ko', kos(it.ko), 1)}</div>
      <div class="ex"><div class="row"><span class="tx">${esc(it.ex)}</span>${btn(L, 'en', it.ex)}</div>
      ${it.ex_vi ? `<div class="row"><span class="tx tr">🇻🇳 ${esc(it.ex_vi)}</span>${btn(L, 'vi', it.ex_vi, 1)}</div>` : ''}
      <div class="row"><span class="tx tr">🇰🇷 ${esc(it.ex_ko)}</span>${btn(L, 'ko', it.ex_ko, 1)}</div></div>
    </div></div></div>`).join('');
  const enEx = L.en.example.map(ln => `
    <div class="row"><span class="tx">${esc(ln.text)}</span>${btn(L, 'en', ln.text)}</div>
    ${ln.vi ? `<div class="row"><span class="tx tr">🇻🇳 ${esc(ln.vi)}</span>${btn(L, 'vi', ln.vi, 1)}</div>` : ''}
    <div class="row"><span class="tx tr">🇰🇷 ${esc(ln.ko)}</span>${btn(L, 'ko', ln.ko, 1)}</div>`).join('<hr class="dash">');
  const vi = L.vi.items.map((it, i) => `
    <div class="card"><div class="expr"><span class="n">${i + 1}</span><div class="main">
      <div class="row"><span class="tx t">${esc(it.expr)}</span>${btn(L, 'vi', it.expr)}${star('vi', it.expr)}</div>
      ${it.pron ? `<div class="pron">[${esc(it.pron)}]</div>` : ''}
      ${isLife(it.ko) ? life : ''}
      <div class="row"><span class="tx">🇬🇧 ${esc(it.en)}</span>${btn(L, 'en', it.en, 1)}</div>
      <div class="row"><span class="tx">🇰🇷 ${esc(kos(it.ko))}</span>${btn(L, 'ko', kos(it.ko), 1)}</div>
      <div class="ex"><div class="row"><span class="tx">${esc(it.ex)}</span>${btn(L, 'vi', it.ex)}</div>
      ${it.ex_en ? `<div class="row"><span class="tx tr">🇬🇧 ${esc(it.ex_en)}</span>${btn(L, 'en', it.ex_en, 1)}</div>` : ''}
      <div class="row"><span class="tx tr">🇰🇷 ${esc(it.ex_ko)}</span>${btn(L, 'ko', it.ex_ko, 1)}</div></div>
    </div></div></div>`).join('');
  const viEx = L.vi.example.map(ln => `
    <div class="dlg"><div class="who">${esc(ln.who || '')}</div>
    <div class="row"><span class="tx">${esc(ln.text)}</span>${btn(L, 'vi', ln.text)}</div>
    ${ln.en ? `<div class="row"><span class="tx tr">🇬🇧 ${esc(ln.en)}</span>${btn(L, 'en', ln.en, 1)}</div>` : ''}
    <div class="row"><span class="tx tr">🇰🇷 ${esc(ln.ko)}</span>${btn(L, 'ko', ln.ko, 1)}</div></div>`).join('<hr class="dash">');
  const rec = quizRec[L.date] || {};
  const quiz = (L.quiz || []).map((q, i) => `
    <div class="card q" data-qi="${i}"><p>${i + 1}. ${q.q_t ? `${esc(q.q_t.en)}<span class="qsub">🇻🇳 ${esc(q.q_t.vi)}</span><span class="qsub">🇰🇷 ${esc(q.q)}</span>` : esc(q.q)}</p>
      ${q.opts.map((o, j) => `<button class="opt" data-ok="${j === q.a ? 1 : 0}">${j + 1}) ${esc(o)}${q.opts_t ? `<span class="qsub">${esc(q.opts_t.en[j])} · ${esc(q.opts_t.vi[j])}</span>` : ''}</button>`).join('')}</div>`).join('');
  const sc = r => `${l3(TX.last).split(' · ')[0]} ${r.right}/${r.total}`;
  $view.innerHTML = `
    <div class="card lesson-head"><h2>${h3d(L.topic_t, L.topic)}</h2>
      <div class="muted small">${L.date} · ${wd(L.weekday)} · English 5 · Tiếng Việt 5</div>
      <button class="big-btn" id="play-all">🎧 ${l3(TX.play_all)}</button></div>
    <div class="sec-title">① 🇬🇧 ${h3(TX.en_sec)}</div>${en}
    <div class="sec-title">${h3d(L.en.example_title_t, L.en.example_title || '실전 예시')}</div><div class="card">${enEx}</div>
    ${tip3(L, L.en.tip_t, L.en.tip, 'en', L.en.tip_ex)}
    <div class="sec-title">② 🇻🇳 ${h3(TX.vi_sec)}</div>${vi}
    <div class="sec-title">${h3d(L.vi.example_title_t, L.vi.example_title || '실전 대화')}</div><div class="card">${viEx}</div>
    ${tip3(L, L.vi.tip_t, L.vi.tip, 'vi', L.vi.tip_ex)}
    ${L.vi.tip_en ? tip3(L, L.vi.tip_en_t, L.vi.tip_en, 'en', L.vi.tip_en_ex) : ''}
    <div class="sec-title">③ ✅ ${h3(TX.quiz)} <span class="muted small" id="qscore">${rec.done ? sc(rec) : ''}</span></div>${quiz}`;
  document.getElementById('play-all').onclick = () => startPlaylist(L);
  let right = 0, done = 0; const total = (L.quiz || []).length;
  $view.querySelectorAll('.q').forEach(card => card.addEventListener('click', e => {
    const o = e.target.closest('.opt'); if (!o || card.dataset.done) return;
    card.dataset.done = 1; card.querySelectorAll('.opt').forEach(x => x.dataset.ok === '1' && x.classList.add('ok'));
    if (o.dataset.ok === '1') right++; else o.classList.add('no');
    if (++done === total) { track(v => { v.qr += right; v.qt += total; }); quizRec[L.date] = { done: true, right, total }; save(); document.getElementById('qscore').textContent = `Score ${right}/${total}`; }
  }));
}

/* ---------- 목록 ---------- */
async function renderList() {
  $title.textContent = 'Lesson · List';
  const idx = await getIndex();
  $view.innerHTML = `<div class="sec-title">📅 ${h3(TX.list)}</div>` + (idx.length ? idx.map(x => {
    const q = quizRec[x.date];
    const mark = q && q.done ? '✅' : seen[x.date] ? '👀' : '🆕';
    const tt = x.topic_t ? `${esc(x.topic_t.en)}<br><span class="muted small">${esc(x.topic_t.vi)} · ${esc(x.topic)}</span>` : esc(x.topic);
    return `<a class="card li" href="#/lesson/${x.date}"><span class="d">${x.date.slice(5).replace('-', '/')}<br><span class="muted small">${WD[x.weekday] ? WD[x.weekday][0] : x.weekday}</span></span>
      <span class="tp">${tt}</span><span class="ck">${mark}</span></a>`;
  }).join('') + `<p class="muted small center">${TX.legend.en}<br>${TX.legend.vi}<br>${TX.legend.ko}</p>` : `<p class="muted center">${l3(TX.none)}</p>`);
}

/* ---------- 복습 카드 ---------- */
let rv = { lang: 'all', only: 'unknown', deck: [], i: 0, flip: false };
async function allItems() {
  const idx = await getIndex(); const out = [];
  for (const x of idx) {
    const L = await getLesson(x.date);
    L.en.items.forEach(it => out.push({ L, lang: 'en', expr: it.expr, say: it.say, ko: it.ko, vi: it.vi, ex: it.ex, ex_ko: it.ex_ko, ex_vi: it.ex_vi }));
    L.vi.items.forEach(it => out.push({ L, lang: 'vi', expr: it.expr, say: it.expr, pron: it.pron, ko: it.ko, en: it.en, ex: it.ex, ex_ko: it.ex_ko, ex_en: it.ex_en }));
  }
  return out;
}
async function renderReview(reshuffle = true) {
  $title.textContent = 'Lesson · Review';
  if (reshuffle) {
    $view.innerHTML = `<p class="muted center">${l3(TX.preparing)}</p>`;
    let items = await allItems();
    if (rv.lang !== 'all') items = items.filter(c => c.lang === rv.lang);
    if (rv.only === 'unknown') items = items.filter(c => !known[starKey(c.lang, c.expr)]);
    for (let i = items.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [items[i], items[j]] = [items[j], items[i]]; }
    rv.deck = items; rv.i = 0; rv.flip = false;
  }
  const seg = (name, val, t) => `<button data-${name}="${val}" class="${rv[name] === val ? 'on' : ''}">${t.en}<span class="segsub">${t.vi} · ${t.ko}</span></button>`;
  const c = rv.deck[rv.i];
  const body = !c ? `<div class="card center"><p>${rv.deck.length ? '🎉 ' + l3(TX.finished) : l3(TX.empty)}</p><button class="big-btn" id="again">${l3(TX.shuffle)}</button></div>` : `
    <div class="muted small center">${rv.i + 1} / ${rv.deck.length} · ${c.lang === 'en' ? '🇬🇧 English' : '🇻🇳 Tiếng Việt'} · ${c.L.date.slice(5).replace('-', '/')}</div>
    <div class="card flash" id="flash">
      <div class="t">${esc(c.expr)}</div>${c.pron ? `<div class="pron">[${esc(c.pron)}]</div>` : ''}
      <div>${btn(c.L, c.lang, c.say)}</div>
      ${rv.flip ? `<div class="back">${c.en ? `<div><b>🇬🇧 ${esc(c.en)}</b></div>` : ''}${c.vi ? `<div><b>🇻🇳 ${esc(c.vi)}</b></div>` : ''}<div>🇰🇷 ${esc(kos(c.ko))}</div>
        <div class="ex"><div class="row" style="justify-content:center"><span>${esc(c.ex)}</span>${btn(c.L, c.lang, c.ex, 1)}</div>
        ${c.ex_vi ? `<div class="tr">🇻🇳 ${esc(c.ex_vi)}</div>` : ''}${c.ex_en ? `<div class="tr">🇬🇧 ${esc(c.ex_en)}</div>` : ''}<div class="tr">🇰🇷 ${esc(c.ex_ko)}</div></div></div>`
      : `<div class="muted small" style="margin-top:12px">${TX.tap.en}<br>${TX.tap.vi}<br>${TX.tap.ko}</div>`}
    </div>
    <div class="two"><button class="big-btn sub" id="dont">🤔 ${TX.dont.en}<span class="segsub">${TX.dont.vi} · ${TX.dont.ko}</span></button><button class="big-btn" id="know">⭐ ${TX.know.en}<span class="segsub">${TX.know.vi} · ${TX.know.ko}</span></button></div>`;
  $view.innerHTML = `<div class="sec-title">🔁 ${h3(TX.review)}</div>
    <div class="seg">${seg('lang', 'all', TX.all)}${seg('lang', 'en', TX.english)}${seg('lang', 'vi', TX.vietnamese)}</div>
    <div class="seg">${seg('only', 'unknown', TX.unknown_only)}${seg('only', 'all', TX.every)}</div>${body}`;
  $view.querySelectorAll('[data-lang]').forEach(b => b.onclick = () => { rv.lang = b.dataset.lang; renderReview(); });
  $view.querySelectorAll('[data-only]').forEach(b => b.onclick = () => { rv.only = b.dataset.only; renderReview(); });
  const again = document.getElementById('again'); if (again) again.onclick = () => renderReview();
  if (!c) return;
  document.getElementById('flash').onclick = e => { if (e.target.closest('.p')) return; rv.flip = !rv.flip; renderReview(false); };
  document.getElementById('dont').onclick = () => { delete known[starKey(c.lang, c.expr)]; save(); rv.i++; rv.flip = false; renderReview(false); };
  document.getElementById('know').onclick = () => { known[starKey(c.lang, c.expr)] = true; save(); rv.i++; rv.flip = false; renderReview(false); };
}

/* ---------- 내 기록 ---------- */
async function renderMe() {
  $title.textContent = 'Lesson · My progress';
  const idx = await getIndex();
  const total = idx.length * 10, nKnown = Object.keys(known).length;
  const qs = Object.values(quizRec).filter(q => q.done);
  const right = qs.reduce((a, q) => a + q.right, 0), all = qs.reduce((a, q) => a + q.total, 0);
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const st = (n, t) => `<div><b>${n}</b><span class="small muted">${t.en}<br>${t.vi}<br>${t.ko}</span></div>`;
  const how = ios ? TX.install_ios : TX.install_and;
  $view.innerHTML = `<div class="sec-title">📊 ${h3(TX.me)}</div>
    ${LOG_URL && user ? `<div class="card row"><span class="tx">👤 <b>${esc(user.name)}</b>${user.dept ? ' · ' + esc(user.dept) : ''}</span><button class="opt" id="chg" style="width:auto;margin:0">${l3(TX.change)}</button></div>` : ''}
    <div class="stat">${st(`${Object.keys(seen).length}/${idx.length}`, TX.seen)}${st(`${nKnown}/${total}`, TX.known)}${st(`${all ? Math.round(right / all * 100) : 0}%`, TX.rate)}</div>
    ${installed ? '' : `<div class="card"><b>📲 ${l3(TX.install)}</b><p class="small">🇬🇧 ${how.en}<br>🇻🇳 ${how.vi}<br>🇰🇷 ${how.ko}</p></div>`}
    <div class="card small muted">🇬🇧 ${TX.note.en}<br>🇻🇳 ${TX.note.vi}<br>🇰🇷 ${TX.note.ko}</div>
    <button class="big-btn sub" id="reset">${l3(TX.reset)}</button>`;
  const chg = document.getElementById('chg'); if (chg) chg.onclick = () => askUser(true);
  document.getElementById('reset').onclick = () => {
    if (!confirm(`${TX.reset_q.en}\n${TX.reset_q.vi}\n${TX.reset_q.ko}`)) return;
    for (const o of [known, seen, quizRec]) for (const k in o) delete o[k]; save(); renderMe();
  };
}

/* ---------- 공통 이벤트·라우팅 ---------- */
$view.addEventListener('click', e => {
  const p = e.target.closest('.p'); if (p) { e.stopPropagation(); playKey(p.dataset.k, p); return; }
  const s = e.target.closest('.star');
  if (s) { const k = s.dataset.star; if (known[k]) delete known[k]; else known[k] = true; save(); s.classList.toggle('on', !!known[k]); }
}, true);

async function route() {
  stopClip(); stopPlaylist();
  const h = location.hash || '#/today';
  const tab = h.startsWith('#/lesson') ? 'list' : h.slice(2);
  document.querySelectorAll('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === tab));
  window.scrollTo(0, 0);
  try {
    if (h.startsWith('#/lesson/')) renderLesson(await getLesson(h.slice(9)));
    else if (h === '#/list') await renderList();
    else if (h === '#/review') await renderReview();
    else if (h === '#/me') await renderMe();
    else { const idx = await getIndex(); if (idx.length) renderLesson(await getLesson(idx[0].date)); else $view.innerHTML = `<p class="muted center">${l3(TX.none)}</p>`; }
  } catch (err) {
    if (err.message === 'NOT_YET') {
      $view.innerHTML = `<div class="card center"><p>🇬🇧 ${TX.not_yet.en}<br>🇻🇳 ${TX.not_yet.vi}<br>🇰🇷 ${TX.not_yet.ko}</p><a class="big-btn sub" href="#/list" style="text-decoration:none">📅 ${l3(TX.to_list)}</a></div>`;
      return;
    }
    $view.innerHTML = `<div class="card center"><p>🇬🇧 ${TX.offline.en}<br>🇻🇳 ${TX.offline.vi}<br>🇰🇷 ${TX.offline.ko}</p><p class="muted small">${esc(err.message)}</p></div>`;
  }
}
function askUser(edit) {
  const d = document.createElement('div'); d.className = 'modal';
  const ln = t => `🇬🇧 ${t.en}<br>🇻🇳 ${t.vi}<br>🇰🇷 ${t.ko}`;
  d.innerHTML = `<div class="card"><h2 style="margin:0 0 8px;font-size:1.1rem">👋 ${h3(TX.welcome)}</h2>
    <label class="fl">${l3(TX.name)}<input id="u-name" maxlength="40" autocomplete="name" value="${esc(user ? user.name : '')}"></label>
    <label class="fl">${l3(TX.dept)}<input id="u-dept" maxlength="40" value="${esc(user ? user.dept : '')}"></label>
    <p class="small muted">${ln(TX.consent)}</p>
    <p class="small" id="u-err" style="color:var(--no)"></p>
    <button class="big-btn" id="u-ok">${l3(TX.agree)}</button>
    ${edit ? `<button class="big-btn sub" id="u-cancel">✕</button>` : ''}</div>`;
  document.body.appendChild(d);
  const close = () => d.remove();
  document.getElementById('u-ok').onclick = () => {
    const name = document.getElementById('u-name').value.trim(), dept = document.getElementById('u-dept').value.trim();
    if (!name) { document.getElementById('u-err').innerHTML = l3(TX.need_name); return; }
    user = { name, dept }; store.set('user', user); close(); if (edit) route();
  };
  const c = document.getElementById('u-cancel'); if (c) c.onclick = close;
}

addEventListener('hashchange', route);
route();
visitStart();
if (LOG_URL && !user) askUser(false);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

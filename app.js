// 어학 레슨 웹 앱 — 데이터: data/index.json, data/lessons/<날짜>.json, 음성: audio/<키>.mp3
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
  audio = new Audio(`audio/${k}.mp3`); audioBtn = btn; btn && btn.classList.add('on');
  audio.onended = () => stopClip(); audio.play().catch(() => stopClip());
}
// 전체 듣기 (연속 재생)
let pl = null;
const $player = document.getElementById('player'), $plText = document.getElementById('pl-text');
function startPlaylist(L) {
  stopClip(); stopPlaylist();
  pl = { seq: L.seq, i: 0, paused: false, a: new Audio(), timer: null };
  $player.hidden = false; document.getElementById('pl-toggle').textContent = '⏸ 일시정지';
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
  if (pl.paused) { clearTimeout(pl.timer); pl.a.pause(); e.target.textContent = '▶ 계속'; }
  else { e.target.textContent = '⏸ 일시정지'; if (pl.a.ended) { pl.i++; nextItem(); } else pl.a.play(); }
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

/* ---------- 레슨 화면 ---------- */
function renderLesson(L) {
  seen[L.date] = true; save();
  $title.textContent = `${L.date.slice(5).replace('-', '/')} (${L.weekday}) 레슨`;
  const en = L.en.items.map((it, i) => `
    <div class="card"><div class="expr"><span class="n">${i + 1}</span><div class="main">
      <div class="row"><span class="tx t">${esc(it.expr)}</span>${btn(L, 'en', it.say)}${star('en', it.expr)}</div>
      <div class="row"><span class="tx">${isLife(it.ko) ? '<span class="badge life">🏠 생활</span>' : ''}🇰🇷 ${esc(kos(it.ko))}</span>${btn(L, 'ko', kos(it.ko), 1)}</div>
      <div class="ex"><div class="row"><span class="tx">${esc(it.ex)}</span>${btn(L, 'en', it.ex)}</div>
      <div class="row"><span class="tx tr">${esc(it.ex_ko)}</span>${btn(L, 'ko', it.ex_ko, 1)}</div></div>
    </div></div></div>`).join('');
  const enEx = L.en.example.map(ln => `
    <div class="row"><span class="tx">${esc(ln.text)}</span>${btn(L, 'en', ln.text)}</div>
    <div class="row"><span class="tx tr">${esc(ln.ko)}</span>${btn(L, 'ko', ln.ko, 1)}</div>`).join('<hr style="border:0;border-top:1px dashed #e3e7ec">');
  const vi = L.vi.items.map((it, i) => `
    <div class="card"><div class="expr"><span class="n">${i + 1}</span><div class="main">
      <div class="row"><span class="tx t">${esc(it.expr)}</span>${btn(L, 'vi', it.expr)}${star('vi', it.expr)}</div>
      ${it.pron ? `<div class="pron">[${esc(it.pron)}]</div>` : ''}
      <div class="row"><span class="tx">${isLife(it.ko) ? '<span class="badge life">🏠 생활</span>' : ''}🇰🇷 ${esc(kos(it.ko))}</span>${btn(L, 'ko', kos(it.ko), 1)}</div>
      <div class="row"><span class="tx">🇬🇧 ${esc(it.en)}</span>${btn(L, 'en', it.en, 1)}</div>
      <div class="ex"><div class="row"><span class="tx">${esc(it.ex)}</span>${btn(L, 'vi', it.ex)}</div>
      <div class="row"><span class="tx tr">${esc(it.ex_ko)}</span>${btn(L, 'ko', it.ex_ko, 1)}</div>
      ${it.ex_en ? `<div class="row"><span class="tx tr">🇬🇧 ${esc(it.ex_en)}</span>${btn(L, 'en', it.ex_en, 1)}</div>` : ''}</div>
    </div></div></div>`).join('');
  const viEx = L.vi.example.map(ln => `
    <div class="dlg"><div class="who">${esc(ln.who || '')}</div>
    <div class="row"><span class="tx">${esc(ln.text)}</span>${btn(L, 'vi', ln.text)}</div>
    <div class="row"><span class="tx tr">${esc(ln.ko)}</span>${btn(L, 'ko', ln.ko, 1)}</div>
    ${ln.en ? `<div class="row"><span class="tx tr">🇬🇧 ${esc(ln.en)}</span>${btn(L, 'en', ln.en, 1)}</div>` : ''}</div>`).join('<hr style="border:0;border-top:1px dashed #e3e7ec">');
  const rec = quizRec[L.date] || {};
  const quiz = (L.quiz || []).map((q, i) => `
    <div class="card q" data-qi="${i}"><p>${i + 1}. ${esc(q.q)}</p>
      ${q.opts.map((o, j) => `<button class="opt" data-ok="${j === q.a ? 1 : 0}">${j + 1}) ${esc(o)}</button>`).join('')}</div>`).join('');
  $view.innerHTML = `
    <div class="card lesson-head"><h2>${esc(L.topic)}</h2>
      <div class="muted small">${L.date} (${L.weekday}) · 영어 5 · 베트남어 5</div>
      <button class="big-btn" id="play-all">🎧 전체 듣기 (연속 재생)</button></div>
    <div class="sec-title">① 🇬🇧 영어 표현</div>${en}
    <div class="sec-title">${esc(L.en.example_title || '실전 예시')}</div><div class="card">${enEx}</div>
    <div class="tip">💡 ${esc(L.en.tip)}${L.en.tip_ex ? `<div class="row"><span class="tx"><b>${esc(L.en.tip_ex)}</b></span>${btn(L, 'en', L.en.tip_ex)}</div>` : ''}</div>
    <div class="sec-title">② 🇻🇳 베트남어 표현</div>${vi}
    <div class="sec-title">${esc(L.vi.example_title || '실전 대화')}</div><div class="card">${viEx}</div>
    <div class="tip">💡 ${esc(L.vi.tip)}${L.vi.tip_ex ? `<div class="row"><span class="tx"><b>${esc(L.vi.tip_ex)}</b></span>${btn(L, 'vi', L.vi.tip_ex)}</div>` : ''}</div>
    ${L.vi.tip_en ? `<div class="tip">💡 ${esc(L.vi.tip_en)}${L.vi.tip_en_ex ? `<div class="row"><span class="tx"><b>${esc(L.vi.tip_en_ex)}</b></span>${btn(L, 'en', L.vi.tip_en_ex)}</div>` : ''}</div>` : ''}
    <div class="sec-title">③ ✅ 미니 퀴즈 <span class="muted small" id="qscore">${rec.done ? `지난 결과 ${rec.right}/${rec.total}` : ''}</span></div>${quiz}`;
  document.getElementById('play-all').onclick = () => startPlaylist(L);
  let right = 0, done = 0; const total = (L.quiz || []).length;
  $view.querySelectorAll('.q').forEach(card => card.addEventListener('click', e => {
    const o = e.target.closest('.opt'); if (!o || card.dataset.done) return;
    card.dataset.done = 1; card.querySelectorAll('.opt').forEach(x => x.dataset.ok === '1' && x.classList.add('ok'));
    if (o.dataset.ok === '1') right++; else o.classList.add('no');
    if (++done === total) { quizRec[L.date] = { done: true, right, total }; save(); document.getElementById('qscore').textContent = `결과 ${right}/${total}`; }
  }));
}

/* ---------- 목록 ---------- */
async function renderList() {
  $title.textContent = '레슨 목록';
  const idx = await getIndex();
  $view.innerHTML = idx.length ? idx.map(x => {
    const q = quizRec[x.date];
    const mark = q && q.done ? '✅' : seen[x.date] ? '👀' : '🆕';
    return `<a class="card li" href="#/lesson/${x.date}"><span class="d">${x.date.slice(5).replace('-', '/')}<br><span class="muted small">(${x.weekday})</span></span>
      <span class="tp">${esc(x.topic)}<br><span class="muted small">${esc(x.en.slice(0, 2).join(' · '))} …</span></span><span class="ck">${mark}</span></a>`;
  }).join('') + `<p class="muted small center">🆕 새 레슨 · 👀 열어봄 · ✅ 퀴즈 완료</p>` : '<p class="muted center">아직 레슨이 없습니다.</p>';
}

/* ---------- 복습 카드 ---------- */
let rv = { lang: 'all', only: 'unknown', deck: [], i: 0, flip: false };
async function allItems() {
  const idx = await getIndex(); const out = [];
  for (const x of idx) {
    const L = await getLesson(x.date);
    L.en.items.forEach(it => out.push({ L, lang: 'en', expr: it.expr, say: it.say, ko: it.ko, ex: it.ex, ex_ko: it.ex_ko }));
    L.vi.items.forEach(it => out.push({ L, lang: 'vi', expr: it.expr, say: it.expr, pron: it.pron, ko: it.ko, en: it.en, ex: it.ex, ex_ko: it.ex_ko }));
  }
  return out;
}
async function renderReview(reshuffle = true) {
  $title.textContent = '복습 카드';
  if (reshuffle) {
    $view.innerHTML = '<p class="muted center">카드 준비 중…</p>';
    let items = await allItems();
    if (rv.lang !== 'all') items = items.filter(c => c.lang === rv.lang);
    if (rv.only === 'unknown') items = items.filter(c => !known[starKey(c.lang, c.expr)]);
    for (let i = items.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [items[i], items[j]] = [items[j], items[i]]; }
    rv.deck = items; rv.i = 0; rv.flip = false;
  }
  const seg = (name, val, label) => `<button data-${name}="${val}" class="${rv[name] === val ? 'on' : ''}">${label}</button>`;
  const c = rv.deck[rv.i];
  const body = !c ? `<div class="card center"><p>${rv.deck.length ? '🎉 이번 카드를 다 봤어요!' : '복습할 카드가 없어요.'}</p><button class="big-btn" id="again">다시 섞기</button></div>` : `
    <div class="muted small center">${rv.i + 1} / ${rv.deck.length} · ${c.lang === 'en' ? '🇬🇧 영어' : '🇻🇳 베트남어'} · ${c.L.date.slice(5).replace('-', '/')}</div>
    <div class="card flash" id="flash">
      <div class="t">${esc(c.expr)}</div>${c.pron ? `<div class="pron">[${esc(c.pron)}]</div>` : ''}
      <div>${btn(c.L, c.lang, c.say)}</div>
      ${rv.flip ? `<div class="back"><div><b>🇰🇷 ${esc(kos(c.ko))}</b></div>${c.en ? `<div class="tr">🇬🇧 ${esc(c.en)}</div>` : ''}
        <div class="ex"><div class="row" style="justify-content:center"><span>${esc(c.ex)}</span>${btn(c.L, c.lang, c.ex, 1)}</div><div class="tr">${esc(c.ex_ko)}</div></div></div>`
      : '<div class="muted small" style="margin-top:12px">카드를 누르면 뜻이 보여요</div>'}
    </div>
    <div class="two"><button class="big-btn sub" id="dont">🤔 아직 몰라요</button><button class="big-btn" id="know">⭐ 외웠어요</button></div>`;
  $view.innerHTML = `<div class="seg">${seg('lang', 'all', '전체')}${seg('lang', 'en', '🇬🇧 영어')}${seg('lang', 'vi', '🇻🇳 베트남어')}</div>
    <div class="seg">${seg('only', 'unknown', '아직 모르는 것만')}${seg('only', 'all', '모든 표현')}</div>${body}`;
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
  $title.textContent = '내 기록';
  const idx = await getIndex();
  const total = idx.length * 10, nKnown = Object.keys(known).length;
  const qs = Object.values(quizRec).filter(q => q.done);
  const right = qs.reduce((a, q) => a + q.right, 0), all = qs.reduce((a, q) => a + q.total, 0);
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  $view.innerHTML = `
    <div class="stat"><div><b>${Object.keys(seen).length}</b><span class="small muted">본 레슨 / ${idx.length}</span></div>
      <div><b>${nKnown}</b><span class="small muted">외운 표현 / ${total}</span></div>
      <div><b>${all ? Math.round(right / all * 100) : 0}%</b><span class="small muted">퀴즈 정답률</span></div></div>
    ${installed ? '' : `<div class="card"><b>📲 홈 화면에 추가하기</b><p class="small">${ios
      ? 'Safari 아래쪽 <b>공유 버튼(□↑)</b> → <b>홈 화면에 추가</b>를 누르면 앱처럼 쓸 수 있어요.'
      : 'Chrome 오른쪽 위 <b>⋮ 메뉴</b> → <b>앱 설치</b> 또는 <b>홈 화면에 추가</b>를 누르면 앱처럼 쓸 수 있어요.'}</p></div>`}
    <div class="card small muted">학습 기록은 이 휴대폰에만 저장됩니다. 매일 오전 8시쯤 새 레슨이 올라옵니다.</div>
    <button class="big-btn sub" id="reset">기록 초기화</button>`;
  document.getElementById('reset').onclick = () => {
    if (!confirm('외운 표현·퀴즈 기록을 모두 지울까요?')) return;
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
    else { const idx = await getIndex(); if (idx.length) renderLesson(await getLesson(idx[0].date)); else $view.innerHTML = '<p class="muted center">아직 레슨이 없습니다.</p>'; }
  } catch (err) {
    if (err.message === 'NOT_YET') {
      $view.innerHTML = `<div class="card center"><p>이 레슨은 아직 앱에 올라오는 중이에요.<br>1~2분 뒤에 다시 열어 주세요.</p><a class="big-btn sub" href="#/list" style="text-decoration:none">📅 레슨 목록 보기</a></div>`;
      return;
    }
    $view.innerHTML = `<div class="card center"><p>불러오지 못했어요. 인터넷 연결을 확인해 주세요.</p><p class="muted small">${esc(err.message)}</p></div>`;
  }
}
addEventListener('hashchange', route);
route();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

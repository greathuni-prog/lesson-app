// 오프라인 지원: 앱 화면은 미리 저장, 레슨 목록은 항상 최신(네트워크 우선), 레슨·음성은 한 번 열면 저장.
const VERSION = '2026-12-16';
const SHELL = 'shell-' + VERSION;
const DATA = 'data-v1';
const SHELL_FILES = ['./', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(k => k.startsWith('shell-') && k !== SHELL).map(k => caches.delete(k))
  )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const p = url.pathname;
  if (p.endsWith('/data/index.json')) {           // 네트워크 우선
    e.respondWith(fetch(e.request).then(r => {
      const copy = r.clone(); caches.open(DATA).then(c => c.put(e.request, copy)); return r;
    }).catch(() => caches.match(e.request)));
    return;
  }
  if (p.includes('/data/lessons/') || p.includes('/audio/')) {   // 저장본 우선
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(DATA).then(c => c.put(e.request, copy)); }
      return r;
    })));
    return;
  }
  e.respondWith(fetch(e.request).then(r => {             // 앱 화면: 네트워크 우선, 오프라인이면 저장본
    const copy = r.clone(); caches.open(SHELL).then(c => c.put(e.request, copy)); return r;
  }).catch(() => caches.match(e.request).then(hit => hit || caches.match('index.html'))));
});

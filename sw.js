/* 리리 보카 (RIRI VOCAB) 웹앱 서비스 워커 — 홈 화면 앱처럼 오프라인에서도 열린다.
   파일을 고칠 때는 CACHE 이름의 v 숫자를 올려 주세요. */
const CACHE = 'recall-vocab-web-v51';
const ASSETS = [
  './',
  'index.html',
  'teacher.html',
  'teacher.css',
  'teacher.js',
  'styles.css?v=51',
  'app.js?v=51',
  'leaderboard.js',
  'words_extra.js',
  'words_idioms.js',
  'words_essential.js',
  'words_advanced.js',
  'ex2.js',
  'en2.js',
  'silver-heart.jpg',
  'riri-icon.png',
  'fonts/Galmuri11.woff2',
  'manifest.json?v=4',
  'icons/icon-192.png?v=4',
  'icons/icon-512.png?v=4',
  'icons/icon-maskable-512.png?v=4',
  'icons/apple-touch-icon.png?v=4'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  /* 화면 이동은 네트워크 우선, 끊기면 캐시된 앱을 보여 준다.
     teacher.html 처럼 index 가 아닌 화면은 그 화면의 캐시로 되돌린다
     (예전에는 어떤 화면이든 index.html 칸에 덮어써 학생 앱 캐시를 망칠 수 있었다). */
  if (req.mode === 'navigate') {
    const url = new URL(req.url);
    const isHome = url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');
    const key = isHome ? 'index.html' : req;
    const fallback = isHome
      ? caches.match('index.html').then(hit => hit || caches.match('./'))
      : caches.match(req);
    event.respondWith(
      fetch(req)
        .then(res => {
          const copy = res.clone();
          caches.open(CACHE).then(cache => cache.put(key, copy)).catch(() => {});
          return res;
        })
        .catch(() => fallback)
    );
    return;
  }

  /* 나머지 파일은 캐시 우선(빠른 로딩), 없으면 받아서 저장. */
  /* 나머지 파일은 캐시 우선(빠른 로딩), 없으면 받아서 저장. */
  event.respondWith(
    caches.match(req).then(hit => {
      if (hit) return hit;
      return fetch(req).then(res => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then(cache => cache.put(req, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});

/* ⏰ 완료 전까지 1시간 알림 — 알림을 누르면 앱을 열고 이미 열려 있으면 그 화면으로 데려온다. */
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const home = new URL('./', self.location.href).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      for (const c of list) {
        if (!('focus' in c)) continue;
        return c.focus().then(() => {
          if (typeof c.navigate === 'function' && c.url !== home) {
            return c.navigate(home).catch(() => {});
          }
        }).catch(() => {});
      }
      if (self.clients.openWindow) return self.clients.openWindow(home);
    })
  );
});

'use strict';
// 把 app 的檔案存進手機，沒有網路時也能打開。便當紀錄不在這裡，而是在 IndexedDB。
// VERSION 由 tools/stamp.js 依照檔案內容產生，不要手動修改。
const VERSION = 'd403230ea641';
const PREFIX = 'boxed-lunch-files-';
const CACHE = PREFIX + VERSION;
const FILES = ['./', 'index.html', 'style.css', 'core.js', 'store.js', 'icons.js', 'ui.js', 'manifest.webmanifest',
  'icon-192.png', 'icon-512.png'];

self.addEventListener('install', (event) => {
  // 全部檔案都下載成功才算安裝完成，不會新舊混用。
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  // 只刪除這個 app 的舊檔案。同網域的其他專案不受影響。
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith(PREFIX) && name !== CACHE).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

// 使用者按下「更新」後，才換成新版。
self.addEventListener('message', (event) => {
  if (event.data === 'update') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = await cache.match(request.mode === 'navigate' ? './' : request, { ignoreSearch: true });
    return saved ?? fetch(request);
  })());
});

/* BCHESS_BUILD_VERSION: 2026-11-07-supabase */
importScripts('./release.js');
const CACHE_NAME = 'b-chess-shell-' + self.BCHESS_RELEASE.version;
const APP_SHELL = [
  './influencer/chessboard-1.0.0.min.js','./influencer/board.js','./admin-layout.css','./influencer/visibility.js','./influencer/board.jpg','./influencer/effects.js','./influencer/mode.css','./influencer/voice-events.js','./influencer/voice-import.js','./vada/voices.js','./vada/mode.js','./vada/mode.css','./release.js', './engine-loader.js', './engine/stockfish-18-lite-single.js', './engine/stockfish-18-lite-single.wasm', './messages.js', './club-tools.js', './club-tools.css', './icons/vip-badge.png', './', './index.html', './style.css', './ux.css', './ux.js', './config.js', './supabase-compat.js', './script.js', './features.js', './features.css', './updates.css', './next-update.css', './club.css', './connection-quality.js', './next-core.js', './move-badges.js', './theme-manager.js', './tournaments.js', './preferences.js', './puzzles.js', './interaction-update.js', './interaction-update.css', './books_data.js', './pwa.js',
  './manifest.webmanifest', './locations/catalog.json', './syndicate.js', './syndicate.css', './icons/icon-32.png', './icons/icon-180.png', './icons/mask-192.png', './icons/mask-512.png', './icons/icon-192.png', './icons/icon-512.png',
  './pieces/wb.png', './pieces/bp.png', './pieces/wk.png', './pieces/wq.png',
  './pieces/wp.png', './pieces/bn.png', './pieces/wn.png', './pieces/wr.png',
  './pieces/bb.png', './pieces/bk.png', './pieces/bq.png', './pieces/br.png',
  './pieces/club-classic/wk.svg', './pieces/club-classic/wq.svg', './pieces/club-classic/wr.svg', './pieces/club-classic/wb.svg', './pieces/club-classic/wn.svg', './pieces/club-classic/wp.svg', './pieces/club-classic/bk.svg', './pieces/club-classic/bq.svg', './pieces/club-classic/br.svg', './pieces/club-classic/bb.svg', './pieces/club-classic/bn.svg', './pieces/club-classic/bp.svg'
];
self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

// Pages, scripts and styles: network first, so a new deployment shows up on the next load
// without closing/reopening the app. Images: cache first. Offline: cached copy.
function isShellCode(url, request) {
  return request.mode === 'navigate' || /\.(html|js|css|webmanifest)$/.test(url.pathname) || url.pathname.endsWith('/');
}
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.searchParams.has('releaseCheck')) return;
  const saveCopy = response => {
    if (response && response.ok) { const copy = response.clone(); caches.open(CACHE_NAME).then(cache => cache.put(request, copy)); }
    return response;
  };
  // Let the browser handle MP4 range requests for inline playback.
  if (url.pathname.endsWith('/quick-match-loop.mp4')) return;
  if (isShellCode(url, request)) {
    event.respondWith(fetch(request, { cache: 'no-cache' }).then(saveCopy).catch(() =>
      caches.match(request, { ignoreSearch: request.mode === 'navigate' }).then(cached => cached || caches.match('./index.html'))));
    return;
  }
  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(saveCopy).catch(() => caches.match('./index.html'))));
});

// Challenge notifications: tapping opens the app on the challenge (Accept / Decline act directly).
self.addEventListener('notificationclick', event => {
  const data = event.notification.data || {};
  event.notification.close();
  if (data.type === 'bchess-message') { event.waitUntil(clients.openWindow(self.registration.scope)); return; }
  if (data.type !== 'bchess-challenge' || !data.code) return;
  const action = event.action === 'accept' || event.action === 'decline' ? event.action : null;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const client = list.find(c => new URL(c.url).origin === self.location.origin);
    if (client) {
      client.postMessage({ type: 'bchess-challenge', code: data.code, action });
      return client.focus ? client.focus() : undefined;
    }
    const scope = self.registration.scope;
    return self.clients.openWindow(scope + '?challenge=' + encodeURIComponent(data.code) + (action ? '&challengeAction=' + action : ''));
  }));
});

self.addEventListener('push',event=>{
  if(!event.data)return;
  const {title,body,tag}=event.data.json();
  event.waitUntil(self.registration.showNotification(title,{body,tag,icon:new URL('icons/icon-192.png',self.registration.scope).href,data:{type:'bchess-message'}}));
});

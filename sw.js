// Sempre tenta a versão nova do GitHub; só usa a cópia guardada se estiver sem internet.
const CACHE = 'vigilia', SONS = 'vigilia-sons';
const ARQUIVOS = ['./', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS)));
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(registration.scope)) return;
  // músicas e efeitos: o endereço muda quando o arquivo muda (?v=), então a cópia guardada vale sempre
  if (u.pathname.endsWith('.mp3') && u.search) {
    e.respondWith(caches.open(SONS).then(c => c.match(e.request.url).then(g => g || fetch(e.request.url).then(r => {
      if (r.ok && r.status == 200) {
        const copia = r.clone();
        e.waitUntil(c.keys().then(l => Promise.all(l.filter(k => new URL(k.url).pathname == u.pathname).map(k => c.delete(k)))).then(() => c.put(e.request.url, copia)).catch(() => {}));
      }
      return r;
    }))));
    return;
  }
  const chave = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith(
    fetch(e.request.url, { cache: 'no-cache' }).then(r => {
      if (r.ok) { const copia = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(chave, copia))); }
      return r;
    }).catch(() => caches.match(chave, { ignoreSearch: true }).then(r => r || Response.error()))
  );
});

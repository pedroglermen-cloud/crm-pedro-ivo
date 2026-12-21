const CACHE_NAME = 'prospeccao-pedro-v9';
const LOCAL_ASSETS = [
  '/app.html',
  '/manifest.json',
  '/icon-512.png'
];
const EXTERNAL_ASSETS = [
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap'
];

// Instala e garante primeiro os arquivos locais essenciais no cache do celular
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(LOCAL_ASSETS);
      // Tenta guardar os externos sem cancelar a instalação se algum falhar
      await Promise.allSettled(
        EXTERNAL_ASSETS.map((url) => cache.add(url))
      );
    })
  );
  self.skipWaiting();
});

// Limpa caches antigos ao atualizar o app
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Estratégia de rede com fallback offline seguro
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  // Não faz cache das chamadas de banco de dados do Supabase
  if (event.request.url.includes('supabase.co')) return;

  // Para abertura do app/navegação: tenta rede, se cair devolve /app.html do cache
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((networkRes) => {
          const clone = networkRes.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put('/app.html', clone));
          return networkRes;
        })
        .catch(() => caches.match('/app.html', { ignoreSearch: true }))
    );
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((networkRes) => {
        const resClone = networkRes.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, resClone));
        return networkRes;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true }))
  );
});

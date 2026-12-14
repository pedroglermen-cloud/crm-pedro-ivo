const CACHE_NAME = 'prospeccao-pedro-v1';
const ASSETS_TO_CACHE = [
  '/app.html',
  '/manifest.json',
  '/Logo Corporativo CRM Pedro Ivo.jpeg',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800;900&display=swap'
];

// Instala e guarda os arquivos essenciais no cache do celular
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS_TO_CACHE))
  );
  self.skipWaiting();
});

// Limpa caches antigos se você atualizar o app no futuro
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Tenta buscar na internet; se estiver sem sinal, abre direto da memória do celular
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  // Não faz cache das chamadas de banco de dados do Supabase
  if (event.request.url.includes('supabase.co')) return;

  event.respondWith(
    fetch(event.request)
      .then((networkRes) => {
        const resClone = networkRes.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, resClone));
        return networkRes;
      })
      .catch(() => caches.match(event.request))
  );
});

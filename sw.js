/**
 * Service Worker Offline-First — NEXUS GYM (v2.1)
 * Mantém o aplicativo 100% acessível na academia mesmo sem sinal e ignora
 * chamadas do Google Apps Script para não interferir na sincronização do Drive
 * nem na Ponte Automática com o NEXUS HUD.
 */
const CACHE_NAME = 'nexus-gym-cache-v2';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg'
];
const OPTIONAL_ICON_ASSETS = [
  './icon-512.png',
  './icon-192.png'
];

// Instalação: pré-carrega os arquivos essenciais e os ícones em alta resolução
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(async (cache) => {
        await cache.addAll(CORE_ASSETS);
        await Promise.all(
          OPTIONAL_ICON_ASSETS.map((asset) => cache.add(asset).catch(() => null))
        );
      })
      .then(() => self.skipWaiting())
  );
});

// Ativação: remove versões antigas do cache (ex: v1) para aplicar ícones e app atualizados
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

// Interceptação de requisições
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Nunca intercepta/cacheia chamadas da API do Google Apps Script (GYM ou Ponte HUD)
  if (url.hostname.includes('script.google.com') || url.hostname.includes('script.googleusercontent.com')) {
    return;
  }

  // Arquivos do próprio app: Network-First com fallback para cache offline
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
    );
    return;
  }

  // Recursos externos (ex.: Google Fonts): Cache-First com atualização em segundo plano
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req).then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      }).catch(() => cached);
      return cached || networkFetch;
    })
  );
});
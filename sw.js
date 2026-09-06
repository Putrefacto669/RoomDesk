// ============================================================
// RoomDesk — Service Worker
// Versión: 1.0.0
// Ubica este archivo en la RAÍZ del repo (mismo nivel que /Dashboard y /Login)
// ============================================================

const CACHE_NAME = 'roomdesk-v4';

// Archivos estáticos que se cachean en la instalación
const STATIC_ASSETS = [
  '/Dashboard/dashboard.html',
  '/Dashboard/dashboardstyle.css',
  '/Dashboard/script.js',
  '/Dashboard/db-offline.js',
  '/Login/index.html',
  '/Login/style.css',
  '/Login/main.js',
  // CDN externos necesarios para funcionar offline
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',
  'https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js',
  // jsPDF se usa como fallback para generar reportes sin conexión
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'
];

// ============================================================
// INSTALL — cachea todos los assets estáticos
// ============================================================
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        // addAll falla si un recurso falla → usamos add individual con try/catch
        return Promise.allSettled(
          STATIC_ASSETS.map(url =>
            cache.add(url).catch(err =>
              console.warn('[SW] No se pudo cachear:', url, err.message)
            )
          )
        );
      })
      .then(() => {
        console.log('[SW] Instalado y assets cacheados');
        return self.skipWaiting(); // activa el SW inmediatamente sin esperar recarga
      })
  );
});

// ============================================================
// ACTIVATE — limpia caches de versiones anteriores
// ============================================================
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys =>
        Promise.all(
          keys
            .filter(key => key !== CACHE_NAME)
            .map(key => {
              console.log('[SW] Eliminando caché vieja:', key);
              return caches.delete(key);
            })
        )
      )
      .then(() => {
        console.log('[SW] Activado — controlando todas las pestañas');
        return self.clients.claim(); // toma control inmediato de todas las páginas abiertas
      })
  );
});

// ============================================================
// FETCH — estrategia por tipo de recurso
// ============================================================
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  // 0. Las mutaciones (POST/PUT/DELETE: guardar datos, SUBIR FOTOS, generar
  //    reportes) NO se interceptan: el navegador las envía directo a la red.
  //    Reenviar el body (p. ej. un archivo) a través del SW tiene bugs en
  //    Chrome que rompen las subidas ("Failed to fetch" / 503).
  if (event.request.method !== 'GET') {
    return;
  }

  // 1. NUNCA interceptar Supabase (datos y subida de fotos) ni el servidor
  //    de reportes (Render): van SIEMPRE directos a la red. Reenviarlos por
  //    el SW provocó subidas rotas (errores RLS / "Failed to fetch").
  //    Los CDN (GSAP, jsPDF, supabase-js) ya se precachean en STATIC_ASSETS,
  //    así que tampoco hace falta interceptarlos.
  if (url.hostname.includes('supabase.co') ||
      url.hostname.includes('onrender.com') ||
      url.hostname.includes('cdnjs.cloudflare.com') ||
      url.hostname.includes('jsdelivr.net') ||
      url.hostname.includes('googleapis.com') ||
      url.hostname.includes('gstatic.com')) {
    return;
  }

  // 3. Nuestros archivos + CDN → Network-first, caché como fallback
  event.respondWith(
    fetch(event.request)
      .then(response => {
        // Solo cacheamos respuestas exitosas
        if (response.ok && event.request.method === 'GET') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() => {
        // Sin red → servimos desde caché
        return caches.match(event.request).then(cached => {
          if (cached) {
            console.log('[SW] Sirviendo desde caché:', url.pathname);
            return cached;
          }
          // Si tampoco hay caché, devolvemos página de error offline
          if (event.request.destination === 'document') {
            return caches.match('/Dashboard/dashboard.html');
          }
          return new Response('Recurso no disponible offline', { status: 503 });
        });
      })
  );
});

// ============================================================
// MESSAGE — recibe mensajes del cliente (para forzar actualización)
// ============================================================
self.addEventListener('message', event => {
  if (event.data === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

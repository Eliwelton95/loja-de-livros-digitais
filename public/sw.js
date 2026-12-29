/* LOJA DE LIVROS DIGITAIS — service worker do PWA.
   Regra de ouro: atualização NUNCA pode travar o cliente no esqueleto.
   - VERSION muda a cada build (o vite.config.js troca __BUILD_VERSION__
     por um hash dos arquivos do deploy). Deploy novo = sw.js novo =
     o navegador instala, assume na hora (skipWaiting + clients.claim)
     e apaga TODOS os caches da versão anterior.
   - Navegação (HTML): rede primeiro, sempre buscando a versão nova
     (cache: 'no-store'), com o HTML guardado só como reserva offline.
   - JS/CSS com hash do Vite: cache primeiro (são imutáveis), MAS só
     entra no cache resposta com o tipo certo. Se o asset não existe
     mais no deploy novo, o servidor devolve o index.html (fallback da
     SPA) com status 200 — esse HTML NUNCA pode ser guardado nem servido
     como se fosse JS/CSS, senão o módulo não executa e a loja fica
     presa no esqueleto cinza para sempre. Nesse caso devolvemos erro
     e a página se recupera recarregando para a versão nova.
   - Asset fora do cache do SW é buscado com cache: 'reload', ignorando
     o cache HTTP: se ele guardou HTML como CSS/JS "immutable" durante a
     propagação de um deploy, a busca comum devolveria o veneno para
     sempre e a loja montaria sem estilo a cada recarregada.
   - Capas/imagens: cache primeiro com atualização em segundo plano,
     também só com tipo de imagem de verdade.
   - Nunca cacheia /api/, Supabase nem requisições que não sejam GET. */
const VERSION = 'loja-livros-__BUILD_VERSION__';
const SHELL_CACHE = `${VERSION}-shell`;
const ASSET_CACHE = `${VERSION}-assets`;
const IMAGE_CACHE = `${VERSION}-images`;
const CURRENT_CACHES = [SHELL_CACHE, ASSET_CACHE, IMAGE_CACHE];
const SHELL = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/logo-appfacil-livros.png',
  '/logo-appfacil-livros-clara.png',
  '/capa-fallback.jpg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      // cache: 'reload' = busca fresco na rede, nunca o shell velho do
      // cache HTTP. Um arquivo que falhar não impede os outros nem a
      // ativação imediata da versão nova.
      await Promise.allSettled(
        SHELL.map((url) => cache.add(new Request(url, { cache: 'reload' })))
      );
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => !CURRENT_CACHES.includes(k)).map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

const isPrivateOrApi = (url) =>
  url.pathname.startsWith('/api/') ||
  url.hostname.endsWith('.supabase.co');

const contentType = (response) =>
  (response?.headers.get('content-type') || '').toLowerCase();

const isHtml = (response) => contentType(response).includes('text/html');

// Tipo esperado por caminho: é o que impede o HTML do fallback da SPA
// (status 200!) de ser servido/guardado como JS, CSS ou imagem.
function tipoEsperadoOk(url, response) {
  if (!response || !response.ok) return false;
  const tipo = contentType(response);
  if (url.pathname.endsWith('.js') || url.pathname.endsWith('.mjs')) {
    return tipo.includes('javascript') || tipo.includes('ecmascript');
  }
  if (url.pathname.endsWith('.css')) return tipo.includes('text/css');
  if (/\.(?:woff2?|ttf|otf)$/i.test(url.pathname)) {
    return tipo.includes('font') || tipo.includes('octet-stream');
  }
  if (/\.(?:png|jpg|jpeg|webp|svg|ico|gif|avif)$/i.test(url.pathname)) {
    return tipo.startsWith('image/');
  }
  if (url.pathname.endsWith('.webmanifest') || url.pathname.endsWith('.json')) {
    return tipo.includes('json') || tipo.includes('manifest');
  }
  return !isHtml(response);
}

async function networkFirstHtml(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    // HTML sempre fresco: sem isto o cache HTTP pode entregar o
    // index.html velho, que pede assets que já não existem no deploy.
    const response = await fetch(request.url, {
      cache: 'no-store',
      credentials: 'same-origin',
      headers: { accept: 'text/html' },
    });
    if (response && response.ok && isHtml(response)) {
      cache.put('/index.html', response.clone()).catch(() => {});
      return response;
    }
    throw new Error('resposta de navegação inválida');
  } catch {
    const cached = (await cache.match('/index.html')) || (await cache.match('/'));
    if (cached) return cached;
    // Sem rede e sem reserva: mensagem honesta com botão de recarregar,
    // nunca o esqueleto eterno.
    return new Response(
      '<!doctype html><html lang="pt-BR"><meta charset="utf-8">' +
        '<meta name="viewport" content="width=device-width, initial-scale=1">' +
        '<title>LOJA DE LIVROS DIGITAIS</title>' +
        '<body style="font-family:system-ui,sans-serif;text-align:center;padding:48px 20px">' +
        '<h1>Sem conexão agora</h1><p>Confira a internet e toque para tentar de novo.</p>' +
        '<button onclick="location.reload()" style="font-size:18px;padding:14px 28px;border-radius:12px;border:0;background:#0a4db8;color:#fff">Recarregar a loja</button>',
      { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } }
    );
  }
}

async function buscarFresco(request) {
  // cache: 'reload' ignora o cache HTTP e ainda atualiza a entrada dele.
  // Sem isto, um asset envenenado no cache HTTP (HTML do fallback guardado
  // como CSS/JS "immutable" durante a propagação de um deploy) era servido
  // para sempre: a validação recusava, devolvia 503 e a loja montava SEM
  // ESTILO a cada recarregada, sem nunca se recuperar.
  try {
    return await fetch(request.url, { cache: 'reload', credentials: 'same-origin' });
  } catch {
    // Sem rede: tenta o cache HTTP como última reserva (offline).
    return fetch(request);
  }
}

async function cacheFirstValidado(request, cacheName) {
  const url = new URL(request.url);
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached && tipoEsperadoOk(url, cached)) {
    // Atualiza em segundo plano (capas/logo podem trocar de arquivo);
    // para asset com hash o conteúdo é o mesmo, então é inofensivo.
    fetch(request.url, { cache: 'no-cache', credentials: 'same-origin' })
      .then((response) => {
        if (tipoEsperadoOk(url, response)) cache.put(request, response.clone());
      })
      .catch(() => {});
    return cached;
  }
  if (cached) await cache.delete(request); // cache envenenado: joga fora
  let response;
  try {
    response = await buscarFresco(request);
  } catch {
    return new Response('sem rede', {
      status: 503,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  }
  if (!tipoEsperadoOk(url, response)) {
    // Asset sumiu no deploy novo e o servidor devolveu HTML (ou erro):
    // NÃO serve nem guarda. O erro faz a página recarregar uma vez
    // para a versão nova (vigia no index.html / main.jsx).
    return new Response('asset desatualizado', {
      status: 503,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  }
  cache.put(request, response.clone()).catch(() => {});
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (isPrivateOrApi(url)) return; // pagamento/dados: sempre rede, sem cache
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstHtml(request));
    return;
  }
  if (url.pathname.startsWith('/capas/') || url.pathname.startsWith('/contracapas/') ||
      url.pathname.startsWith('/categorias/') ||
      /\.(?:png|jpg|jpeg|webp|svg|ico|gif|avif)$/i.test(url.pathname)) {
    event.respondWith(cacheFirstValidado(request, IMAGE_CACHE));
    return;
  }
  if (url.pathname.startsWith('/assets/') || /\.(?:js|mjs|css|woff2?|ttf|otf)$/i.test(url.pathname)) {
    event.respondWith(cacheFirstValidado(request, ASSET_CACHE));
    return;
  }
  if (url.pathname === '/manifest.webmanifest') {
    event.respondWith(cacheFirstValidado(request, SHELL_CACHE));
  }
});

// Lembrete de leitura (Web Push opt-in): abre direto no livro, onde parou.
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data?.text() }; }
  const title = data.title || 'Seu livro está te esperando 📖';
  event.waitUntil(self.registration.showNotification(title, {
    body: data.body || 'Continue de onde parou na sua biblioteca.',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: data.tag || 'lembrete-leitura',
    renotify: false,
    data: { url: data.url || '/minha-biblioteca' },
    actions: [{ action: 'ler', title: 'Continuar lendo' }, { action: 'depois', title: 'Depois' }],
  }));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action === 'depois') return;
  const url = event.notification.data?.url || '/minha-biblioteca';
  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const client of list) {
      if ('focus' in client) { client.navigate?.(url); return client.focus(); }
    }
    return clients.openWindow(url);
  }));
});

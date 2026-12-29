/* Regressão do esqueleto eterno (2026-12-29): após deploy novo, o HTML
   velho pedia asset com hash que não existe mais; o fallback da SPA
   devolvia index.html com 200 e o service worker guardava esse HTML
   como se fosse JS — o módulo nunca executava. Este teste simula o
   service worker de verdade (vm + mocks) e trava as proteções. */
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert';

const raiz = new URL('../', import.meta.url);
const ler = (p) => fs.readFileSync(new URL(p, raiz), 'utf8');
const swFonte = ler('public/sw.js');
const indexHtml = ler('index.html');
const mainJsx = ler('src/main.jsx');
const headers = ler('public/_headers');
const viteConfig = ler('vite.config.js');
const stylesCss = ler('src/styles.css');

// --- proteções estáticas ---
assert.ok(swFonte.includes('__BUILD_VERSION__'), 'sw.js precisa do marcador de versão do build');
assert.ok(viteConfig.includes('__BUILD_VERSION__'), 'vite precisa trocar a versão do sw a cada build');
assert.ok(swFonte.includes("cache: 'no-store'"), 'navegação precisa buscar HTML fresco');
assert.ok(swFonte.includes('skipWaiting') && swFonte.includes('clients.claim'), 'SW novo assume na hora');
assert.ok(indexHtml.includes('boot-skeleton') && indexHtml.includes('loja-boot-recovery-at'),
  'index.html precisa do vigia anti-esqueleto');
assert.ok(indexHtml.includes('--loja-estilo-ok') && indexHtml.includes('loja-style-recovery-at'),
  'index.html precisa do vigia anti-sem-estilo (JS monta, CSS estragado)');
assert.ok(indexHtml.includes('data-loja-estilo-recuperado'),
  'vigia precisa injetar o CSS fresco quando o cache HTTP está envenenado');
assert.ok(stylesCss.includes('--loja-estilo-ok:1'),
  'styles.css precisa do marcador que o vigia confere');
assert.ok(swFonte.includes("cache: 'reload'"),
  'asset fora do cache do SW precisa ignorar o cache HTTP envenenado');
assert.ok(mainJsx.includes("updateViaCache: 'none'"), 'sw.js sempre conferido na rede');
assert.ok(mainJsx.includes('vite:preloadError'), 'chunk que sumiu recarrega uma vez');
assert.ok(/\/index\.html\n\s+Cache-Control: no-cache/.test(headers), 'HTML com no-cache no _headers');
assert.ok(/\/assets\/\*\n\s+Cache-Control: public, max-age=31536000, immutable/.test(headers),
  'assets com hash em cache longo');
assert.ok(/\/sw\.js\n\s+Cache-Control: no-cache/.test(headers), 'sw.js com no-cache');

// --- simulação do service worker ---
function montarSW(fetchImpl, cachesPreexistentes = {}) {
  const listeners = {};
  const stores = new Map();
  for (const [nome, entradas] of Object.entries(cachesPreexistentes)) {
    stores.set(nome, new Map(Object.entries(entradas)));
  }
  const caches = {
    async open(nome) {
      if (!stores.has(nome)) stores.set(nome, new Map());
      const m = stores.get(nome);
      const chave = (req) => (typeof req === 'string' ? new URL(req, 'https://loja.test').href : req.url);
      return {
        async match(req) { const r = m.get(chave(req)); return r ? r.clone() : undefined; },
        async put(req, res) { m.set(chave(req), res.clone()); },
        async add(req) { m.set(chave(req), new Response('<html>shell</html>', { headers: { 'content-type': 'text/html' } })); },
        async delete(req) { return m.delete(chave(req)); },
      };
    },
    async keys() { return [...stores.keys()]; },
    async delete(nome) { return stores.delete(nome); },
  };
  const self = {
    location: new URL('https://loja.test/'),
    addEventListener: (t, f) => { listeners[t] = f; },
    skipWaiting: async () => {},
    clients: { claim: async () => {}, matchAll: async () => [] },
    registration: { showNotification: async () => {} },
  };
  const ctx = vm.createContext({
    self, caches, fetch: (...a) => fetchImpl(...a),
    URL, Response, Request, console, setTimeout, clearTimeout, AbortController,
  });
  vm.runInContext(swFonte.replaceAll('__BUILD_VERSION__', 'vTESTE'), ctx);
  async function fetchViaSW(url, mode = 'cors') {
    let resultado;
    const req = new Request(url, { method: 'GET' });
    Object.defineProperty(req, 'mode', { value: mode });
    listeners.fetch({ request: req, respondWith(p) { resultado = Promise.resolve(p); }, waitUntil() {} });
    return resultado;
  }
  async function disparar(tipo) {
    let espera;
    listeners[tipo]({ waitUntil(p) { espera = Promise.resolve(p); } });
    await espera;
  }
  return { fetchViaSW, disparar, stores };
}

const htmlLoja = () => new Response('<!doctype html><html>LOJA NOVA</html>',
  { status: 200, headers: { 'content-type': 'text/html' } });

// 1) Asset antigo sumiu: servidor devolve HTML 200 (fallback SPA).
//    O SW NÃO pode servir nem guardar esse HTML como JS.
{
  const { fetchViaSW, stores } = montarSW(async () => htmlLoja());
  const r = await fetchViaSW('https://loja.test/assets/index-ANTIGO.js');
  assert.equal(r.status, 503, 'asset desatualizado deve virar erro, não HTML 200');
  const guardados = [...stores.values()].flatMap((m) => [...m.keys()]);
  assert.ok(!guardados.some((k) => k.includes('index-ANTIGO')),
    'HTML do fallback nunca entra no cache de assets');
}

// 2) Cache já envenenado pela versão antiga: entrada HTML como JS é
//    jogada fora e o JS de verdade é buscado.
{
  const envenenado = {
    'loja-livros-vTESTE-assets': {
      'https://loja.test/assets/index-NOVO.js': htmlLoja(),
    },
  };
  const { fetchViaSW } = montarSW(
    async () => new Response('console.log("js de verdade")',
      { status: 200, headers: { 'content-type': 'text/javascript' } }),
    envenenado
  );
  const r = await fetchViaSW('https://loja.test/assets/index-NOVO.js');
  assert.equal(r.status, 200);
  assert.ok((r.headers.get('content-type') || '').includes('javascript'));
  assert.ok((await r.text()).includes('js de verdade'));
}

// 3) Navegação busca HTML fresco (no-store) e guarda como reserva.
{
  let opcoesVistas;
  const { fetchViaSW, stores } = montarSW(async (_url, opcoes) => {
    opcoesVistas = opcoes;
    return htmlLoja();
  });
  const r = await fetchViaSW('https://loja.test/', 'navigate');
  assert.equal(r.status, 200);
  assert.equal(opcoesVistas?.cache, 'no-store', 'HTML da navegação sempre fresco');
  const shell = stores.get('loja-livros-vTESTE-shell');
  assert.ok(shell && [...shell.keys()].some((k) => k.endsWith('/index.html')),
    'HTML novo vira reserva offline');
}

// 4) Sem rede: navegação cai para a reserva; sem reserva, mensagem
//    honesta com botão — nunca esqueleto eterno.
{
  const comReserva = montarSW(async () => { throw new Error('offline'); }, {
    'loja-livros-vTESTE-shell': { 'https://loja.test/index.html': htmlLoja() },
  });
  const r1 = await comReserva.fetchViaSW('https://loja.test/livro/1', 'navigate');
  assert.equal(r1.status, 200, 'offline usa o HTML guardado');

  const semReserva = montarSW(async () => { throw new Error('offline'); });
  const r2 = await semReserva.fetchViaSW('https://loja.test/', 'navigate');
  assert.equal(r2.status, 503);
  assert.ok((await r2.text()).includes('Recarregar a loja'));
}

// 5) Ativação apaga TODOS os caches das versões anteriores.
{
  const { disparar, stores } = montarSW(async () => htmlLoja(), {
    'loja-livros-v20261224-bundle-sem-corte-assets': {},
    'loja-livros-v20261224-bundle-sem-corte-shell': {},
    'loja-livros-vTESTE-assets': {},
  });
  await disparar('activate');
  assert.deepEqual([...stores.keys()], ['loja-livros-vTESTE-assets'],
    'caches antigos são apagados na ativação');
}

// 6) Capa que vira HTML (arquivo sumiu) também não envenena o cache.
{
  const { fetchViaSW, stores } = montarSW(async () => htmlLoja());
  const r = await fetchViaSW('https://loja.test/capas/99-sumiu.jpg');
  assert.equal(r.status, 503);
  const guardados = [...stores.values()].flatMap((m) => [...m.keys()]);
  assert.ok(!guardados.some((k) => k.includes('99-sumiu')));
}

// 7) Rodada 2 (2026-12-29): CSS envenenado no cache HTTP. A busca comum
//    devolveria o HTML guardado como CSS "immutable" para sempre e a loja
//    montava SEM ESTILO. O SW precisa buscar com cache:'reload' (ignora o
//    cache HTTP) e entregar o CSS de verdade.
{
  const opcoesVistas = [];
  const { fetchViaSW, stores } = montarSW(async (_url, opcoes) => {
    opcoesVistas.push(opcoes);
    if (opcoes?.cache === 'reload') {
      return new Response(':root{--loja-estilo-ok:1}',
        { status: 200, headers: { 'content-type': 'text/css' } });
    }
    return htmlLoja(); // cache HTTP envenenado
  });
  const r = await fetchViaSW('https://loja.test/assets/index-NOVO.css');
  assert.equal(r.status, 200, 'CSS de verdade precisa chegar');
  assert.ok((r.headers.get('content-type') || '').includes('text/css'));
  assert.ok(opcoesVistas.some((o) => o?.cache === 'reload'),
    'asset precisa ser buscado ignorando o cache HTTP');
  const assets = stores.get('loja-livros-vTESTE-assets');
  assert.ok(assets && [...assets.keys()].some((k) => k.endsWith('index-NOVO.css')),
    'CSS certo entra no cache do SW');
}

// 8) CSS que sumiu de verdade (nem buscando fresco existe): 503 e nada
//    guardado — o vigia sem-estilo recarrega para a versão nova.
{
  const { fetchViaSW, stores } = montarSW(async () => htmlLoja());
  const r = await fetchViaSW('https://loja.test/assets/index-SUMIU.css');
  assert.equal(r.status, 503);
  const guardados = [...stores.values()].flatMap((m) => [...m.keys()]);
  assert.ok(!guardados.some((k) => k.includes('index-SUMIU')));
}

console.log('pwa-cache.test.mjs: OK (anti-esqueleto, anti-sem-estilo, cache validado, HTML fresco)');

import { APP_VERSION, APP_VERSION_DATE } from '../../src/version.js';

// Saúde pública da loja: sem segredo, só versão e data.
export default function handler(req, res) {
  res.setHeader?.('content-type', 'application/json; charset=utf-8');
  res.setHeader?.('cache-control', 'no-store');
  res.statusCode = 200;
  res.end(JSON.stringify({ ok: true, app: 'loja-de-livros-digitais', version: APP_VERSION, version_date: APP_VERSION_DATE }));
}

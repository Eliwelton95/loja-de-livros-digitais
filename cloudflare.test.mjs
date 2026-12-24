// Testes da adaptação Cloudflare: push WebCrypto (VAPID + aes128gcm),
// adaptador Pages Functions e origem do retorno/webhook.
// Rodar: node cloudflare.test.mjs (também entra no npm test)
import assert from 'node:assert/strict';
import { b64urlToBytes, bytesToB64url, encryptPushPayload, vapidJwt } from './functions/_webpush.js';
import { origin, precoPixCents, aplicarDescontoPix } from './api/_loja-lib.js';
import { onRequest as create } from './functions/api/asaas/create.js';
import { onRequest as check } from './functions/api/asaas/status.js';
import { onRequest as webhook } from './functions/api/public/asaas-webhook.js';
import { onRequest as reminders } from './functions/api/reminders/run.js';
import cronWorker from './worker/cron.js';

const enc = new TextEncoder();
const dec = new TextDecoder();
async function hmac(keyBytes, data) {
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, data));
}
const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};

// 1) Push: cifra no servidor e decifra como o aparelho faria (RFC 8291).
{
  const ua = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const uaPublic = new Uint8Array(await crypto.subtle.exportKey('raw', ua.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const subscription = { endpoint: 'https://push.example.com/abc', keys: { p256dh: bytesToB64url(uaPublic), auth: bytesToB64url(auth) } };
  const body = await encryptPushPayload({ subscription, payload: { title: 'Volte a ler', body: 'Página 15' } });
  const salt = body.slice(0, 16);
  assert.equal(new DataView(body.buffer, body.byteOffset).getUint32(16), 4096);
  const asPublic = body.slice(21, 21 + body[20]);
  const ciphertext = body.slice(21 + body[20]);
  const asKey = await crypto.subtle.importKey('raw', asPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey }, ua.privateKey, 256));
  const prkKey = await hmac(auth, secret);
  const ikm = (await hmac(prkKey, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic, Uint8Array.of(1)))).slice(0, 32);
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(enc.encode('Content-Encoding: aes128gcm\0'), Uint8Array.of(1)))).slice(0, 16);
  const nonce = (await hmac(prk, concat(enc.encode('Content-Encoding: nonce\0'), Uint8Array.of(1)))).slice(0, 12);
  const aesKey = await crypto.subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, ['decrypt']);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, aesKey, ciphertext));
  assert.equal(plain[plain.length - 1], 2, 'delimitador de padding');
  assert.deepEqual(JSON.parse(dec.decode(plain.slice(0, -1))), { title: 'Volte a ler', body: 'Página 15' });
  console.log('push aes128gcm: cifra e decifra OK');
}

// 2) VAPID: JWT ES256 verificável com a chave pública.
{
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const jwt = await vapidJwt({
    endpoint: 'https://fcm.googleapis.com/fcm/send/xyz', subject: 'mailto:contato@appfacil.local',
    publicKey: bytesToB64url(pub), privateKey: jwk.d,
  });
  const [header, payload, signature] = jwt.split('.');
  assert.deepEqual(JSON.parse(dec.decode(b64urlToBytes(header))), { typ: 'JWT', alg: 'ES256' });
  const claims = JSON.parse(dec.decode(b64urlToBytes(payload)));
  assert.equal(claims.aud, 'https://fcm.googleapis.com');
  assert.ok(claims.exp > Date.now() / 1000);
  const valid = await crypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-256' }, pair.publicKey, b64urlToBytes(signature), enc.encode(`${header}.${payload}`),
  );
  assert.ok(valid, 'assinatura VAPID válida');
  console.log('vapid JWT: OK');
}

// 3) Origem: SITE_URL manda; sem ela, pages.dev/vercel.app da requisição.
{
  delete process.env.SITE_URL;
  assert.equal(origin({ url: 'https://loja-de-livros-digitais.pages.dev/api/asaas/create' }), 'https://loja-de-livros-digitais.pages.dev');
  assert.equal(origin({ url: 'https://loja-de-livros-digitais.vercel.app/api/x' }), 'https://loja-de-livros-digitais.vercel.app');
  assert.equal(origin({ url: 'https://appfacil-livros.pages.dev/api/asaas/create' }), 'https://appfacil-livros.pages.dev');
  assert.equal(origin({ url: 'https://serie-appfacil-funil.vercel.app/api/x' }), 'https://serie-appfacil-funil.vercel.app');
  assert.equal(origin({ url: 'https://site-malicioso.example/api/x' }), 'https://loja-de-livros-digitais.pages.dev');
  process.env.SITE_URL = 'https://livros.exemplo.com.br/';
  assert.equal(origin({ url: 'https://appfacil-livros.pages.dev/api/x' }), 'https://livros.exemplo.com.br');
  delete process.env.SITE_URL;
  console.log('origem retorno/webhook: OK');
}

// 4) Rotas Pages Functions (sem rede: validações antes de qualquer chamada).
{
  const env = { SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '', VITE_SUPABASE_URL: '', SITE_URL: '', ASAAS_API_KEY: 'chave-teste', ASAAS_WEBHOOK_TOKEN: '' };
  const call = (fn, path, body) => fn({
    env,
    request: new Request(`https://appfacil-livros.pages.dev${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }),
  });
  let res = await call(create, '/api/asaas/create', { name: 'Teste', email: 'invalido' });
  assert.equal(res.status, 400);
  res = await call(check, '/api/asaas/status', {});
  assert.equal(res.status, 400);
  res = await call(webhook, '/api/public/asaas-webhook', {});
  assert.equal(res.status, 503, 'sem ASAAS_WEBHOOK_TOKEN o webhook não finge receber');
  res = await call(reminders, '/api/reminders/run', {});
  assert.equal(res.status, 503, 'sem Supabase no servidor, lembrete não finge rodar');
  res = await cronWorker.fetch();
  assert.equal(res.status, 200);
  console.log('rotas Cloudflare (asaas create/status/webhook/reminders/cron): OK');
}

// 5) Pix com 5% off calculado no servidor.
{
  assert.equal(precoPixCents(2990), 2841, 'livro R$ 29,90 -> R$ 28,41 no Pix');
  assert.equal(precoPixCents(69700), 66215);
  const cart = aplicarDescontoPix({ price_cents: 5980, items: [{ quantity: 1, price: 2990 }, { quantity: 1, price: 2990 }] });
  assert.equal(cart.price_cents, 5681);
  assert.equal(cart.items.reduce((a, i) => a + i.price, 0), 5681, 'itens somam o total Pix');
  console.log('pix 5% off: OK');
}

console.log('cloudflare.test.mjs: todos os testes passaram');

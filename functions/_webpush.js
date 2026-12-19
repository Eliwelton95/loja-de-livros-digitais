// Web Push no Cloudflare Workers/Pages, só com WebCrypto (sem web-push/Node).
// VAPID (RFC 8292, ES256) + payload aes128gcm (RFC 8291), igual ao que o
// service worker (public/sw.js) já espera receber.
const enc = new TextEncoder();

export function b64urlToBytes(value) {
  const normalized = String(value || '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

export function bytesToB64url(bytes) {
  let binary = '';
  new Uint8Array(bytes).forEach((b) => { binary += String.fromCharCode(b); });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function hmac(keyBytes, data) {
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, data));
}

function concat(...parts) {
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) { out.set(part, offset); offset += part.length; }
  return out;
}

// JWT VAPID assinado com a chave privada (escalar P-256 em base64url).
export async function vapidJwt({ endpoint, subject, publicKey, privateKey, now = Date.now() }) {
  const pub = b64urlToBytes(publicKey);
  if (pub.length !== 65 || pub[0] !== 0x04) throw new Error('VAPID_PUBLIC_KEY inválida');
  const jwk = {
    kty: 'EC', crv: 'P-256',
    x: bytesToB64url(pub.slice(1, 33)),
    y: bytesToB64url(pub.slice(33, 65)),
    d: privateKey,
  };
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const header = bytesToB64url(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const payload = bytesToB64url(enc.encode(JSON.stringify({
    aud: new URL(endpoint).origin,
    exp: Math.floor(now / 1000) + 12 * 60 * 60,
    sub: subject,
  })));
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${header}.${payload}`),
  );
  return `${header}.${payload}.${bytesToB64url(signature)}`;
}

// Corpo aes128gcm: salt(16) | rs(4) | idlen(1) | chave pública efêmera | cifra.
export async function encryptPushPayload({ subscription, payload }) {
  const uaPublic = b64urlToBytes(subscription.keys.p256dh);
  const authSecret = b64urlToBytes(subscription.keys.auth);
  const ephemeral = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', ephemeral.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'ECDH', public: uaKey }, ephemeral.privateKey, 256,
  ));
  const prkKey = await hmac(authSecret, ecdhSecret);
  const ikm = (await hmac(prkKey, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic, Uint8Array.of(1)))).slice(0, 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(enc.encode('Content-Encoding: aes128gcm\0'), Uint8Array.of(1)))).slice(0, 16);
  const nonce = (await hmac(prk, concat(enc.encode('Content-Encoding: nonce\0'), Uint8Array.of(1)))).slice(0, 12);
  const aesKey = await crypto.subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, ['encrypt']);
  const plaintext = concat(enc.encode(typeof payload === 'string' ? payload : JSON.stringify(payload)), Uint8Array.of(2));
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, plaintext));
  const header = new Uint8Array(21 + asPublic.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = asPublic.length;
  header.set(asPublic, 21);
  return concat(header, ciphertext);
}

// Mesmo contrato do enviarPush da Vercel: { status: sent|queued|failed, detail }.
export async function sendWebPush(subs, payload, { sb, env = process.env } = {}) {
  const pub = (env.VAPID_PUBLIC_KEY || env.VITE_VAPID_PUBLIC_KEY || '').trim();
  const priv = (env.VAPID_PRIVATE_KEY || '').trim();
  if (!pub || !priv) return { status: 'queued', detail: 'push_sem_vapid_configurado' };
  if (!subs.length) return { status: 'queued', detail: 'sem_assinatura_push_neste_aparelho' };
  const subject = env.VAPID_SUBJECT || `mailto:${env.REMINDER_FROM_EMAIL || 'contato@appfacil.local'}`;
  let sent = 0; let lastError = '';
  for (const sub of subs) {
    try {
      const subscription = { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } };
      const [jwt, body] = await Promise.all([
        vapidJwt({ endpoint: sub.endpoint, subject, publicKey: pub, privateKey: priv }),
        encryptPushPayload({ subscription, payload }),
      ]);
      const res = await fetch(sub.endpoint, {
        method: 'POST',
        headers: {
          Authorization: `vapid t=${jwt}, k=${pub}`,
          'Content-Encoding': 'aes128gcm',
          'Content-Type': 'application/octet-stream',
          TTL: String(24 * 60 * 60),
          Urgency: 'normal',
        },
        body,
      });
      if (res.ok || res.status === 201) { sent += 1; continue; }
      lastError = `push_${res.status}`;
      if ((res.status === 404 || res.status === 410) && sb) {
        await sb(`push_subscriptions?endpoint=eq.${encodeURIComponent(sub.endpoint)}`,
          { method: 'PATCH', body: { active: false, updated_at: new Date().toISOString() }, prefer: 'return=minimal' }).catch(() => {});
      }
    } catch {
      lastError = 'push_erro';
    }
  }
  return sent ? { status: 'sent', detail: `${sent} aparelho(s)` } : { status: 'failed', detail: lastError || 'push_falhou' };
}

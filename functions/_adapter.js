// Adaptador Cloudflare Pages Functions -> handlers estilo Vercel (req, res).
// A lógica de negócio continua em api/ (uma fonte só para Vercel e Cloudflare).
// Aqui só traduzimos Request/Response e injetamos as variáveis do contexto
// (context.env: vars + secrets do Pages) em process.env, que é como o código
// de api/ já lê configuração. Com nodejs_compat o process já existe; o shim
// abaixo é só garantia.
export function injectEnv(env) {
  if (typeof globalThis.process === 'undefined') globalThis.process = { env: {} };
  if (!globalThis.process.env) globalThis.process.env = {};
  for (const [key, value] of Object.entries(env || {})) {
    if (typeof value === 'string') globalThis.process.env[key] = value;
  }
}

export function toPagesFunction(handler) {
  return async (context) => {
    injectEnv(context.env);
    const { request } = context;
    let body = {};
    if (!['GET', 'HEAD'].includes(request.method)) {
      const raw = await request.text().catch(() => '');
      if (raw) { try { body = JSON.parse(raw); } catch { body = {}; } }
    }
    const headers = {};
    request.headers.forEach((value, key) => { headers[key.toLowerCase()] = value; });
    const req = { method: request.method, url: request.url, headers, body };

    let status = 200;
    const resHeaders = {};
    let resolveDone;
    const done = new Promise((resolve) => { resolveDone = resolve; });
    const res = {
      set statusCode(v) { status = v; },
      get statusCode() { return status; },
      setHeader(key, value) { resHeaders[key] = value; },
      end(payload = '') { resolveDone(new Response(payload, { status, headers: resHeaders })); },
    };
    try {
      await handler(req, res);
    } catch (error) {
      console.error('pages_function_error', error?.message || 'erro');
      return new Response(JSON.stringify({ error: 'Erro interno. Tente de novo ou chame no WhatsApp.' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }
    return done;
  };
}

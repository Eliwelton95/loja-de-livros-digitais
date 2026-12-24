// POST /api/public/asaas-webhook — é ele quem libera o acesso.
import { json, readBody, timingSafeEqualStr, processWebhook } from '../asaas/_lib.js';
export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Método não permitido.' });
  const token = (process.env.ASAAS_WEBHOOK_TOKEN || '').trim();
  if (!token) return json(res, 503, { received: false });
  if (!timingSafeEqualStr(req.headers?.['asaas-access-token'], token)) return json(res, 401, { received: false });
  try {
    const out = await processWebhook(await readBody(req));
    const { status, ...rest } = out;
    return json(res, status, rest);
  } catch {
    console.error('asaas_webhook_falhou');
    return json(res, 502, { received: false });
  }
}

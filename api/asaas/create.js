// POST /api/asaas/create — checkout próprio (Pix/cartão/boleto via Asaas).
import { json, readBody, asaasConfigured, createCheckout } from './_lib.js';
const tentativas = new Map();
function rateLimitOk(chave) {
  const agora = Date.now();
  const lista = (tentativas.get(chave) || []).filter((t) => agora - t < 10 * 60 * 1000);
  if (lista.length >= 10) { tentativas.set(chave, lista); return false; }
  lista.push(agora); tentativas.set(chave, lista); return true;
}
export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Método não permitido.' });
  if (!asaasConfigured()) return json(res, 503, { error: 'Pagamento via Asaas ainda não configurado. Fale com a gente no WhatsApp para concluir a compra.', code: 'asaas_not_configured' });
  const body = await readBody(req);
  const ip = String(req.headers?.['cf-connecting-ip'] || req.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
  if (!rateLimitOk(`${String(body.email || '').toLowerCase()}|${ip}`)) return json(res, 429, { error: 'Muitas tentativas de compra. Aguarde alguns minutos ou chame no WhatsApp.' });
  try {
    const out = await createCheckout(body);
    const { status, ...rest } = out;
    return json(res, status, rest.error ? { error: rest.error } : rest);
  } catch {
    return json(res, 502, { error: 'Não foi possível falar com o Asaas agora. Tente de novo ou chame no WhatsApp.' });
  }
}

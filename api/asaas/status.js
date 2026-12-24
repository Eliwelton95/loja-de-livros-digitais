// POST /api/asaas/status { payment_id } — polling da tela de Pix/boleto.
import { json, readBody, asaas, asaasConfigured } from './_lib.js';
export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Método não permitido.' });
  if (!asaasConfigured()) return json(res, 503, { error: 'Pagamento via Asaas ainda não configurado.' });
  const body = await readBody(req);
  const id = String(body.payment_id || '').trim();
  if (!id) return json(res, 400, { error: 'Informe a cobrança.' });
  const r = await asaas(`/payments/${encodeURIComponent(id)}`);
  if (!r.ok) return json(res, 502, { error: 'Não foi possível conferir o pagamento agora.' });
  const status = r.data?.status || '';
  return json(res, 200, { status, paid: ['CONFIRMED', 'RECEIVED'].includes(status) });
}

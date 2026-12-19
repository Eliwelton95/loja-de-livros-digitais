// POST /api/orders/reconcile — reconciliação de pedidos (Fase 3).
// Protegido por CRON_SECRET (Bearer). Confere na InfinitePay os pedidos
// recentes 'aguardando_pagamento' e 'pago' e libera acesso que ficou para
// trás (idempotente: confirmPaidOrder não duplica liberação).
// Pensado para o cron único da Cloudflare chamar 1x/dia junto dos lembretes.
import { json, paymentCheck, confirmPaidOrder, listOrdersForReconciliation, supabaseServerConfigured } from '../infinitepay/_lib.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Método não permitido.' });
  const token = String(req.headers?.authorization || '').replace(/^Bearer\s+/i, '').trim();
  if (!process.env.CRON_SECRET || token !== process.env.CRON_SECRET) {
    return json(res, 401, { error: 'Não autorizado.' });
  }
  if (!supabaseServerConfigured()) return json(res, 503, { error: 'Banco não configurado no servidor.' });
  const { orders, erro } = await listOrdersForReconciliation(200);
  if (erro || !orders) return json(res, 502, { error: 'Não foi possível listar pedidos agora.' });
  let conferidos = 0, liberados = 0, revisao = 0;
  for (const order of orders) {
    try {
      const { paid, data } = await paymentCheck({ order_nsu: order.id });
      conferidos += 1;
      if (!paid) continue;
      const r = await confirmPaidOrder(order.id, data);
      if (r.reviewRequired) revisao += 1;
      else if (r.released > 0) liberados += 1;
    } catch { revisao += 1; }
  }
  return json(res, 200, { ok: true, conferidos, liberados, revisao });
}

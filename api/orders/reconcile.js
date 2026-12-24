// POST /api/orders/reconcile — reconciliação de pedidos Asaas.
// Protegido por CRON_SECRET (Bearer). Confere no Asaas os pedidos recentes
// 'aguardando_pagamento' e 'pago' e libera acesso que ficou para trás
// (idempotente). Cron único da Cloudflare chama 1x/dia com os lembretes.
import { json, asaasConfigured, reconcileAsaasOrders } from '../asaas/_lib.js';
import { supabaseServerConfigured } from '../_loja-lib.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Método não permitido.' });
  const token = String(req.headers?.authorization || '').replace(/^Bearer\s+/i, '').trim();
  if (!process.env.CRON_SECRET || token !== process.env.CRON_SECRET) {
    return json(res, 401, { error: 'Não autorizado.' });
  }
  if (!asaasConfigured() || !supabaseServerConfigured()) return json(res, 503, { error: 'Pagamento/banco não configurado no servidor.' });
  const out = await reconcileAsaasOrders();
  const { status, ...rest } = out;
  return json(res, status, rest);
}

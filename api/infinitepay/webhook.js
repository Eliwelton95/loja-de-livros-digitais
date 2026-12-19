// POST /api/infinitepay/webhook — aviso da InfinitePay.
// Não confia só no aviso: confirma via /payment_check; só paid === true
// marca o pedido como pago e libera o acesso automaticamente.
import { json, readBody, paymentCheck, confirmPaidOrder } from './_lib.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Método não permitido.' });
  // B3: segredo opcional. Se WEBHOOK_SECRET estiver cadastrado, o aviso só
  // é aceito com ?secret= igual (a URL é montada assim no create) ou header
  // x-webhook-secret. Sem a env, funciona como hoje (confirmação continua
  // sendo o payment_check com paid === true, nunca só o aviso).
  if (process.env.WEBHOOK_SECRET) {
    const q = new URL(req.url || '/', 'https://x').searchParams;
    const recebido = q.get('secret') || String(req.headers?.['x-webhook-secret'] || '');
    if (recebido !== process.env.WEBHOOK_SECRET) return json(res, 401, { received: false, paid: false });
  }
  const body = await readBody(req);
  const order_nsu = String(body.order_nsu || body.orderNsu || '').trim();
  const transaction_nsu = String(body.transaction_nsu || body.transactionNsu || '').trim() || undefined;
  const slug = String(body.slug || '').trim() || undefined;
  if (!order_nsu) return json(res, 200, { received: true, paid: false });

  try {
    const { paid, data } = await paymentCheck({ order_nsu, transaction_nsu, slug });
    const result = paid ? await confirmPaidOrder(order_nsu, data) : null;
    return json(res, 200, {
      received: true,
      paid,
      access_released: Boolean(result && (result.released > 0 || result.already > 0) && !result.reviewRequired),
      review_required: Boolean(result?.reviewRequired),
    });
  } catch {
    // 502 quando a confirmação falha: a InfinitePay reenvia o webhook e a
    // confirmação também pode ser refeita no retorno/admin (idempotente).
    console.error('webhook_confirmacao_falhou'); return json(res, 502, { received: false, paid: false });
  }
}

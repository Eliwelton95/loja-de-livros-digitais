import { APP_VERSION } from '../../src/version.js';
// Checkout próprio via Asaas — servidor. Chave nunca vai ao navegador.
// A loja vende compra única (livro/coleção/catálogo/carrinho), não
// assinatura mensal: por isso a cobrança é POST /payments (não
// /subscriptions) e a liberação é entitlement na Minha Biblioteca,
// feita SOMENTE pelo webhook após confirmação.
import { json, readBody, resolveOfferAsync, resolveCartAsync, aplicarDescontoPix, insertOrder, confirmPaidOrder } from '../_loja-lib.js';
export { json, readBody };

export const APP_ID = 'loja-de-livros-digitais';
export const asaasBase = () => process.env.ASAAS_ENV === 'sandbox'
  ? 'https://api-sandbox.asaas.com/v3' : 'https://api.asaas.com/v3';
export const asaasConfigured = () => Boolean((process.env.ASAAS_API_KEY || '').trim());

export async function asaas(path, { method = 'GET', body, fetchImpl = fetch } = {}) {
  const res = await fetchImpl(`${asaasBase()}${path}`, {
    method,
    headers: {
      access_token: (process.env.ASAAS_API_KEY || '').trim(),
      'Content-Type': 'application/json',
      'User-Agent': 'LojaDeLivrosDigitais/1.0',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}
export const asaasError = (r, fallback) =>
  r?.data?.errors?.[0]?.description || fallback;

// Validação de documento (mesma regra do front, repetida no servidor).
const digits = (v) => String(v || '').replace(/\D/g, '');
function dv(d, w) { const s = w.reduce((a, x, i) => a + Number(d[i]) * x, 0); const r = s % 11; return r < 2 ? 0 : 11 - r; }
export function validCpfCnpj(v) {
  const d = digits(v);
  if (/^(\d)\1+$/.test(d)) return false;
  if (d.length === 11) return dv(d,[10,9,8,7,6,5,4,3,2])===Number(d[9]) && dv(d,[11,10,9,8,7,6,5,4,3,2])===Number(d[10]);
  if (d.length === 14) return dv(d,[5,4,3,2,9,8,7,6,5,4,3,2])===Number(d[12]) && dv(d,[6,5,4,3,2,9,8,7,6,5,4,3,2])===Number(d[13]);
  return false;
}

// Cartão parcelado sem juros para o cliente (como anunciado "até 12x";
// nenhuma taxa era cobrada do cliente no código anterior e nenhuma taxa
// foi inventada: totalValue = preço da loja). Parcela mínima de R$ 5,00
// limita as opções conforme o valor (livro de R$ 29,90 => até 5x).
export const MAX_INSTALLMENTS = 12;
export const MIN_INSTALLMENT_CENTS = 500;
export function maxInstallments(priceCents) {
  return Math.max(1, Math.min(MAX_INSTALLMENTS, Math.floor(Number(priceCents || 0) / MIN_INSTALLMENT_CENTS)));
}
export function installmentOptions(priceCents) {
  return Array.from({ length: maxInstallments(priceCents) }, (_, i) => i + 1)
    .map((n) => ({ count: n, value_cents: Math.round(priceCents / n), total_cents: priceCents }));
}

// Supabase service-role (mesmo padrão de api/_loja-lib.js).
const supabaseUrl = () => (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
const serviceKey = () => (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
export async function supabaseReq(path, method, body, prefer = 'return=minimal') {
  const key = serviceKey();
  if (!supabaseUrl() || !key) return { ok: false, status: 0, data: null };
  const res = await fetch(`${supabaseUrl()}/rest/v1/${path}`, {
    method,
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: prefer },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { ok: res.ok, status: res.status, data: await res.json().catch(() => null) };
}

export async function ensureAsaasCustomer({ userRef, name, email, cpfCnpj, phone }, deps = {}) {
  const api = deps.asaas || asaas;
  const found = await api(`/customers?externalReference=${encodeURIComponent(userRef)}`);
  const existing = found.data?.data?.[0];
  if (existing?.id) {
    if (!existing.cpfCnpj) {
      const up = await api(`/customers/${existing.id}`, { method: 'POST', body: { name, email, cpfCnpj, mobilePhone: phone || undefined } });
      if (!up.ok) return { error: asaasError(up, 'Não foi possível atualizar seus dados no pagamento.') };
    }
    return { id: existing.id };
  }
  const created = await api('/customers', { method: 'POST', body: { name, email, cpfCnpj, externalReference: userRef, mobilePhone: phone || undefined } });
  if (!created.ok || !created.data?.id) return { error: asaasError(created, 'Não foi possível cadastrar você no pagamento.') };
  return { id: created.data.id };
}

export async function createCheckout(body, deps = {}) {
  const api = deps.asaas || asaas;
  const name = String(body.name || '').trim().slice(0, 120);
  const email = String(body.email || '').trim().toLowerCase().slice(0, 160);
  const cpfCnpj = digits(body.cpf_cnpj);
  const phone = digits(body.phone);
  const method = ['pix', 'card', 'boleto'].includes(body.payment_method) ? body.payment_method : 'pix';
  if (name.length < 2) return { status: 400, error: 'Informe seu nome completo.' };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { status: 400, error: 'Informe um e-mail válido para receber o acesso.' };
  if (!validCpfCnpj(cpfCnpj)) return { status: 400, error: 'CPF/CNPJ inválido. Confira os números.' };
  if (method === 'card' && phone.length < 10) return { status: 400, error: 'Para cartão, informe telefone com DDD.' };

  let offer = body.offer_id === 'carrinho'
    ? await (deps.resolveCart || resolveCartAsync)(body.book_ids)
    : await (deps.resolveOffer || resolveOfferAsync)(body.offer_id, body.book_id);
  if (offer?.erro) return { status: 503, error: 'Preços em atualização agora. Tente de novo em instantes ou chame no WhatsApp.' };
  if (!offer) return { status: 400, error: 'Oferta ou livro inválido.' };
  if (method === 'pix') offer = aplicarDescontoPix(offer); // 5% off, regra atual da loja
  const installments = method === 'card'
    ? Math.min(maxInstallments(offer.price_cents), Math.max(1, Math.floor(Number(body.installments) || 1))) : 1;

  const customer = await ensureAsaasCustomer({ userRef: email, name, email, cpfCnpj, phone }, deps);
  if (customer.error) return { status: 502, error: customer.error };

  const orderId = deps.uuid ? deps.uuid() : (await import('node:crypto')).randomUUID();
  const saved = await (deps.insertOrder || insertOrder)({
    id: orderId, customer_name: name, email, whatsapp: phone || null,
    offer_id: offer.id, book_id: offer.book_id, book_ids: offer.book_ids || null,
    amount: offer.price_cents / 100, status: 'aguardando_pagamento',
    notes: `Asaas · ${method}${installments > 1 ? ` · ${installments}x sem juros` : ''} · ${offer.description} · loja v${APP_VERSION}`,
    provider: 'asaas', provider_customer_id: customer.id, cpf_cnpj: cpfCnpj,
  });
  // Sem pedido gravado não há liberação automática.
  // Colunas novas podem ainda não existir: tenta sem elas antes de desistir.
  if (!saved) {
    const retry = await (deps.insertOrder || insertOrder)({
      id: orderId, customer_name: name, email, whatsapp: phone || null,
      offer_id: offer.id, book_id: offer.book_id, book_ids: offer.book_ids || null,
      amount: offer.price_cents / 100, status: 'aguardando_pagamento',
      notes: `Asaas · ${method}${installments > 1 ? ` · ${installments}x sem juros` : ''} · ${offer.description} · loja v${APP_VERSION}`,
    });
    if (!retry) return { status: 503, error: 'Não foi possível registrar seu pedido agora. Tente de novo ou chame no WhatsApp.' };
  }
  // Salva CPF no perfil se existir (best-effort; coluna criada na migration).
  await supabaseReq(`profiles?email=eq.${encodeURIComponent(email)}`, 'PATCH', { cpf_cnpj: cpfCnpj }).catch(() => {});

  const billingType = method === 'pix' ? 'PIX' : method === 'boleto' ? 'BOLETO' : 'CREDIT_CARD';
  const payload = {
    customer: customer.id, billingType, value: offer.price_cents / 100,
    dueDate: new Date().toISOString().slice(0, 10),
    description: `LOJA DE LIVROS DIGITAIS — ${offer.title || offer.description}`,
    externalReference: `${APP_ID}:${offer.id}:${orderId}`,
  };
  if (method === 'card' && installments > 1) {
    // Parcelado: Asaas pede installmentCount + totalValue (sem juros:
    // total = preço da loja). Sem o campo value nesse caso.
    delete payload.value;
    payload.installmentCount = installments;
    payload.totalValue = offer.price_cents / 100;
  }
  if (method === 'card') {
    const c = body.card || {};
    const [mm, yy] = String(c.expiry || '').split('/');
    payload.creditCard = {
      holderName: String(c.holder || '').trim().toUpperCase(),
      number: digits(c.number), expiryMonth: mm, expiryYear: yy?.length === 2 ? `20${yy}` : yy,
      ccv: digits(c.ccv),
    };
    payload.creditCardHolderInfo = {
      name, email, cpfCnpj, postalCode: digits(c.cep),
      addressNumber: String(c.address_number || '').trim(), phone,
    };
  }
  const payment = await api('/payments', { method: 'POST', body: payload });
  if (!payment.ok || !payment.data?.id) {
    return { status: 502, error: asaasError(payment, 'O Asaas não gerou a cobrança. Tente de novo ou chame no WhatsApp.') };
  }
  const p = payment.data;
  await supabaseReq(`orders?id=eq.${encodeURIComponent(orderId)}`, 'PATCH', { provider_payment_id: p.id }).catch(() => {});
  const out = { status: 200, order_id: orderId, payment_id: p.id, amount_cents: offer.price_cents, method, payment_status: p.status,
    installments, installment_value_cents: Math.round(offer.price_cents / installments) };
  if (method === 'pix') {
    const qr = await api(`/payments/${p.id}/pixQrCode`);
    if (!qr.ok) return { status: 502, error: asaasError(qr, 'Não foi possível gerar o QR Code Pix.') };
    out.pix = { encodedImage: qr.data.encodedImage, payload: qr.data.payload, expirationDate: qr.data.expirationDate };
  } else if (method === 'boleto') {
    const line = await api(`/payments/${p.id}/identificationField`);
    out.boleto = { identificationField: line.data?.identificationField || '', bankSlipUrl: p.bankSlipUrl || '' };
  } else {
    out.paid = ['CONFIRMED', 'RECEIVED'].includes(p.status);
    // Cartão confirmado NÃO libera aqui: quem libera é o webhook.
  }
  return out;
}

export function timingSafeEqualStr(a, b) {
  const x = String(a || ''), y = String(b || '');
  if (!x || x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

// Webhook: idempotente por payment_events; libera só em CONFIRMED/RECEIVED.
export async function processWebhook(body, deps = {}) {
  const event = String(body?.event || '');
  const payment = body?.payment || {};
  const paymentId = String(payment.id || '');
  if (!event || !paymentId) return { status: 200, received: true, ignored: true };
  const reg = await (deps.registerEvent || (async (key) => {
    const r = await supabaseReq('payment_events', 'POST', { id: key, provider: 'asaas', event, payment_id: paymentId, payload: body });
    return r.ok ? 'new' : r.status === 409 ? 'duplicate' : 'error';
  }))(`asaas:${event}:${paymentId}`);
  if (reg === 'error') return { status: 502, received: false }; // Asaas reenvia
  // Evento repetido NÃO é beco sem saída: se a 1ª tentativa registrou o
  // evento mas falhou antes de liberar, o reenvio precisa completar a
  // liberação. confirmPaidOrder/insertEntitlements são idempotentes
  // (acesso já liberado vira "already", nunca duplica).
  const duplicate = reg === 'duplicate';

  const ref = String(payment.externalReference || '');
  const orderId = ref.startsWith(`${APP_ID}:`) ? ref.split(':').slice(2).join(':') : '';
  if (!orderId) return { status: 200, received: true, ignored: true, duplicate };

  if (['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED'].includes(event)) {
    // Cartão parcelado: cada parcela é uma cobrança; a 1ª confirmação
    // libera o acesso e o valor conferido é o total da compra.
    const n = Math.max(1, Math.floor(Number(payment.installmentCount) || 1));
    const cents = Math.round(Number(payment.value || 0) * 100) * n;
    const result = await (deps.confirmPaidOrder || confirmPaidOrder)(orderId, { amount: cents, paid_amount: cents, installments: n });
    // Falha passageira (banco fora, liberação interrompida): pede reenvio
    // ao Asaas com 502. Divergência real fica em revisão manual com 200,
    // para não entrar em loop de reenvio.
    const transient = ['falha_confirmacao', 'falha_liberacao_automatica', 'falha_marcar_pago', 'servidor_sem_service_role', 'pedido_nao_encontrado'];
    if (result?.reviewRequired && transient.includes(result.reason)) {
      return { status: 502, received: false, duplicate, reason: result.reason };
    }
    return { status: 200, received: true, duplicate, access_released: Boolean(result && (result.released > 0 || result.already > 0) && !result.reviewRequired) };
  }
  if (event === 'PAYMENT_OVERDUE') {
    // Vencimento atrasado nunca regride pedido pago/cancelado.
    const r = await supabaseReq(`orders?id=eq.${encodeURIComponent(orderId)}&status=eq.aguardando_pagamento`, 'PATCH', { status: 'aguardando_pagamento' }).catch(() => null);
    if (!r?.ok) return { status: 502, received: false, duplicate };
    return { status: 200, received: true, duplicate };
  }
  if (['PAYMENT_REFUNDED', 'PAYMENT_CHARGEBACK_REQUESTED', 'PAYMENT_DELETED'].includes(event)) {
    // Compra única: estorno/chargeback cancela pedido e desativa acessos dele.
    const r1 = await supabaseReq(`orders?id=eq.${encodeURIComponent(orderId)}`, 'PATCH', { status: 'cancelado' }).catch(() => null);
    const r2 = await supabaseReq(`entitlements?order_id=eq.${encodeURIComponent(orderId)}`, 'PATCH', { active: false }).catch(() => null);
    if (!r1?.ok || !r2?.ok) return { status: 502, received: false, duplicate }; // reenvio completa
    return { status: 200, received: true, duplicate };
  }
  return { status: 200, received: true, ignored: true, duplicate };
}

// Reconciliação Asaas: confere pedidos recentes no Asaas e libera acesso
// que o webhook possa ter perdido (idempotente via confirmPaidOrder).
export async function reconcileAsaasOrders(deps = {}) {
  const api = deps.asaas || asaas;
  const { listOrdersForReconciliation } = await import('../_loja-lib.js');
  const { orders, erro } = await (deps.listOrders || listOrdersForReconciliation)(200);
  if (erro || !orders) return { status: 502, error: 'Não foi possível listar pedidos agora.' };
  let conferidos = 0, liberados = 0, revisao = 0;
  for (const order of orders) {
    try {
      const r = await api(`/payments/${encodeURIComponent(order.provider_payment_id)}`);
      conferidos += 1;
      if (!r.ok || !['CONFIRMED', 'RECEIVED'].includes(r.data?.status)) continue;
      const n = Math.max(1, Math.floor(Number(r.data.installmentCount) || 1));
      const cents = Math.round(Number(r.data.value || 0) * 100) * n;
      const res = await (deps.confirmPaidOrder || confirmPaidOrder)(order.id, { amount: cents, paid_amount: cents, installments: n });
      if (res.reviewRequired) revisao += 1;
      else if (res.released > 0) liberados += 1;
    } catch { revisao += 1; }
  }
  return { status: 200, ok: true, conferidos, liberados, revisao };
}

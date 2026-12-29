import assert from 'node:assert';
process.env.ASAAS_API_KEY = 'test-key';
const { createCheckout, processWebhook, validCpfCnpj, timingSafeEqualStr, maxInstallments, installmentOptions } = await import('./_lib.js');
assert.ok(validCpfCnpj('52998224725')); assert.ok(!validCpfCnpj('11111111111'));
assert.ok(timingSafeEqualStr('abc', 'abc')); assert.ok(!timingSafeEqualStr('abc', 'abd'));

const calls = [];
const fakeAsaas = async (path, opts = {}) => {
  calls.push([path, opts]);
  if (path.startsWith('/customers?')) return { ok: true, data: { data: [] } };
  if (path === '/customers') return { ok: true, data: { id: 'cus_1' } };
  if (path === '/payments') return { ok: true, data: { id: 'pay_1', status: 'PENDING', bankSlipUrl: 'https://x/boleto' } };
  if (path.endsWith('/pixQrCode')) return { ok: true, data: { encodedImage: 'AAA', payload: 'pix-copia' } };
  return { ok: false, data: { errors: [{ description: 'erro fake' }] } };
};
const deps = { asaas: fakeAsaas, uuid: () => 'order-1', insertOrder: async () => true,
  resolveOffer: async () => ({ id: 'catalogo-completo', title: 'Catálogo completo — 51 livros', description: 'Catálogo', price_cents: 69700, book_id: null }) };
const pix = await createCheckout({ offer_id: 'catalogo-completo', payment_method: 'pix', name: 'Maria Silva', email: 'maria@email.com', cpf_cnpj: '529.982.247-25', phone: '(81) 99999-9999' }, deps);
assert.equal(pix.status, 200); assert.equal(pix.amount_cents, 66215); assert.equal(pix.pix.payload, 'pix-copia');
const payCall = calls.find(([p]) => p === '/payments')[1].body;
assert.equal(payCall.billingType, 'PIX');
assert.equal(payCall.externalReference, 'loja-de-livros-digitais:catalogo-completo:order-1');
const bad = await createCheckout({ offer_id: 'catalogo-completo', payment_method: 'pix', name: 'Maria', email: 'm@e.com', cpf_cnpj: '123' }, deps);
assert.equal(bad.status, 400);

// Webhook idempotente + liberação só no confirmado
let released = 0;
const seen = new Set();
const wdeps = { registerEvent: async (k) => seen.has(k) ? 'duplicate' : (seen.add(k), 'new'),
  confirmPaidOrder: async () => { released++; return { released: 1, already: 0, reviewRequired: false }; } };
const evt = { event: 'PAYMENT_CONFIRMED', payment: { id: 'pay_1', value: 662.15, externalReference: 'loja-de-livros-digitais:catalogo-completo:order-1' } };
assert.equal((await processWebhook(evt, wdeps)).access_released, true);
const dup = await processWebhook(evt, wdeps);
assert.equal(dup.duplicate, true);
assert.equal(dup.access_released, true); // reenvio completa, não trava
assert.equal(released, 2); // confirmPaidOrder idempotente: acesso não duplica no banco
const pend = await processWebhook({ event: 'PAYMENT_CREATED', payment: { id: 'pay_2', externalReference: evt.payment.externalReference } }, wdeps);
assert.equal(pend.ignored, true); assert.equal(released, 2);
// Cartão parcelado sem juros: 12x no catálogo, limitado pela parcela mínima
assert.equal(maxInstallments(69700), 12);
assert.equal(maxInstallments(2990), 5); // livro R$ 29,90, parcela mínima R$ 5
assert.equal(installmentOptions(69700)[11].value_cents, Math.round(69700 / 12));
calls.length = 0;
const card = await createCheckout({ offer_id: 'catalogo-completo', payment_method: 'card', installments: 12,
  name: 'Maria Silva', email: 'maria@email.com', cpf_cnpj: '529.982.247-25', phone: '(81) 99999-9999',
  card: { number: '4111 1111 1111 1111', holder: 'MARIA SILVA', expiry: '12/28', ccv: '123', cep: '50000-000', address_number: '10' } }, deps);
assert.equal(card.status, 200); assert.equal(card.installments, 12);
const cardCall = calls.find(([p]) => p === '/payments')[1].body;
assert.equal(cardCall.billingType, 'CREDIT_CARD');
assert.equal(cardCall.installmentCount, 12);
assert.equal(cardCall.totalValue, 697); // sem juros: total = preço da loja
assert.equal(cardCall.value, undefined);
// Pedir parcela acima do limite é limitado, nunca quebra a parcela mínima
calls.length = 0;
const livro = await createCheckout({ offer_id: 'catalogo-completo', payment_method: 'card', installments: 99,
  name: 'Maria Silva', email: 'maria@email.com', cpf_cnpj: '529.982.247-25', phone: '(81) 99999-9999',
  card: { number: '4111111111111111', holder: 'MARIA SILVA', expiry: '12/28', ccv: '123', cep: '50000000', address_number: '10' } },
  { ...deps, resolveOffer: async () => ({ id: 'livro-avulso', title: 'Livro', description: 'Livro', price_cents: 2990, book_id: 1 }) });
assert.equal(livro.installments, 5);
// Webhook de parcela: valor conferido é o total (parcela x nº de parcelas)
let totalConferido = 0;
const w2 = { registerEvent: async () => 'new',
  confirmPaidOrder: async (id, data) => { totalConferido = data.amount; return { released: 1, already: 0, reviewRequired: false }; } };
const evtParcela = { event: 'PAYMENT_CONFIRMED', payment: { id: 'pay_9', value: 58.08, installmentCount: 12, installmentNumber: 1, externalReference: evt.payment.externalReference } };
assert.equal((await processWebhook(evtParcela, w2)).access_released, true);
assert.equal(totalConferido, 5808 * 12);
console.log('asaas ok');

// ---- Tolerância de centavos só no parcelado (arredondamento da parcela) ----
const { paymentAmountMatches, confirmPaidOrder } = await import('../_loja-lib.js');
const pedido697 = { amount: 697.00 };
// 12x de R$ 58,08 = R$ 696,96 (4 centavos abaixo): libera
assert.equal(paymentAmountMatches(pedido697, { amount: 69696, paid_amount: 69696, installments: 12 }).matches, true);
// 20 centavos abaixo em 12x: divergência real, não libera
assert.equal(paymentAmountMatches(pedido697, { amount: 69680, paid_amount: 69680, installments: 12 }).matches, false);
// Pix/à vista sem tolerância: 1 centavo abaixo não libera
assert.equal(paymentAmountMatches(pedido697, { amount: 69699, paid_amount: 69699, installments: 1 }).matches, false);
assert.equal(paymentAmountMatches({ amount: 28.41 }, { amount: 2841, paid_amount: 2841 }).matches, true);

// ---- Webhook: falha depois do registro, reenvio completa sem duplicar ----
{
  const seen2 = new Set(); const acessos = new Set(); let tentativa = 0;
  const deps2 = {
    registerEvent: async (k) => seen2.has(k) ? 'duplicate' : (seen2.add(k), 'new'),
    confirmPaidOrder: async () => {
      tentativa++;
      if (tentativa === 1) return { released: 0, already: 0, reviewRequired: true, reason: 'falha_liberacao_automatica' };
      if (acessos.has('order-9')) return { released: 0, already: 1, reviewRequired: false };
      acessos.add('order-9');
      return { released: 1, already: 0, reviewRequired: false };
    },
  };
  const evt9 = { event: 'PAYMENT_RECEIVED', payment: { id: 'pay_9x', value: 28.41, externalReference: 'loja-de-livros-digitais:livro-avulso:order-9' } };
  const r1 = await processWebhook(evt9, deps2);
  assert.equal(r1.status, 502); // pede reenvio ao Asaas
  const r2 = await processWebhook(evt9, deps2);
  assert.equal(r2.duplicate, true); assert.equal(r2.access_released, true);
  const r3 = await processWebhook(evt9, deps2);
  assert.equal(r3.access_released, true); assert.equal(acessos.size, 1); // nunca duplica
  // Divergência real não pede reenvio (revisão manual)
  const deps3 = { registerEvent: async () => 'new',
    confirmPaidOrder: async () => ({ released: 0, already: 0, reviewRequired: true, reason: 'valor_divergente' }) };
  assert.equal((await processWebhook(evt9, deps3)).status, 200);
}

// ---- confirmPaidOrder de verdade (fetch falso): pedido lido, pago e liberado ----
// Regressão: fetchOrder precisa ler sel.rows (supabaseSelect devolve objeto).
{
  process.env.SUPABASE_URL = 'https://fake.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'fake-service';
  delete process.env.RESEND_API_KEY; delete process.env.REMINDER_FROM_EMAIL;
  const order = { id: 'order-1', status: 'aguardando_pagamento', amount: 28.41,
    email: 'maria@email.com', offer_id: 'livro-avulso', book_id: 1, notes: '' };
  const inserts = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    const ok = (data, status = 200) => ({ ok: status < 300, status, json: async () => data });
    if (u.includes('/rest/v1/orders?select=*')) return ok([order]);
    if (u.includes('/rest/v1/orders?id=eq.')) return ok(null, 204);
    if (u.includes('/rest/v1/offers?')) return ok([{ id: 'livro-avulso', kind: 'book', collection: null }]);
    if (u.includes('/rest/v1/books?')) return ok([{ id: 1 }]);
    if (u.includes('/rest/v1/entitlements')) {
      const body = JSON.parse(opts.body);
      if (inserts.some((i) => i.book_id === body.book_id)) return ok({ code: '23505' }, 409);
      inserts.push(body); return ok(null, 201);
    }
    throw new Error('fetch inesperado: ' + u);
  };
  try {
    const r = await confirmPaidOrder('order-1', { amount: 2841, paid_amount: 2841 });
    assert.equal(r.markedPaid, true); assert.equal(r.released, 1); assert.equal(r.reviewRequired, false);
    const r2 = await confirmPaidOrder('order-1', { amount: 2841, paid_amount: 2841 });
    assert.equal(r2.already, 1); assert.equal(inserts.length, 1); // idempotente
    // Valor divergente não libera
    const r3 = await confirmPaidOrder('order-1', { amount: 1000, paid_amount: 1000 });
    assert.equal(r3.reviewRequired, true); assert.equal(r3.reason, 'valor_divergente');
  } finally { globalThis.fetch = realFetch; }
}
console.log('entrega-asaas ok');

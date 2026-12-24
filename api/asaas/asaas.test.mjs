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
assert.equal((await processWebhook(evt, wdeps)).duplicate, true);
assert.equal(released, 1);
const pend = await processWebhook({ event: 'PAYMENT_CREATED', payment: { id: 'pay_2', externalReference: evt.payment.externalReference } }, wdeps);
assert.equal(pend.ignored, true); assert.equal(released, 1);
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

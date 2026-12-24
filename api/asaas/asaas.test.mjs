import assert from 'node:assert';
process.env.ASAAS_API_KEY = 'test-key';
const { createCheckout, processWebhook, validCpfCnpj, timingSafeEqualStr } = await import('./_lib.js');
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
console.log('asaas ok');

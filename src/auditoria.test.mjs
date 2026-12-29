import assert from 'node:assert';
import fs from 'node:fs';
import { paymentAmountMatches } from '../api/_loja-lib.js';

// Valor: pago a mais (multa/juros boleto) libera; a menos não.
assert.equal(paymentAmountMatches({ amount: 28.41 }, { amount: 3000 }).matches, true);
assert.equal(paymentAmountMatches({ amount: 28.41 }, { amount: 2840 }).matches, false);
assert.equal(paymentAmountMatches({ amount: 697 }, { amount: 69700, installments: 12 }).matches, true);

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const admin = read('src/Admin.jsx');
assert.ok(!admin.includes('aba Clientes/Acessos'), 'seção antiga citada');
assert.ok(admin.includes('pedidos-cards'), 'cards de pedidos só mobile');
assert.ok(admin.includes('já está liberado'), 'liberar manual dedupe');
assert.ok(admin.includes("adminPatch('book_reviews', r.id,"), 'adminPatch avaliações');
const css = read('src/styles.css');
assert.ok(css.includes('.internal-content .pedidos-cards{display:none}'));
assert.ok(css.includes('visibility:hidden'), 'drawer fechado não focável');
const shell = read('src/InternalShell.jsx');
assert.ok(shell.includes('aria-controls="internal-sidebar"'));
const lib = read('src/Library.jsx');
assert.ok(lib.includes('Carregando seus livros'));
const checkout = read('src/Checkout.jsx');
assert.ok(checkout.includes('planoValido'), 'checkout valida plano');
const hook = read('api/asaas/_lib.js');
assert.ok(hook.includes('status=eq.aguardando_pagamento'), 'overdue não regride pago');
const loja = read('api/_loja-lib.js');
assert.ok(loja.indexOf('Valor divergente NÃO marca pago') < loja.indexOf("status: 'pago'"), 'valor antes de pago');
assert.ok(loja.includes('order=created_at.desc'), 'reconciliação recentes primeiro');
const chat = read('src/chatbot.js');
assert.ok(chat.includes('quero pensar') || chat.includes('pensar'), 'consentimento inequívoco');
const app = read('src/App.jsx');
assert.ok(!/Rascunho de|pendente de revisão jurídica/.test(app), 'páginas legais sem marca de rascunho');
assert.ok(app.includes('Versão aprovada e publicada em 29/12/2026'), 'legal aprovado datado');
assert.ok(app.includes('Garantia, arrependimento e reembolso'), 'garantia 7 dias nos termos');
assert.ok(app.includes('CPF ou CNPJ'), 'privacidade cita dados do checkout');
console.log('auditoria ok');

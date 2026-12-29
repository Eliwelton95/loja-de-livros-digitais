// Vitrine: 51 livros, capas/contracapas reais, preços e textos coerentes.
import assert from 'node:assert';
import { existsSync, readFileSync } from 'node:fs';
const catalogo = JSON.parse(readFileSync(new URL('./catalogo.json', import.meta.url)));
const app = readFileSync(new URL('./App.jsx', import.meta.url), 'utf8');
const chatbot = readFileSync(new URL('./chatbot.js', import.meta.url), 'utf8');
assert.equal(catalogo.books.length, 51);
assert.deepEqual(catalogo.books.map(b => b.id), Array.from({length:51},(_,i)=>i+1), 'catálogo 1-51');
const counts = {};
for (const b of catalogo.books) {
  counts[b.collection] = (counts[b.collection] || 0) + 1;
  assert.ok(b.title && b.collection_name && b.pages > 0 && b.description && b.synopsis, `dados vol ${b.id}`);
  assert.equal(b.price, 29.9, `preço vol ${b.id}`);
  const slug = String(b.id).padStart(2,'0');
  assert.ok(existsSync(new URL(`../public/capas/${slug}-${b.slug}.jpg`, import.meta.url)), `capa vol ${b.id}`);
  assert.ok(existsSync(new URL(`../public/contracapas/${slug}-${b.slug}.jpg`, import.meta.url)), `contracapa vol ${b.id}`);
}
assert.deepEqual(counts, {vendas:10,gestao:7,tecnologia:7,desenvolvimento:7,'fe-vida-sucesso':20});
const offers = Object.fromEntries(catalogo.offers.map(o=>[o.id,o.price]));
assert.deepEqual(offers, {avulso:29.9,'colecao-vendas':199.9,'colecao-gestao':139.9,'colecao-tecnologia':139.9,'colecao-desenvolvimento':139.9,'colecao-fe-vida-sucesso':299.9,'catalogo-completo':697});
for (const bad of ['Pix ou cartão em até 12x','combinado pelo WhatsApp','Quero este livro','menos de {fmtBRL']) {
  assert.ok(!app.includes(bad) && !chatbot.includes(bad), `texto antigo: ${bad}`);
}
assert.ok(app.includes('Pix com 5% off, cartão em até 12x sem juros ou boleto, via Asaas'));
// Padrão de preço do dono: mesmo preço por livro nas coleções de 7/10 e
// mesmo Pix 5% off em centavos em tudo (tela = chatbot = servidor).
const pix = (preco) => Math.round(Math.round(preco * 100) * 0.95) / 100;
assert.deepEqual(Object.fromEntries(Object.entries(offers).map(([id, p]) => [id, pix(p)])),
  {avulso:28.41,'colecao-vendas':189.91,'colecao-gestao':132.91,'colecao-tecnologia':132.91,'colecao-desenvolvimento':132.91,'colecao-fe-vida-sucesso':284.91,'catalogo-completo':662.15},
  'Pix 5% off padrão em todas as ofertas');
for (const id of ['colecao-vendas','colecao-gestao','colecao-tecnologia','colecao-desenvolvimento']) {
  const qtd = catalogo.books.filter(b => 'colecao-' + b.collection === id).length;
  assert.equal(Math.round(offers[id] / qtd * 100) / 100, 19.99, `${id} a R$ 19,99/livro`);
}
const apiCatalog = readFileSync(new URL('../api/_catalog.js', import.meta.url), 'utf8');
for (const [id, preco] of Object.entries(offers)) {
  assert.ok(apiCatalog.includes(`"${id}"`) && apiCatalog.includes(`"price_cents": ${Math.round(preco * 100)}`), `servidor cobra ${id} no padrão`);
}
const lib = readFileSync(new URL('./lib.js', import.meta.url), 'utf8');
assert.ok(lib.includes('export const precoPix'), 'Pix em centavos na tela');
assert.ok(!app.includes('*95') && !chatbot.includes('*95'), 'sem Pix em ponto flutuante');
assert.ok(lib.includes('price: local.price'), 'banco velho não muda preço na tela');
assert.ok(app.includes("useState('volume')"), 'catálogo abre ordenado 1-51');
console.log('storefront.test.mjs OK — 51 livros, capas/contracapas, preços e textos');

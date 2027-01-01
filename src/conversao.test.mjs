import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const app = readFileSync(new URL('./App.jsx', import.meta.url), 'utf8');
const lib = readFileSync(new URL('./Library.jsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
const catalogo = JSON.parse(readFileSync(new URL('./catalogo.json', import.meta.url), 'utf8'));

// Comece por aqui: 5 dores, livro de entrada real de cada coleção
for (const t of ['Comece por aqui','Qual é a sua dor hoje?','Quero vender mais','Quero organizar o dinheiro','Quero usar IA no negócio','Quero crescer como pessoa','Quero fortalecer fé e família']) assert.ok(app.includes(t), t);
for (const [colecao, livro] of [['vendas',3],['gestao',12],['tecnologia',18],['desenvolvimento',24],['fe-vida-sucesso',32]]) {
  const b = catalogo.books.find((x) => x.id === livro);
  assert.ok(b && b.collection === colecao, `${livro} em ${colecao}`);
}
// Barra fixa, confiança, FAQ, favoritos, carrinho esperando
for (const t of ['barra-compra-fixa','FaixaConfianca','Garantia de 7 dias','PerguntasFrequentes','Como recebo meu livro depois de pagar?','Preciso ter Kindle','O livro é um PDF que baixa?','FavoritosPage','/favoritos','CarrinhoEsperando','Seu carrinho está esperando','autor-video-slot']) assert.ok(app.includes(t), t);
assert.ok(css.includes('.barra-compra-fixa') && css.includes('body.com-barra-compra .chatbot'), 'barra fixa sem brigar com a bolinha');
// Avaliação real facilitada, sem nota inventada
assert.ok(app.includes('id="avaliar"') && lib.includes('Avaliar este livro'), 'convite de avaliação');
assert.ok(!/128 avaliações|1\.240 leitores|71% comprados/.test(app), 'sem prova inventada');
// Primeira tela com prova verdadeira
assert.ok(app.includes('51 livros · 2.401 páginas · prévia gratuita em todos · garantia de 7 dias'), 'prova verdadeira na primeira tela');
assert.equal(catalogo.books.reduce((a,b)=>a+b.pages,0), 2401);
console.log('conversao.test.mjs OK');

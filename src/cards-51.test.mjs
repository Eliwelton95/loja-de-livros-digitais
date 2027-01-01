import assert from 'node:assert';
import { readFileSync } from 'node:fs';

// Card aprovado pelo dono (print "Comece por aqui", Vol. 3) nos 51 livros.
const catalogo = JSON.parse(readFileSync(new URL('./catalogo.json', import.meta.url)));
const previas = JSON.parse(readFileSync(new URL('./previas-resumo.json', import.meta.url)));
const card = readFileSync(new URL('./LivroCard.jsx', import.meta.url), 'utf8');
const app = readFileSync(new URL('./App.jsx', import.meta.url), 'utf8');
const library = readFileSync(new URL('./Library.jsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

assert.equal(catalogo.books.length, 51, '51 livros');
const esperado = { vendas: [10, 199.9], gestao: [7, 139.9], tecnologia: [7, 139.9], desenvolvimento: [7, 139.9], 'fe-vida-sucesso': [20, 299.9] };
for (const [colecao, [qtd, preco]] of Object.entries(esperado)) {
  assert.equal(catalogo.books.filter((b) => b.collection === colecao).length, qtd, colecao + ' qtd');
  const oferta = catalogo.offers.find((o) => o.id === 'colecao-' + colecao);
  assert.equal(oferta.price, preco, colecao + ' preço da coleção no botão branco');
}
for (const b of catalogo.books) {
  assert.ok(b.title && b.description && b.cover, 'livro ' + b.id + ' título/descrição/capa');
  assert.equal(b.price, 29.9, 'livro ' + b.id + ' preço avulso');
  assert.ok(b.pages > 0, 'livro ' + b.id + ' páginas reais');
  assert.equal(b.chapters, previas[String(b.id)].sumario.length, 'livro ' + b.id + ' capítulos reais do sumário');
}

// Cara do card aprovado
for (const t of ['livro-card', 'BookCover', 'Ver este livro', 'Coleção com {qtd} livros', 'no Pix', 'Prévia gratuita', 'Favoritar', 'book.pages', 'book.chapters', 'book.description']) {
  assert.ok(card.includes(t), 'card contém: ' + t);
}
assert.ok(!/livro-card-info h3\{[^}]*line-clamp/.test(css), 'título do card sem corte');

// Usado em todas as grades de venda
assert.ok((app.match(/<LivroCard/g) || []).length >= 5, 'prateleiras, catálogo, favoritos, relacionados e quiz');
assert.ok(library.includes('<LivroCard'), 'biblioteca: complete sua trilha');
assert.ok(!app.includes('shelf-row'), 'sem prateleira lateral apertada');
assert.ok(!app.includes('grid grid-books'), 'sem grade antiga na loja');
// Comece por aqui mantém o visual aprovado
for (const t of ['comece-card', 'Comece por:', 'Ver este livro', 'Coleção com {qtd} livros']) assert.ok(app.includes(t), 'comece mantém: ' + t);

// Grade: 1 por linha no celular, 2–3 no desktop, folga para a bolinha
for (const t of ['.livros-grid{display:grid;grid-template-columns:minmax(0,1fr)', 'repeat(2,minmax(0,1fr))', 'repeat(3,minmax(0,1fr))', 'width:calc(100% - 36px)']) {
  assert.ok(css.includes(t), 'css: ' + t);
}
console.log('cards-51 ok: card aprovado em todos os 51, coleções e preços certos');

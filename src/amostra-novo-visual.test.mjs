import assert from 'node:assert';
import fs from 'node:fs';
const app = fs.readFileSync(new URL('./App.jsx', import.meta.url), 'utf8');
const css = fs.readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
const cat = JSON.parse(fs.readFileSync(new URL('./catalogo.json', import.meta.url), 'utf8'));
// amostra só no Vol. 37 com ?novo=1; página normal intacta
assert.match(app, /Number\(livro\[1\]\) === 37 && new URLSearchParams\(window\.location\.search\)\.get\('novo'\) === '1'/);
assert.match(app, /<BookPage bookId=\{Number\(livro\[1\]\)\} \/>/);
// formatos selecionáveis com checkout existente e preços do catálogo
for (const t of ['Livro digital','Coleção completa','Catálogo completo','/checkout?plan=avulso&book=','/checkout?plan=catalogo-completo','Garantia de 7 dias','Adicionar ao carrinho']) assert.ok(app.includes(t), t);
const preco = (id) => cat.offers.find((o) => o.id === id).price;
assert.equal(cat.books.find((b) => b.id === 37).price, 29.9);
assert.equal(preco('colecao-fe-vida-sucesso'), 299.9);
assert.equal(preco('catalogo-completo'), 697);
// desktop 3 colunas, celular 1 coluna
assert.match(css, /\.amostra-hero\{display:grid;grid-template-columns:minmax\(260px,360px\) minmax\(0,1fr\) 320px/);
assert.match(css, /@media\(max-width:760px\)\{\s*\.amostra-hero\{grid-template-columns:minmax\(0,1fr\)/);
console.log('amostra-novo-visual: ok');
// prova social só real: amostra sem nota/contagem inventada
const amostra = app.slice(app.indexOf('function BookPageSample'));
assert.ok(!/128 avalia|1\.240|5,0 ·/.test(amostra), 'sem prova inventada');
assert.match(app, /<AvaliacoesLivro book=\{book\} amostra \/>/);
assert.match(app, /não tem nota nem contagem inventada/);
// parcela real por formato (mínimo R$ 5): avulso 5x, coleção/catálogo 12x
assert.equal(Math.min(12, Math.floor(29.9 / 5)), 5);
assert.equal(Math.min(12, Math.floor(299.9 / 5)), 12);
assert.equal(Math.min(12, Math.floor(697 / 5)), 12);
assert.match(amostra, /cartão até \{parcelasDe\(f\.preco\)\}x/);
assert.match(amostra, /livro avulso até 5x; coleção e catálogo até 12x/);
// economia verdadeira e explicada por livro vs avulso
assert.equal(Math.round((1 - (299.9 / 20) / 29.9) * 1000) / 10, 49.8);
assert.equal(Math.round((1 - (697 / 51) / 29.9) * 1000) / 10, 54.3);
assert.match(amostra, /% menos que o avulso de/);
// bolinha não cobre Compartilhar no celular
assert.match(css, /\.amostra-acoes\{width:calc\(100% - 72px\);margin-inline:auto\}/);

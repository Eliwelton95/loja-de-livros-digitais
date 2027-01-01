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

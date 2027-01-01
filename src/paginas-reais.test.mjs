// Páginas reais da edição enriquecida: critério único da loja
// (~295 palavras por página digital, 51 livros). O banco tinha valores
// antigos/genéricos e as contracapas traziam o miolo impresso antigo;
// nenhum dos dois pode sobrescrever o catálogo do código.
import assert from 'node:assert';
import fs from 'node:fs';

const catalogo = JSON.parse(fs.readFileSync(new URL('./catalogo.json', import.meta.url), 'utf8'));
const esperado = [55,55,55,54,54,54,54,54,54,54,55,55,55,56,55,55,54,55,55,55,54,54,54,55,55,55,55,55,55,54,55,37,37,37,36,37,37,37,36,36,36,34,35,34,34,34,34,34,34,34,34];
assert.equal(catalogo.books.length, 51);
assert.deepEqual(catalogo.books.map((b) => b.pages), esperado, 'páginas do catálogo = edição enriquecida');
assert.equal(catalogo.books.find((b) => b.id === 34).pages, 37, 'Vol. 34 = 37 páginas');

const lib = fs.readFileSync(new URL('./lib.js', import.meta.url), 'utf8');
assert.ok(lib.includes('pages: local.pages'), 'tela usa páginas do catálogo, não do banco');
assert.ok(!lib.includes('pages: db.pages'), 'banco não sobrescreve páginas');

for (const b of catalogo.books) {
  const nn = String(b.id).padStart(2, '0');
  assert.ok(fs.existsSync(new URL(`../public/contracapas/${nn}-${b.slug}.jpg`, import.meta.url)), 'contracapa ' + b.id);
}
console.log('paginas-reais.test.mjs OK — 51 livros alinhados, Vol. 34 = 37');

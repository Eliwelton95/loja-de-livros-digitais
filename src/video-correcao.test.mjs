import assert from 'node:assert';
import fs from 'node:fs';
const css = fs.readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
const appCompleto = fs.readFileSync(new URL('./App.jsx', import.meta.url), 'utf8');
// página atual do livro (a amostra ?novo=1 fica fora desta conferência)
const app = appCompleto.split('// ---------------- AMOSTRA')[0];
const cat = JSON.parse(fs.readFileSync(new URL('./catalogo.json', import.meta.url), 'utf8'));
// contracapa inteira: contain, sem largura maior que a galeria
assert.match(css, /\.book-backcover-real\{width:min\(300px,100%\)!important/);
assert.match(css, /\.book-backcover-real \.book3d-cover\{[^}]*object-fit:contain!important/);
assert.match(css, /\.book-page \.gallery-main\{height:auto!important[^}]*overflow:visible!important/);
// prateleira celular: 2 cards inteiros na coluna segura, bolinha fora
assert.match(css, /\.shelf-card\{flex:0 0 calc\(\(100vw - 154px\)\/2\)!important\}/);
// prévia sem sobreposição: rodapé estático abaixo do texto
assert.match(css, /\.flipbook-page small\{position:static!important/);
// página do livro sem botões Comprar repetidos
assert.equal((app.match(/Comprar agora —/g) || []).length, 1, 'um único Comprar agora');
assert.ok(!app.includes('Comprar e ler —') && !app.includes('Comprar para continuar lendo —'));
const ordem = ['📖 Sinopse', '🎯 O que você vai aprender', '👤 Para quem é', 'Sinta o gostinho', 'Um livro resolve hoje', 'Da compra à leitura', '<AvaliacoesLivro book={book} />', 'Detalhes do produto', 'Da mesma coleção'];
let pos = -1;
for (const t of ordem) { const i = app.indexOf(t); assert.ok(i > pos, 'ordem da página: ' + t); pos = i; }
// 51 livros íntegros: capa, contracapa, prévia, preço padrão
const prev = JSON.parse(fs.readFileSync(new URL('./previas-resumo.json', import.meta.url), 'utf8'));
const pag = JSON.parse(fs.readFileSync(new URL('./primeiras-paginas.json', import.meta.url), 'utf8'));
assert.equal(cat.books.length, 51);
for (const b of cat.books) {
  const nn = String(b.id).padStart(2, '0');
  assert.ok(fs.existsSync(new URL(`../public/capas/${nn}-${b.slug}.jpg`, import.meta.url)), 'capa ' + b.id);
  assert.ok(fs.existsSync(new URL(`../public/contracapas/${nn}-${b.slug}.jpg`, import.meta.url)), 'contracapa ' + b.id);
  assert.ok(prev[b.id]?.sumario?.length, 'sumário prévia ' + b.id);
  assert.ok(pag[b.id]?.length, 'páginas prévia ' + b.id);
  assert.equal(b.price, 29.9, 'preço padrão ' + b.id);
}
console.log('video-correcao: ok');
// Fase 2: menu lateral cai na categoria/seção certa
assert.match(app, /window\.location\.href='\/\?cat='\+encodeURIComponent\(id\)\+'#catalogo'/);
assert.match(app, /history\.replaceState\(null,'','\/\?cat='\+encodeURIComponent\(id\)\+'#catalogo'\)/);
assert.match(css, /html\{scroll-padding-top:0!important\}/);
assert.match(css, /\.section\{content-visibility:visible!important/);
console.log('menu-categorias: ok');

// Polimento final: bolinha longe da prateleira, placeholder curto, título inteiro
assert.match(css, /\.shelf\{width:calc\(100vw - 124px\)!important/);
assert.ok(app.includes('placeholder="🔎 Sua dor: vender, fé..."'), 'placeholder cabe no celular');
assert.match(css, /\.shelf-card h3,\.book-card h3,\.catalog-card h3\{display:block!important;\s*-webkit-line-clamp:unset!important;overflow:visible!important/);
console.log('polimento-final: ok');

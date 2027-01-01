import assert from 'node:assert';
import fs from 'node:fs';
const app = fs.readFileSync(new URL('./App.jsx', import.meta.url), 'utf8');
const css = fs.readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
const cat = JSON.parse(fs.readFileSync(new URL('./catalogo.json', import.meta.url), 'utf8'));
const prev = JSON.parse(fs.readFileSync(new URL('./previas-resumo.json', import.meta.url), 'utf8'));
const pag = JSON.parse(fs.readFileSync(new URL('./primeiras-paginas.json', import.meta.url), 'utf8'));

// Novo visual é a página padrão de todos os livros; sem aviso de amostra/teste
assert.match(app, /else if \(livro\) page = <BookPage bookId=\{Number\(livro\[1\]\)\} \/>;/);
assert.equal((app.match(/function BookPage/g) || []).length, 1, 'uma única página do livro');
assert.ok(!app.includes('amostra-banner') && !app.includes('link de teste') && !app.includes('Ver a página atual'), 'sem aviso de amostra');
assert.ok(!app.includes("get('novo')"), '?novo=1 cai na mesma página, sem rota especial');
const pagina = app.slice(app.indexOf('function BookPage'));
for (const t of ['Livro digital', 'Coleção completa', 'Catálogo completo', 'Escolha como quer levar',
  '/checkout?plan=avulso&book=', "'/checkout?plan=' + encodeURIComponent(colOffer?.id || '')",
  '/checkout?plan=catalogo-completo', 'Garantia de 7 dias', 'Adicionar ao carrinho',
  'Detalhes do livro', 'Livros da mesma coleção', 'Capítulos deste livro',
  'Ler agora na biblioteca', 'Comparar com outro livro']) assert.ok(pagina.includes(t), t);
// atalhos do chatbot preservados
assert.ok(pagina.includes("params.get('previa') === '1'") && pagina.includes("params.get('comprar') === '1' && !liberado"));

// Formatos e preços verdadeiros por coleção (Pix 5% off, parcela mínima R$ 5)
const precoPix = (v) => Math.round(v * 95) / 100;
const parcelasDe = (v) => Math.max(1, Math.min(12, Math.floor(v / 5)));
const esperado = {
  vendas: { qtd: 10, preco: 199.9 }, gestao: { qtd: 7, preco: 139.9 },
  tecnologia: { qtd: 7, preco: 139.9 }, desenvolvimento: { qtd: 7, preco: 139.9 },
  'fe-vida-sucesso': { qtd: 20, preco: 299.9 },
};
assert.equal(cat.books.length, 51);
assert.equal(cat.collections.length, 5);
for (const [col, exp] of Object.entries(esperado)) {
  const livros = cat.books.filter((b) => b.collection === col);
  assert.equal(livros.length, exp.qtd, col);
  const oferta = cat.offers.find((o) => o.id === 'colecao-' + col);
  assert.equal(oferta.price, exp.preco, 'preço coleção ' + col);
  assert.ok(precoPix(oferta.price) > 0 && parcelasDe(oferta.price) === 12, 'pix/parcela ' + col);
  const porLivro = oferta.price / exp.qtd;
  const economia = Math.round((1 - porLivro / 29.9) * 1000) / 10;
  assert.ok(economia > 0 && economia < 100, 'economia verdadeira ' + col);
}
const bundle = cat.offers.find((o) => o.id === 'catalogo-completo');
assert.equal(bundle.price, 697);
assert.equal(precoPix(697), 662.15);
assert.equal(precoPix(29.9), 28.41);
assert.equal(parcelasDe(29.9), 5, 'avulso até 5x');
assert.match(pagina, /cartão até \{parcelasDe\(f\.preco\)\}x/);
assert.match(pagina, /% menos que o avulso de/);

// Varredura dos 51: capa, contracapa, prévia, sumário e dados reais presentes
for (const b of cat.books) {
  const nn = String(b.id).padStart(2, '0');
  assert.ok(fs.existsSync(new URL(`../public/capas/${nn}-${b.slug}.jpg`, import.meta.url)), 'capa ' + b.id);
  assert.ok(fs.existsSync(new URL(`../public/contracapas/${nn}-${b.slug}.jpg`, import.meta.url)), 'contracapa ' + b.id);
  assert.ok(prev[b.id]?.sumario?.length, 'sumário ' + b.id);
  assert.ok(pag[b.id]?.length, 'prévia ' + b.id);
  assert.equal(b.price, 29.9, 'preço avulso ' + b.id);
  for (const k of ['title', 'collection_name', 'pages', 'description', 'synopsis', 'audience']) assert.ok(b[k], k + ' ' + b.id);
  assert.ok(b.learn?.length, 'aprender ' + b.id);
  assert.ok(esperado[b.collection], 'coleção conhecida ' + b.id);
}

// Prova social só real em nenhum livro
assert.ok(!/128 avalia|1\.240|5,0 ·/.test(app), 'sem prova inventada');
assert.match(app, /<AvaliacoesLivro book=\{book\} \/>/);
assert.match(app, /não tem nota nem contagem inventada/);

// Layout: desktop 3 colunas, celular 1 coluna, bolinha fora dos botões
assert.match(css, /\.amostra-hero\{display:grid;grid-template-columns:minmax\(260px,360px\) minmax\(0,1fr\) 320px/);
assert.match(css, /@media\(max-width:760px\)\{\s*\.amostra-hero\{grid-template-columns:minmax\(0,1fr\)/);
assert.match(css, /\.amostra-acoes\{width:calc\(100% - 72px\);margin-inline:auto\}/);
console.log('novo-visual-51: ok');

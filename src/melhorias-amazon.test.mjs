import assert from 'node:assert';
import fs from 'node:fs';
const app = fs.readFileSync(new URL('./App.jsx', import.meta.url), 'utf8');
const css = fs.readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
const cat = JSON.parse(fs.readFileSync(new URL('./catalogo.json', import.meta.url), 'utf8'));
const pagina = app.slice(app.indexOf('function BookPage'));
// Galeria: swipe, pontinhos, favorito no aparelho, compartilhar, zoom com miniaturas
for (const t of ['onTouchStart','onTouchEnd','galeria-pontinhos','loja-favoritos-v1','Salvar nos favoritos','Compartilhar este livro','Toque para ampliar','zoom-miniaturas','Ver contracapa ampliada','pinça']) assert.ok(pagina.includes(t) || app.includes(t), t);
// De/Por verdadeiro: soma dos avulsos por coleção e catálogo
const esperado = { vendas:[10,199.9,299], gestao:[7,139.9,209.3], tecnologia:[7,139.9,209.3], desenvolvimento:[7,139.9,209.3], 'fe-vida-sucesso':[20,299.9,598] };
for (const [col,[qtd,preco,de]] of Object.entries(esperado)) {
  assert.equal(cat.books.filter(b=>b.collection===col).length,qtd,col);
  const o=cat.offers.find(x=>x.id==='colecao-'+col); assert.equal(o.price,preco,col);
  assert.equal(Math.round(qtd*29.9*100)/100,de,'De '+col);
  assert.ok(o.price<de,'economia '+col);
}
assert.equal(Math.round(51*29.9*100)/100,1524.9); assert.equal(cat.offers.find(o=>o.id==='catalogo-completo').price,697);
assert.ok(pagina.includes('dePor') && pagina.includes('comprando os') && pagina.includes('livros avulsos'));
assert.ok(!/cupom|% comprados|mais vendido|128 avalia|1\.240/.test(pagina), 'sem prova inventada');
// Botões separados e caixa de confiança
assert.ok(pagina.indexOf('Adicionar ao carrinho') < pagina.indexOf('Comprar agora'), 'adicionar antes de comprar');
for (const t of ['caixa-confianca','Vendido pela','Pagamento seguro','Garantia de 7 dias','Entrega digital','Leitura dentro da loja']) assert.ok(pagina.includes(t),t);
// Detalhes, autor, juntos, gostar
for (const t of ['detalhes-grade','páginas reais','capítulos','Português','Livro digital','Tempo de leitura','Sobre o autor','Ver todos os 51 livros','Leve junto e economize de verdade','Você também vai gostar','Você economiza']) assert.ok(pagina.includes(t),t);
assert.ok(!/ISBN|editora/i.test(pagina), 'sem ISBN/editora inventados');
// CSS celular: botões/confiança fora da bolinha, grade 2 colunas
assert.match(css,/\.amostra-compra \.btn-adicionar/);
assert.match(css,/\.detalhes-grade\{grid-template-columns:repeat\(2/);
console.log('melhorias-amazon: ok');

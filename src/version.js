// Fonte única da versão da LOJA DE LIVROS DIGITAIS.
// package.json deve ter exatamente APP_VERSION (teste trava divergência).
export const APP_VERSION = '2.5.0';
export const APP_VERSION_DATE = '2027-01-01';
export const VERSION_SEEN_KEY = 'loja-versao-vista';

export const CHANGELOG = [
  {
    version: '2.5.0', date: '2027-01-01', type: 'Recurso novo',
    title: 'Todos os livros com o card que você aprovou',
    items: [
      'Prateleiras, catálogo, busca, favoritos e sugestões agora mostram cada livro no card grande e legível do Comece por aqui.',
      'Capa, título inteiro, descrição, páginas, capítulos, preço e Pix em cada card, com botão Ver este livro e botão da coleção.',
      'Prévia gratuita, favorito e carrinho a um toque em cada livro, sem nada cortado no celular.',
    ],
  },
  {
    version: '2.4.0', date: '2027-01-01', type: 'Recurso novo',
    title: 'Loja feita para você decidir sem medo',
    items: [
      'Comece por aqui: escolha sua dor e vá direto ao livro certo, sem olhar os 51 de uma vez.',
      'Barra de compra fixa no celular na página do livro, com preço e Pix sempre à mão.',
      'Garantia, entrega, pagamento e suporte explicados em faixa de confiança e perguntas frequentes.',
      'Meus favoritos com preço e compra a um toque, e carrinho salvo esperando sem pressa.',
      'Convite para avaliar o livro lido, na página do livro e na sua biblioteca.',
    ],
  },
  {
    version: '2.3.0', date: '2027-01-01', type: 'Recurso novo',
    title: 'Página do livro ainda mais completa',
    items: [
      'Galeria que arrasta para o lado, com pontinhos, favorito salvo no aparelho e capa e contracapa ampliáveis.',
      'Preço De e Por na coleção e no catálogo, com a economia verdadeira explicada.',
      'Botões Adicionar ao carrinho e Comprar agora grandes e separados, com caixa de confiança da compra.',
      'Detalhes do livro em grade, sobre o autor, leve junto e economize e você também vai gostar.',
    ],
  },
  {
    version: '2.2.0', date: '2027-01-01', type: 'Recurso novo',
    title: 'Página do livro nova nos 51 livros',
    items: [
      'Página de cada livro refeita no padrão das grandes lojas: capa grande com contracapa e prévia, título, autor, páginas e capítulos reais.',
      'Escolha como quer levar na mesma página: livro avulso, coleção completa ou catálogo com os 51 livros, com preço, Pix e parcela de cada opção.',
      'Caixa de compra destacada, descrição, o que você vai aprender, capítulos, detalhes do livro e livros da mesma coleção.',
      'Avaliações só de leitores de verdade: sem nota nem contagem inventada.',
    ],
  },
  {
    version: '2.1.0', date: '2027-01-01', type: 'Recurso novo',
    title: 'Controle de versão completo',
    items: [
      'Número da versão visível no rodapé, no menu, na Minha Biblioteca e no painel do autor.',
      'Página Sobre e atualizações com o histórico do que mudou em cada versão.',
      'Aviso uma única vez quando a loja é atualizada neste aparelho, com botão Entendi.',
      'Cada pedido novo registra a versão da loja usada na compra.',
      'Informações dos 51 livros conferidas e republicadas com páginas reais.',
    ],
  },
  {
    version: 'Antes do controle', date: '2027-01-01', type: 'Correção',
    title: 'Correções do vídeo e do menu lateral',
    items: [
      'Prateleira, contracapa e prévia sem corte no celular.',
      'Página do livro organizada, sem blocos repetidos.',
      'Menu lateral caindo exatamente na categoria escolhida.',
    ],
  },
  {
    version: 'Antes do controle', date: '2026-12-29', type: 'Mudança grande',
    title: 'Loja no domínio definitivo, biblioteca e painel novos',
    items: [
      'Loja publicada em livros-digitais.setacorp.com.br.',
      'Minha Biblioteca e painel do autor com menu lateral organizado.',
      'Pagamento por Pix com 5% off, cartão em até 12x sem juros ou boleto.',
      'Preço e desconto no Pix no mesmo padrão em todas as coleções.',
      'Logo e conteúdo centralizados, capas na primeira tela e bolinha do chat sem cobrir botões.',
    ],
  },
  {
    version: 'Antes do controle', date: '2026-12-27', type: 'Correção',
    title: 'Capas, coleções e botões no celular',
    items: ['Capas inteiras, coleções organizadas e botões sem corte.'],
  },
  {
    version: 'Antes do controle', date: '2026-12-24', type: 'Recurso novo',
    title: 'Loja instalável e compartilhamento',
    items: ['Aplicativo instalável no celular e no computador.', 'Compartilhar a loja, cada livro e cada coleção.'],
  },
];

export function compareVersions(a, b) {
  const pa = String(a || '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = String(b || '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i += 1) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0) ? 1 : -1;
  }
  return 0;
}

export function shouldShowUpdateNotice(lastSeen, current = APP_VERSION) {
  if (!lastSeen) return false; // primeira visita: não fingir atualização
  return compareVersions(current, lastSeen) > 0;
}

export const currentChangelog = () => CHANGELOG.find((e) => e.version === APP_VERSION);
export const versionLabel = () => `Versão ${APP_VERSION}`;

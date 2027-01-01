import { coverFallback, coverSrc } from './lib.js';

/**
 * Capa em formato de livro físico, limpa e reta:
 * capa frontal plana, lombada fina à esquerda, bloco de páginas
 * reto à direita e sombra suave. Sem laterais abauladas/warp.
 * O espaço da profundidade já está reservado no aspect-ratio,
 * então nada desloca o layout durante o carregamento.
 */
export function BookCover({ book, alt, className = '', loading = 'lazy' }) {
  const altFinal = alt ?? `Capa do livro ${book?.title || ''}`.trim();
  return (
    <span className={`book3d ${className}`.trim()}>
      <span className="book3d-pages" aria-hidden="true" />
      <img
        draggable={false}
        width="800"
        height="1280"
        loading={loading}
        decoding="async"
        className="book3d-cover"
        src={coverSrc(book)}
        onError={coverFallback}
        alt={altFinal}
      />
      <span className="book3d-spine" aria-hidden="true" />
      <span className="book3d-sheen" aria-hidden="true" />
    </span>
  );
}

const COLLECTION_COLORS = {
  vendas: ['#075985', '#0ea5e9', '#f59e0b'],
  gestao: ['#14532d', '#16a34a', '#eab308'],
  tecnologia: ['#312e81', '#2563eb', '#06b6d4'],
  desenvolvimento: ['#365314', '#65a30d', '#f59e0b'],
  'fe-vida-sucesso': ['#713f12', '#b45309', '#facc15'],
};

// ?v= força baixar a contracapa com páginas reais (imagem antiga fica em cache por dias)
export const backCoverSrc = (book) => `/contracapas/${String(book.id).padStart(2,'0')}-${book.slug}.jpg?v=paginas-reais-20270101`;
const colorsFor = (book) => COLLECTION_COLORS[book?.collection] || ['#12365d', '#1677c8', '#f59e0b'];

function shorten(text = '', limit = 430) {
  const clean = String(text).replace(/\s+/g, ' ').trim();
  if (clean.length <= limit) return clean;
  const cut = clean.slice(0, limit);
  const sentence = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  if (sentence > limit * 0.62) return cut.slice(0, sentence + 1);
  return `${cut.slice(0, cut.lastIndexOf(' ')).trim()}…`;
}

/**
 * Vitrine 3D da página de venda: o livro aparece de lado, com a
 * capa frontal em perspectiva, lombada legível à esquerda, bloco
 * de páginas e sombra no chão — como um livro físico fotografado.
 */
export function BookShowcase3D({ book, author = '', alt = '' }) {
  const [dark, main, accent] = colorsFor(book);
  return (
    <div
      className="book-showcase"
      role="img"
      aria-label={alt || `Livro ${book.title} em formato físico, visto de lado`}
      style={{ '--book-dark': dark, '--book-main': main, '--book-accent': accent }}
    >
      <div className="book-showcase-object" aria-hidden="true">
        <span className="book-showcase-backboard" />
        <span className="book-showcase-pageblock" />
        <span className="book-showcase-top" />
        <span className="book-showcase-bottom" />
        <span className="book-showcase-pages" />
        <span className="book-showcase-spine">
          <img draggable={false} src={coverSrc(book)} onError={coverFallback} alt="" />
          <span className="book-showcase-spine-text">
            <b>{book.title}</b>
            <small>{author}</small>
          </span>
          <i>LOJA DE LIVROS DIGITAIS</i>
        </span>
        <span className="book-showcase-front">
          <img
            draggable={false}
            width="800"
            height="1280"
            loading="eager"
            decoding="async"
            src={coverSrc(book)}
            onError={coverFallback}
            alt=""
          />
          <span className="book-showcase-front-shade" />
        </span>
      </div>
      <span className="book-showcase-shadow" aria-hidden="true" />
    </div>
  );
}

/**
 * Contracapa gerada dos dados reais de cada livro do catálogo:
 * título, sinopse, aprendizados, público, autor, coleção e volume.
 * Funciona para os 51 livros sem depender de imagem externa.
 */
export function BookBackCover({ book, author = '' }) {
  return (
    <span className="book3d book-backcover-real">
      <span className="book3d-pages" aria-hidden="true" />
      <img draggable={false} width="560" height="896" loading="lazy" decoding="async"
        className="book3d-cover" src={backCoverSrc(book)}
        alt={`Contracapa de ${book.title}: ${shorten(book.synopsis || book.description, 160)}`} />
      <span className="book3d-spine" aria-hidden="true" />
    </span>
  );
}

export function BookBackThumb({ book }) {
  return <img draggable={false} width="560" height="896" loading="eager" decoding="async" className="gallery-back-img" src={backCoverSrc(book)} alt="" aria-hidden="true" />;
}

import { useEffect, useState } from 'react';
import catalogo from './catalogo.json';
import { BookCover } from './BookCover.jsx';
import { fmtBRL, precoPix, track } from './lib.js';

// Card único aprovado pelo dono no "Comece por aqui" (print do Vol. 3,
// 01/01/2027), aplicado aos 51 livros em toda grade da loja:
// capa real à esquerda, título inteiro, descrição verdadeira, preço/Pix
// em laranja, botão azul "Ver este livro" e botão branco da coleção.
const FAV_KEY = 'loja-favoritos-v1';
const CART_KEY = 'appfacil-cart-v1';
const readIds = (key) => { try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v.filter(Number.isFinite) : []; } catch { return []; } };
const writeIds = (key, ids, event) => { try { localStorage.setItem(key, JSON.stringify([...new Set(ids)])); } catch {} window.dispatchEvent(new Event(event)); };
export const readFavs = () => readIds(FAV_KEY);
export const writeFavs = (ids) => writeIds(FAV_KEY, ids, 'loja-favoritos');
export const addToCart = (id) => writeIds(CART_KEY, [...readIds(CART_KEY), id], 'appfacil-cart');

export function useFavs() {
  const [ids, setIds] = useState(readFavs);
  useEffect(() => {
    const f = () => setIds(readFavs());
    window.addEventListener('loja-favoritos', f);
    window.addEventListener('storage', f);
    return () => { window.removeEventListener('loja-favoritos', f); window.removeEventListener('storage', f); };
  }, []);
  return ids;
}

export function LivroCard({ book, onColecao, onAviso, compareIds, onCompare, mostrarCarrinho = true, acoesExtras = null }) {
  const favIds = useFavs();
  const favorito = favIds.includes(book.id);
  const info = catalogo.collections.find((c) => c.id === book.collection);
  const oferta = catalogo.offers.find((o) => o.id === 'colecao-' + book.collection);
  const qtd = catalogo.books.filter((b) => b.collection === book.collection).length;
  const alternarFavorito = () => {
    writeFavs(favorito ? favIds.filter((id) => id !== book.id) : [...favIds, book.id]);
    onAviso?.(favorito ? 'Removido dos favoritos deste aparelho' : '❤️ ' + book.title + ' salvo nos favoritos');
    track('favorite_toggle', { book_id: book.id, favorite: !favorito, source: 'card' });
  };
  return (
    <article className="livro-card">
      <div className="livro-card-topo">
        <a className="livro-card-capa" href={'/livro/' + book.id} aria-label={'Ver ' + book.title}>
          <BookCover book={book} className="book3d-livro-card" alt={'Capa de ' + book.title} />
        </a>
        <div className="livro-card-info">
          <span className="livro-card-colecao">{info?.icone} {book.collection_name}</span>
          <h3><a href={'/livro/' + book.id}>{book.title}</a></h3>
          <p className="livro-card-meta">Vol. {book.id} · {book.pages} páginas{book.chapters ? ' · ' + book.chapters + ' capítulos' : ''} · Leitura digital</p>
          <p className="livro-card-desc">{book.description}</p>
          <p className="livro-card-preco">{fmtBRL(book.price)} · {fmtBRL(precoPix(book.price))} no Pix</p>
        </div>
      </div>
      <div className="livro-card-acoes">
        <a className="btn btn-gold" href={'/livro/' + book.id} onClick={() => track('book_view', { book_id: book.id, collection: book.collection, source: 'card' })}>Ver este livro</a>
        {oferta && (onColecao
          ? <button type="button" className="btn btn-ghost" onClick={() => onColecao(oferta)}>Coleção com {qtd} livros · {fmtBRL(oferta.price)}</button>
          : <a className="btn btn-ghost" href={'/checkout?plan=' + encodeURIComponent(oferta.id)}>Coleção com {qtd} livros · {fmtBRL(oferta.price)}</a>)}
        <div className="livro-card-mini">
          <a href={'/livro/' + book.id + '?previa=1'}>👀 Prévia gratuita</a>
          <button type="button" aria-pressed={favorito} aria-label={(favorito ? 'Remover ' : 'Salvar ') + book.title + ' nos favoritos'} onClick={alternarFavorito}>{favorito ? '❤️ Favorito' : '🤍 Favoritar'}</button>
          {mostrarCarrinho && <button type="button" aria-label={'Adicionar ' + book.title + ' ao carrinho'} onClick={() => { addToCart(book.id); onAviso?.('🛒 ' + book.title + ' entrou no carrinho'); }}>＋ Carrinho</button>}
          {onCompare && <button type="button" aria-pressed={compareIds?.includes(book.id)} onClick={() => onCompare(book)}>{compareIds?.includes(book.id) ? '✓ Comparando' : '⇄ Comparar'}</button>}
        </div>
        {acoesExtras}
      </div>
    </article>
  );
}

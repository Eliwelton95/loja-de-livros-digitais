import { Suspense, lazy, memo, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import catalogo from './catalogo.json';
const Admin = lazy(() => import('./Admin.jsx'));
const Biblioteca = lazy(() => import('./Library.jsx').then((m) => ({ default: m.Biblioteca })));
const Leitor = lazy(() => import('./Library.jsx').then((m) => ({ default: m.Leitor })));
const Checkout = lazy(() => import('./Checkout.jsx'));
import { BookBackCover, BookBackThumb, BookCover, BookShowcase3D, backCoverSrc } from './BookCover.jsx';
import { InstallBanner } from './pwa.jsx';
import { Chatbot } from './Chatbot.jsx';
import { versionLabel } from './version.js';
import { AboutUpdates, VersionNotice } from './version.jsx';
import { fmtBRL, uuid, insertRow, track, fetchCatalogFromSupabase, supabaseConfigured, getCustomerSession, fetchMyEmail, fetchMyEntitlements, entitledBookIds, mergeBooks, mergeOffers, precoPix, coverSrc, getCachedStoreSettings, fetchStoreSettings, parseAuthCallback, authCallbackIntent } from './lib.js';
import { searchBooks, suggestBooks, recommendBooks, readingEstimate, rememberViewed, readViewed, rememberSearch, readRecentSearches, readCompare, writeCompare } from './discovery.js';

// WhatsApp editável no /admin (Configurações); padrão: número comercial LOJA DE LIVROS DIGITAIS.
const waNumber = () => String(getCachedStoreSettings()?.whatsapp || catalogo.whatsapp).replace(/\D/g, '');
const waDisplay = () => getCachedStoreSettings()?.whatsapp_display || catalogo.whatsapp_display;
const waLink = (text) => `https://wa.me/${waNumber()}?text=${encodeURIComponent(text)}`;
const CART_KEY='appfacil-cart-v1';
const LOGO_SIZE={width:1000,height:320};
const sameJson=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const readCart=()=>{try{const v=JSON.parse(localStorage.getItem(CART_KEY)||'[]');return Array.isArray(v)?v.filter(Number.isFinite):[]}catch{return[]}};
const writeCart=(ids)=>{try{localStorage.setItem(CART_KEY,JSON.stringify([...new Set(ids)]))}catch{}window.dispatchEvent(new Event('appfacil-cart'))};
const addToCart=(id)=>{writeCart([...readCart(),id]);};
const FAV_KEY='loja-favoritos-v1';
const readFavs=()=>{try{const v=JSON.parse(localStorage.getItem(FAV_KEY)||'[]');return Array.isArray(v)?v.filter(Number.isFinite):[]}catch{return[]}};
const writeFavs=(ids)=>{try{localStorage.setItem(FAV_KEY,JSON.stringify([...new Set(ids)]))}catch{}window.dispatchEvent(new Event('loja-favoritos'))};
function useFavs(){const [ids,setIds]=useState(readFavs);useEffect(()=>{const f=()=>setIds(readFavs());window.addEventListener('loja-favoritos',f);window.addEventListener('storage',f);return()=>{window.removeEventListener('loja-favoritos',f);window.removeEventListener('storage',f)}},[]);return ids}
function useCart(){const [ids,setIds]=useState(readCart);useEffect(()=>{const f=()=>setIds(readCart());window.addEventListener('appfacil-cart',f);window.addEventListener('storage',f);return()=>{window.removeEventListener('appfacil-cart',f);window.removeEventListener('storage',f)}},[]);return ids}

function ShareStore({className='share-store-btn',book=null,collection=null}){
  const [open,setOpen]=useState(false); const [copiado,setCopiado]=useState(false);
  const origem=window.location.origin; const url=book?`${origem}/livro/${book.id}`:collection?`${origem}/?cat=${collection.id}#catalogo`:origem;
  const texto=book?`Olha esse livro: "${book.title}" (Vol. ${book.id}) da LOJA DE LIVROS DIGITAIS, com prévia gratuita e leitura na Minha Biblioteca.`:collection?`Coleção ${collection.nome} da LOJA DE LIVROS DIGITAIS: livros práticos com prévia gratuita e leitura na Minha Biblioteca.`:'Conheça a LOJA DE LIVROS DIGITAIS: 51 livros práticos de vendas, gestão, tecnologia, fé e família, com prévia gratuita e leitura estilo Kindle na Minha Biblioteca.';
  const compartilhar=async()=>{
    track('share_store_click',{source:book?'compartilhar-livro':'compartilhar-loja',book_id:book?.id});
    if(navigator.share){try{await navigator.share({title:book?book.title:collection?`Coleção ${collection.nome}`:'LOJA DE LIVROS DIGITAIS',text:texto,url});return}catch{/* cancelado: abre as opções */}}
    setOpen((v)=>!v);
  };
  const copiar=async()=>{try{await navigator.clipboard.writeText(url);setCopiado(true);setTimeout(()=>setCopiado(false),2000)}catch{}};
  const redes=[
    ['💬 WhatsApp',`https://wa.me/?text=${encodeURIComponent(texto+' '+url)}`],
    ['📘 Facebook',`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`],
    ['✈️ Telegram',`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(texto)}`],
    ['𝕏 Postar',`https://twitter.com/intent/tweet?text=${encodeURIComponent(texto)}&url=${encodeURIComponent(url)}`],
  ];
  return <span className="share-store">
    <button type="button" className={className} onClick={compartilhar} aria-expanded={open} aria-label={book?`Compartilhar o livro ${book.title}`:collection?`Compartilhar a coleção ${collection.nome}`:"Compartilhar a loja nas redes sociais"}>↗ {book?'Compartilhar este livro':collection?'Compartilhar esta coleção':'Compartilhar a loja'}</button>
    {open&&<span className="share-menu" role="menu" aria-label="Compartilhar nas redes">
      {redes.map(([nome,href])=><a key={nome} role="menuitem" href={href} target="_blank" rel="noreferrer" onClick={()=>track('share_store_network',{source:nome})}>{nome}</a>)}
      <button type="button" role="menuitem" onClick={copiar}>{copiado?'✅ Link copiado':'🔗 Copiar link'}</button>
    </span>}
  </span>;
}

function SocialProof(){
  const [compras,setCompras]=useState([]); const [idx,setIdx]=useState(0); const [visivel,setVisivel]=useState(false);
  useEffect(()=>{if(sessionStorage.getItem('social-proof-visto'))return;let vivo=true;fetch('/api/social-proof').then(r=>r.json()).then(d=>{if(vivo&&Array.isArray(d.compras))setCompras(d.compras)}).catch(()=>{});return()=>{vivo=false}},[]);
  useEffect(()=>{if(!compras.length||sessionStorage.getItem('social-proof-visto'))return;const mostrar=setTimeout(()=>{sessionStorage.setItem('social-proof-visto','1');setVisivel(true)},6000);const sumir=setTimeout(()=>setVisivel(false),12000);return()=>{clearTimeout(mostrar);clearTimeout(sumir)}},[compras.length]);
  if(!compras.length||!visivel)return null;
  const c=compras[idx%compras.length];
  const horas=Math.max(1,Math.round((Date.now()-new Date(c.quando).getTime())/3600000));
  const tempo=horas<24?`há ${horas} ${horas===1?'hora':'horas'}`:`há ${Math.round(horas/24)} ${Math.round(horas/24)===1?'dia':'dias'}`;
  return <div className="social-proof" role="status"><span className="social-proof-icon" aria-hidden="true">🛍️</span><p><strong>{c.nome}</strong> comprou <strong>{c.item}</strong><small>Compra confirmada · {tempo}</small></p><button type="button" aria-label="Fechar aviso" onClick={()=>setVisivel(false)}>✕</button></div>;
}
function AvaliacoesLivro({book}){
  const [lista,setLista]=useState(null); const [nome,setNome]=useState(''); const [estrelas,setEstrelas]=useState(5); const [texto,setTexto]=useState(''); const [msg,setMsg]=useState('');
  useEffect(()=>{let vivo=true;(async()=>{try{const {supabaseRest}=await import('./lib.js');const res=await supabaseRest(`book_reviews?select=name,stars,comment,created_at&book_id=eq.${book.id}&approved=eq.true&order=created_at.desc&limit=20`);const data=res.ok?await res.json():[];if(vivo)setLista(Array.isArray(data)?data:[])}catch{if(vivo)setLista([])}})();return()=>{vivo=false}},[book.id]);
  const enviar=async(e)=>{e.preventDefault();try{const {insertRow}=await import('./lib.js');const r=await insertRow('book_reviews',{book_id:book.id,name:nome.trim(),stars:estrelas,comment:texto.trim(),approved:false});if(r!=='supabase')throw new Error(r);setMsg('✅ Obrigado! Sua avaliação foi enviada e aparece após aprovação.');setNome('');setTexto('')}catch{setMsg('Não foi possível enviar agora. Tente de novo em instantes.')}};
  const media=lista&&lista.length?(lista.reduce((s,r)=>s+r.stars,0)/lista.length):0;
  return <section className="card reviews" id="avaliar" aria-label="Avaliações de leitores">
    <h2>Avaliações de leitores</h2>
    <p className="section-sub">Já leu este livro? Sua avaliação de verdade ajuda o próximo leitor a escolher sem medo. Ela aparece aqui depois de aprovada, do jeito que você escreveu.</p>
    {lista===null?<p>Carregando avaliações…</p>:lista.length===0?<p>'Este livro ainda não tem avaliação de leitor publicada. Aqui não tem nota nem contagem inventada: quando um leitor de verdade avaliar e a avaliação for aprovada, ela aparece nesta seção.'</p>:<>
      <p className="reviews-media">{'★'.repeat(Math.round(media))}{'☆'.repeat(5-Math.round(media))} <strong>{media.toFixed(1)}</strong> · {lista.length} {lista.length===1?'avaliação':'avaliações'}</p>
      {lista.map((r,i)=><article key={i} className="review"><p>{'★'.repeat(r.stars)}{'☆'.repeat(5-r.stars)} <strong>{r.name}</strong></p>{r.comment&&<p>{r.comment}</p>}</article>)}
    </>}
    <form className="review-form" onSubmit={enviar}>
      <h3>Você já leu? Avalie</h3>
      <div className="review-stars" role="radiogroup" aria-label="Sua nota">{[1,2,3,4,5].map(n=><button type="button" key={n} aria-label={`${n} estrelas`} aria-pressed={estrelas===n} onClick={()=>setEstrelas(n)}>{n<=estrelas?'★':'☆'}</button>)}</div>
      <input required minLength={2} maxLength={80} value={nome} onChange={e=>setNome(e.target.value)} placeholder="Seu nome" aria-label="Seu nome" />
      <textarea maxLength={600} value={texto} onChange={e=>setTexto(e.target.value)} placeholder="O que esse livro mudou pra você?" aria-label="Seu comentário" rows={3} />
      <button className="btn btn-gold" type="submit">Enviar avaliação</button>
      {msg&&<p role="status">{msg}</p>}
    </form>
  </section>;
}

function StoreHeader({busca,setBusca,onCategoria,cartCount,onCart,settings,books=catalogo.books}){
 const loja=settings===undefined?getCachedStoreSettings():settings;
 const [q,setQ]=useState(busca||'');
 const [menuOpen,setMenuOpen]=useState(false);
 const [installHint,setInstallHint]=useState('');
 const [searchFocus,setSearchFocus]=useState(false);
 const [activeSuggestion,setActiveSuggestion]=useState(-1);
 const [recentSearches,setRecentSearches]=useState(readRecentSearches);
 useEffect(()=>{setQ(busca||'')},[busca]);
 const suggestions=useMemo(()=>q.trim().length>=2?suggestBooks(books,q,6):[],[books,q]);
 const showSuggestions=searchFocus&&(suggestions.length>0||(!q.trim()&&recentSearches.length>0));
 const menuBtnRef=useRef(null); const drawerRef=useRef(null); const closeBtnRef=useRef(null);
 const counts=Object.fromEntries(catalogo.collections.map(c=>[c.id,catalogo.books.filter(b=>b.collection===c.id).length]));
 const closeMenu=()=>{setMenuOpen(false);setInstallHint('');menuBtnRef.current?.focus()};
 useEffect(()=>{
   if(!menuOpen)return;
   const prev=document.body.style.overflow; const prevHtml=document.documentElement.style.overflow;
   document.body.style.overflow='hidden'; document.documentElement.style.overflow='hidden';
   const t=setTimeout(()=>closeBtnRef.current?.focus(),30);
   const onKey=(e)=>{
     if(e.key==='Escape'){e.preventDefault();closeMenu()}
     if(e.key==='Tab'&&drawerRef.current){
       const els=[...drawerRef.current.querySelectorAll('a[href],button:not([disabled])')].filter(el=>el.offsetParent!==null);
       if(!els.length)return;
       const first=els[0],last=els[els.length-1];
       if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
       else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
     }
   };
   window.addEventListener('keydown',onKey);
   return()=>{clearTimeout(t);document.body.style.overflow=prev;document.documentElement.style.overflow=prevHtml;window.removeEventListener('keydown',onKey)};
 },[menuOpen]);
 const submit=(e)=>{e.preventDefault(); rememberSearch(q); setRecentSearches(readRecentSearches()); setSearchFocus(false);
   if(activeSuggestion>=0&&suggestions[activeSuggestion]){window.location.href='/livro/'+suggestions[activeSuggestion].id;return}
   if(setBusca){setBusca(q);document.getElementById('catalogo')?.scrollIntoView({behavior:'smooth'})} else window.location.href='/?q='+encodeURIComponent(q)};
 const searchKey=(e)=>{
   if(e.key==='ArrowDown'&&suggestions.length){e.preventDefault();setActiveSuggestion((v)=>(v+1)%suggestions.length)}
   else if(e.key==='ArrowUp'&&suggestions.length){e.preventDefault();setActiveSuggestion((v)=>(v-1+suggestions.length)%suggestions.length)}
   else if(e.key==='Escape'){setSearchFocus(false);setActiveSuggestion(-1)}
 };
 const goSection=(id)=>{
   setMenuOpen(false);
   if(setBusca){const ir=()=>document.getElementById(id)?.scrollIntoView({behavior:'auto',block:'start'});requestAnimationFrame(()=>setTimeout(ir,60));setTimeout(ir,450)}
   else window.location.href='/#'+id;
 };
 const goCollection=(id)=>{
   setMenuOpen(false);
   if(onCategoria){requestAnimationFrame(()=>setTimeout(()=>onCategoria(id),60))}
   else window.location.href='/?cat='+encodeURIComponent(id)+'#catalogo';
 };
 const openCart=()=>{setMenuOpen(false);onCart&&onCart()};
 const installApp=async()=>{
   const promptEvent=window.__appfacilInstallPrompt;
   if(promptEvent){
     setMenuOpen(false);
     try{await promptEvent.prompt();await promptEvent.userChoice}catch{}
     window.__appfacilInstallPrompt=null;
     return;
   }
   const ua=navigator.userAgent||'';
   const ios=/iphone|ipad|ipod/i.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
   setInstallHint(ios
     ?'No iPhone/iPad: toque em Compartilhar ⬆ → Adicionar à Tela de Início → Adicionar.'
     :/android/i.test(ua)
       ?'No Android: toque no menu ⋮ do navegador → Instalar aplicativo / Adicionar à tela inicial.'
       :'No PC (Chrome/Edge): clique no ícone de instalar na barra de endereço ou no menu ⋮ → Instalar aplicativo.');
 };
 return <div className="store-head-wrap"><header className="store-head">
  <button ref={menuBtnRef} type="button" className="menu-btn" onClick={()=>setMenuOpen(true)} aria-label="Abrir menu de seções e categorias" aria-expanded={menuOpen} aria-controls="menu-lateral"><span aria-hidden="true">☰</span><span className="menu-btn-text">Menu</span></button>
  <a className="brand store-brand" href="/" aria-label="LOJA DE LIVROS DIGITAIS — loja especialista em livros"><img draggable={false} {...LOGO_SIZE} loading="eager" decoding="async" src="/logo-appfacil-livros.png" alt="LOJA DE LIVROS DIGITAIS"/></a>
  <div className="deliver-box"><span>Entrega digital</span><strong>Na Minha Biblioteca</strong></div>
  <div className="store-search-wrap">
  <form className="store-search" onSubmit={submit} role="search">
    <select aria-label="Categoria" onChange={(e)=>onCategoria&&onCategoria(e.target.value)} defaultValue="todas"><option value="todas">Todos</option>{catalogo.collections.map(c=><option key={c.id} value={c.id}>{c.nome}</option>)}</select>
    <input value={q} onFocus={()=>setSearchFocus(true)} onBlur={()=>setTimeout(()=>setSearchFocus(false),160)} onKeyDown={searchKey}
      onChange={(e)=>{setQ(e.target.value);setActiveSuggestion(-1);setBusca&&setBusca(e.target.value)}}
      placeholder="Busque: vender, lucro, fé..." aria-label="Buscar livros por assunto"
      role="combobox" aria-expanded={showSuggestions} aria-controls="busca-sugestoes" aria-autocomplete="list"
      aria-activedescendant={activeSuggestion>=0?'sugestao-'+suggestions[activeSuggestion]?.id:undefined}/>
    <button aria-label="Buscar">⌕</button>
  </form>
  {showSuggestions&&<div className="search-suggestions" id="busca-sugestoes" role="listbox" aria-label="Sugestões de livros">
    {!q.trim()&&<><p>Buscas recentes</p>{recentSearches.map((term)=><button type="button" key={term} onMouseDown={(e)=>{e.preventDefault();setQ(term);setBusca&&setBusca(term);rememberSearch(term);document.getElementById('catalogo')?.scrollIntoView({behavior:'smooth'})}}>↺ {term}</button>)}</>}
    {suggestions.map((b,i)=><a key={b.id} id={'sugestao-'+b.id} role="option" aria-selected={i===activeSuggestion} className={i===activeSuggestion?'active':''}
      href={'/livro/'+b.id} onMouseEnter={()=>setActiveSuggestion(i)}>
      <BookCover book={b} className="book3d-suggestion" alt="" />
      <span><strong>{b.title}</strong><small>{b.collection_name} · Vol. {b.id} · {b.pages} páginas</small></span>
      <b>{fmtBRL(b.price)}</b></a>)}
    {q.trim()&&<small className="search-suggestions-foot">Enter vê todos os resultados · ↑ ↓ navega nas sugestões</small>}
  </div>}
  </div>
  <nav className="store-actions" aria-label="Conta e carrinho">
    <a className="account-link" href="/minha-biblioteca" aria-label="Conta e Minha Biblioteca"><span className="account-icon" aria-hidden="true">👤</span><span className="account-text">Olá, leitor</span><strong className="account-text">Conta e Biblioteca</strong><span className="account-label" aria-hidden="true">Conta</span></a>
    <a className="offers-link" href="/#ofertas"><span>Entrega digital</span><strong>e Ofertas</strong></a>
    <button className="cart-btn" onClick={onCart} aria-label={`Abrir carrinho, ${cartCount} ${cartCount===1?'item':'itens'}`}>🛒<b>{cartCount}</b><span>Carrinho</span></button>
  </nav></header>
  <div className="benefits" aria-label="Benefícios da loja"><span>⚡ Entrega digital após a confirmação</span><span>👀 Prévia gratuita em todos os livros</span><span>💳 Pix com 5% off, cartão em até 12x sem juros ou boleto, via Asaas</span>{loja?.aviso_loja ? <span>📣 {loja.aviso_loja}</span> : <span className="benefits-placeholder" aria-hidden="true">📣</span>}</div>
  {menuOpen&&createPortal(<div className="menu-backdrop" onClick={closeMenu}>
   <aside id="menu-lateral" ref={drawerRef} className="menu-drawer" onClick={e=>e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Menu de seções e categorias">
    <div className="menu-drawer-head">
      <div><span>Olá, leitor 👋</span><strong>Seções e categorias</strong></div>
      <button ref={closeBtnRef} type="button" className="menu-close" onClick={closeMenu} aria-label="Fechar menu">✕</button>
    </div>
    <a className="menu-logo" href="/" onClick={()=>setMenuOpen(false)} aria-label="LOJA DE LIVROS DIGITAIS — início"><img draggable={false} {...LOGO_SIZE} loading="eager" decoding="async" src="/logo-appfacil-livros.png" alt="LOJA DE LIVROS DIGITAIS"/></a>
    <nav className="menu-nav" aria-label="Seções da loja">
      <a href="/" onClick={()=>setMenuOpen(false)}><span>🏠 Início</span><span aria-hidden="true">›</span></a>
      <a href="/?buscar=1#catalogo" onClick={()=>setMenuOpen(false)}><span>🔎 Buscar</span><span aria-hidden="true">›</span></a>
      <button type="button" onClick={()=>goSection('catalogo')}><span>📚 Catálogo completo</span><em>{catalogo.books.length} livros</em></button>
      <p className="menu-heading">Categorias</p>
      {catalogo.collections.map(c=><button key={c.id} type="button" onClick={()=>goCollection(c.id)}><span>{c.icone} {c.nome}</span><em>{counts[c.id]} {counts[c.id]===1?'livro':'livros'}</em></button>)}
      <p className="menu-heading">Sua loja</p>
      <button type="button" onClick={()=>goSection('ofertas')}><span>🏷️ Ofertas</span><span aria-hidden="true">›</span></button>
      <button type="button" onClick={()=>goSection('comece')}><span>🎯 Comece por aqui</span><span aria-hidden="true">›</span></button>
      <button type="button" onClick={()=>goSection('quiz')}><span>🧭 Quiz de leitura</span><span aria-hidden="true">›</span></button>
      <a href="/favoritos"><span>❤️ Meus favoritos</span><span aria-hidden="true">›</span></a>
      <a href="/minha-biblioteca"><span>📖 Minha Biblioteca</span><span aria-hidden="true">›</span></a>
      <a href="/minha-biblioteca"><span>👤 Conta</span><span aria-hidden="true">›</span></a>
      <button type="button" onClick={openCart}><span>🛒 Carrinho</span><em>{cartCount} {cartCount===1?'item':'itens'}</em></button>
      <button type="button" onClick={installApp}><span>📲 Instalar aplicativo</span><span aria-hidden="true">›</span></button>
      {installHint&&<p className="menu-install-hint" role="status">{installHint}</p>}
      <a href={waLink('Olá! Vim pela LOJA DE LIVROS DIGITAIS e quero saber mais sobre os livros.')} target="_blank" rel="noreferrer"><span>💬 WhatsApp</span><span aria-hidden="true">›</span></a>
      <a href="/sobre-atualizacoes"><span>ℹ️ Sobre e atualizações</span><em>{versionLabel()}</em></a>
      <div className="menu-share"><ShareStore /></div>
    </nav>
    <p className="menu-admin"><a href="/admin">Área do autor</a></p>
   </aside>
  </div>,document.body)}
 </div>
}
function CartDrawer({open,onClose,onCheckout}){
 useEffect(()=>{const f=(e)=>e.key==='Escape'&&onClose();window.addEventListener('keydown',f);return()=>window.removeEventListener('keydown',f)},[onClose]);
 const ids=useCart(); const items=ids.map(id=>catalogo.books.find(b=>b.id===id)).filter(Boolean); const total=items.reduce((a,b)=>a+Number(b.price),0);
 if(!open)return null;
 return <div className="modal-backdrop" onClick={onClose}><aside className="cart-drawer" onClick={e=>e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Carrinho">
  <button className="modal-close" onClick={onClose} aria-label="Fechar carrinho">✕</button><h2>Seu carrinho</h2>
  {items.length===0?<div className="cart-empty"><span className="empty-icon" aria-hidden="true">🛒</span><h3>Seu carrinho está vazio</h3><p className="section-sub">Escolha um livro para começar sua biblioteca.</p><button className="btn btn-gold" onClick={onClose}>Ver os livros</button></div>:<>
  {items.map(b=><div className="cart-item" key={b.id}><BookCover book={b} className="book3d-cart" /><div><strong>{b.title}</strong><span>Vol. {b.id} · {b.collection_name}</span><b>{fmtBRL(b.price)}</b></div><button onClick={()=>writeCart(ids.filter(x=>x!==b.id))}>Remover</button></div>)}
  <CartAdvice items={items} total={total} onClose={onClose} />
  <p className="checkout-total"><span>Subtotal ({items.length} {items.length===1?'livro':'livros'})</span><strong>{fmtBRL(total)}</strong></p>
  <p className="checkout-total pix-total"><span>No Pix (5% off)</span><strong>{fmtBRL(precoPix(total))}</strong></p>
  <p className="fineprint">Seu carrinho fica salvo neste aparelho. Dica: coleções e catálogo completo têm desconto maior na área de ofertas.</p>
  <button className="btn btn-gold btn-big" onClick={()=>onCheckout(items,total)}>Fechar pedido</button></>}
 </aside></div>
}
const Shelf=memo(function Shelf({titulo,sub,books,onBuy,onCartAdd,compareIds=[],onCompare}){
 const rowRef=useRef(null); const rolar=(d)=>rowRef.current?.scrollBy({left:d*460,behavior:'smooth'});
 return <section className="shelf"><div className="shelf-head"><div className="shelf-title"><h2>{titulo}</h2>{sub&&<p>{sub}</p>}</div><div className="shelf-nav"><a href="#catalogo">Ver todos</a><button className="shelf-arrow" onClick={()=>rolar(-1)} aria-label={'Voltar prateleira '+titulo}>‹</button><button className="shelf-arrow" onClick={()=>rolar(1)} aria-label={'Avançar prateleira '+titulo}>›</button></div></div>
 <div className="shelf-row" ref={rowRef}>{books.map(b=><article className="shelf-card" key={b.id}>
  <a href={`/livro/${b.id}`}><BookCover book={b} className="book3d-shelf" alt={`Capa de ${b.title}`} />
  <span className="book-collection">{b.collection_name}</span><h3>{b.title}</h3></a>
  <p className="book-author">Eliwelton Severino dos Santos</p><p className="book-meta">Vol. {b.id} · {b.pages} páginas · Leitura digital</p>
  <p className="price-store"><small>R$</small>{Number(b.price).toFixed(2).replace('.',',')}<span className="pix-line">R$ {(precoPix(b.price)).toFixed(2).replace('.',',')} no Pix</span></p><a className="sinopse-link" href={`/livro/${b.id}`}>Ver sinopse e comprar</a>
  <a className="honest-badge preview-link" href={`/livro/${b.id}?previa=1`}>👀 Prévia gratuita</a>
  <div className="card-actions"><button className="btn btn-gold btn-small" onClick={()=>onBuy(b)}>Comprar</button><button className="btn btn-ghost btn-small" aria-label={'Adicionar '+b.title+' ao carrinho'} onClick={()=>onCartAdd(b)}>＋ Carrinho</button>{onCompare&&<button className={'btn btn-compare btn-small'+(compareIds.includes(b.id)?' active':'')} aria-pressed={compareIds.includes(b.id)} onClick={()=>onCompare(b)}>{compareIds.includes(b.id)?'✓ Comparando':'⇄ Comparar'}</button>}</div>
 </article>)}</div></section>
});

const QUIZ = [
  {
    id: 'desafio',
    pergunta: 'Qual é o seu maior desafio hoje?',
    opcoes: [
      { texto: 'Atrair clientes e vender mais', colecao: 'vendas' },
      { texto: 'Organizar o dinheiro e sobrar lucro', colecao: 'gestao' },
      { texto: 'Usar tecnologia e IA a meu favor', colecao: 'tecnologia' },
      { texto: 'Ter foco, marca forte e crescer', colecao: 'desenvolvimento' },
      { texto: 'Fortalecer a fé, a família e a vida pessoal', colecao: 'fe-vida-sucesso' },
    ],
  },
  {
    id: 'momento',
    pergunta: 'Como está o seu negócio agora?',
    opcoes: [
      { texto: 'Estou começando do zero', colecao: 'desenvolvimento' },
      { texto: 'Já vendo, mas quero vender muito mais', colecao: 'vendas' },
      { texto: 'Vendo bem, mas no fim sobra pouco', colecao: 'gestao' },
      { texto: 'Quero vender online e automatizar', colecao: 'tecnologia' },
      { texto: 'Preciso de direção, equilíbrio e propósito', colecao: 'fe-vida-sucesso' },
    ],
  },
  {
    id: 'aprender',
    pergunta: 'O que você quer aprender primeiro?',
    opcoes: [
      { texto: 'Anúncios, Instagram e vendas no WhatsApp', colecao: 'vendas' },
      { texto: 'Preço certo, lucro e controle financeiro', colecao: 'gestao' },
      { texto: 'ChatGPT, automação e loja virtual', colecao: 'tecnologia' },
      { texto: 'Produtividade, negociação e escala', colecao: 'desenvolvimento' },
      { texto: 'Deus, oração, hábitos e sucesso com propósito', colecao: 'fe-vida-sucesso' },
    ],
  },
  {
    id: 'tempo',
    pergunta: 'Quanto tempo você tem por dia para ler e aplicar?',
    opcoes: [
      { texto: 'Uns 15 minutos', trilha: 3 },
      { texto: 'Uns 30 minutos', trilha: 5 },
      { texto: '1 hora ou mais', trilha: 10 },
    ],
  },
];



export default function App() {
  const path = window.location.pathname.replace(/\/+$/,'') || '/';
  // Retorno do link de e-mail caindo fora da tela certa (ex.: raiz, quando o
  // redirect não estava liberado no Supabase): preserva hash/query e manda
  // para onde o link foi pedido (/admin ou /minha-biblioteca), sem perder
  // os tokens. Sem intenção registrada, vai para a biblioteca do cliente.
  if (parseAuthCallback().isCallback && path !== '/admin' && path !== '/minha-biblioteca') {
    const destino = authCallbackIntent() || '/minha-biblioteca';
    window.location.replace(destino + window.location.search + window.location.hash);
    return <div className="page"><p>✅ Link confirmado. Entrando...</p></div>;
  }
  let page = <Funil />;
  if (path === '/admin' || window.location.hash === '#/admin') page = (
    <Suspense fallback={<div className="page"><p>Carregando painel de gestão...</p></div>}>
      <Admin />
    </Suspense>
  );
  else if (path === '/minha-biblioteca') page = <Suspense fallback={<div className="page"><p>Abrindo sua biblioteca...</p></div>}><Biblioteca /></Suspense>;
  else if (path === '/checkout') page = <Suspense fallback={<div className="page"><p>Abrindo checkout...</p></div>}><Checkout /></Suspense>;
  else if (path === '/pagamento-concluido') page = <PagamentoConcluido />;
  else if (path === '/privacidade') page = <LegalPage tipo="privacidade" />;
  else if (path === '/termos') page = <LegalPage tipo="termos" />;
  else if (path === '/sobre-atualizacoes') page = <AboutUpdates />;
  else if (path === '/favoritos') page = <FavoritosPage />;
  else {
    const ler = path.match(/^\/ler\/(\d+)\/?$/);
    const livro = path.match(/^\/livro\/(\d+)\/?$/);
    if (ler) page = <Suspense fallback={<div className="page"><p>Abrindo seu livro...</p></div>}><Leitor bookId={ler[1]} /></Suspense>;
    else if (livro) page = <BookPage bookId={Number(livro[1])} />;
  }
  const interno = path === '/admin' || window.location.hash === '#/admin' || path === '/minha-biblioteca';
  const showInstall = !interno && !path.startsWith('/ler/');
  const chatBook = path.match(/^\/livro\/(\d+)\/?$/);
  const showChat = showInstall && !path.startsWith('/ler/');
  const showVersionNotice = path !== '/checkout' && !path.startsWith('/ler/');
  return <>{page}{showVersionNotice && <VersionNotice />}{showInstall && <InstallBanner />}{showChat && <Chatbot bookId={chatBook ? Number(chatBook[1]) : null} autoOpen={path === '/' || Boolean(chatBook)} />}</>;
}


function useCompare(){
  const [ids,setIds]=useState(readCompare);
  useEffect(()=>{const f=()=>setIds(readCompare());window.addEventListener('appfacil-compare',f);window.addEventListener('storage',f);return()=>{window.removeEventListener('appfacil-compare',f);window.removeEventListener('storage',f)}},[]);
  return ids;
}
function toggleCompare(book, mostrarAviso){
  const ids=readCompare();
  if(ids.includes(book.id)){writeCompare(ids.filter((id)=>id!==book.id));return}
  if(ids.length>=3){mostrarAviso?.('Você já está comparando 3 livros. Remova um para trocar.');return}
  writeCompare([...ids,book.id]);
  track('compare_add',{book_id:book.id,collection:book.collection});
}
function CompareBar({books,onOpen}){
  const ids=useCompare();
  const items=ids.map((id)=>books.find((b)=>b.id===id)).filter(Boolean);
  if(!items.length)return null;
  return <div className="compare-bar" role="region" aria-label="Livros selecionados para comparar">
    <div className="compare-bar-books">{items.map((b)=><span key={b.id}><BookCover book={b} className="book3d-compare-mini" alt="" /><button type="button" aria-label={'Remover '+b.title+' da comparação'} onClick={()=>writeCompare(ids.filter((id)=>id!==b.id))}>✕</button></span>)}</div>
    <p><strong>Comparar {items.length} {items.length===1?'livro':'livros'}</strong><small>{items.length<2?'Escolha mais um para ver lado a lado':'Páginas, aprendizados e para quem é'}</small></p>
    <button className="btn btn-gold btn-small" disabled={items.length<2} onClick={onOpen}>Ver comparativo</button>
    <button className="compare-clear" onClick={()=>writeCompare([])}>Limpar</button>
  </div>;
}
function CompareModal({books,onClose,onBuy}){
  const ids=useCompare();
  const items=ids.map((id)=>books.find((b)=>b.id===id)).filter(Boolean);
  useEffect(()=>{const f=(e)=>e.key==='Escape'&&onClose();window.addEventListener('keydown',f);return()=>window.removeEventListener('keydown',f)},[onClose]);
  if(items.length<2)return null;
  const rows=[
    ['Coleção',(b)=>b.collection_name],
    ['Páginas',(b)=>b.pages+' páginas'],
    ['Tempo de leitura',(b)=>readingEstimate(b.pages)],
    ['Preço avulso',(b)=>fmtBRL(b.price)],
    ['Para quem é',(b)=>b.audience],
    ['Você vai aprender',(b)=><ul>{(b.learn||[]).map((x)=><li key={x}>{x}</li>)}</ul>],
    ['Prévia',(b)=>'Gratuita, com capítulos e trechos reais'],
    ['Entrega',()=>'Digital, na Minha Biblioteca após a confirmação'],
  ];
  return <div className="modal-backdrop" onClick={onClose}><div className="modal compare-modal" role="dialog" aria-modal="true" aria-label="Comparativo de livros" onClick={(e)=>e.stopPropagation()}>
    <button className="modal-close" onClick={onClose} aria-label="Fechar comparativo">✕</button>
    <p className="badge">Comparativo honesto</p><h3>Qual livro resolve sua dor primeiro?</h3>
    <p className="section-sub">Sem nota inventada: só dados reais de cada livro, lado a lado.</p>
    <div className="compare-scroll"><table className="compare-table">
      <thead><tr><th aria-label="Critério" />{items.map((b)=><th key={b.id}><a href={'/livro/'+b.id}><BookCover book={b} className="book3d-compare" alt={'Capa de '+b.title} /><strong>{b.title}</strong><small>Vol. {b.id}</small></a></th>)}</tr></thead>
      <tbody>{rows.map(([label,value])=><tr key={label}><th scope="row">{label}</th>{items.map((b)=><td key={b.id}>{value(b)}</td>)}</tr>)}
      <tr><th scope="row">Decisão</th>{items.map((b)=><td key={b.id}><button className="btn btn-gold btn-small" onClick={()=>onBuy(b)}>Comprar este</button></td>)}</tr></tbody>
    </table></div>
  </div></div>;
}
function CartAdvice({items,total,onClose}){
  if(!items.length)return null;
  const byCollection={};
  items.forEach((b)=>{byCollection[b.collection]=(byCollection[b.collection]||0)+1});
  const [collection,count]=Object.entries(byCollection).sort((a,b)=>b[1]-a[1])[0]||[];
  const offer=catalogo.offers.find((o)=>o.id==='colecao-'+collection);
  const collectionBooks=catalogo.books.filter((b)=>b.collection===collection);
  const bundle=catalogo.offers.find((o)=>o.id==='catalogo-completo');
  const recs=recommendBooks(catalogo.books,items.map((b)=>b.id),{limit:3});
  return <div className="cart-advice">
    {offer&&count>=2&&count<collectionBooks.length&&<p>💡 Você já pegou {count} de {collectionBooks.length} livros de <strong>{items.find((b)=>b.collection===collection)?.collection_name}</strong>. A coleção completa custa <strong>{fmtBRL(offer.price)}</strong> — confira se vale mais que os avulsos. <a href="/#ofertas" onClick={onClose}>Ver ofertas</a></p>}
    {total>bundle.price/2&&<p>🏆 Seu carrinho já passou da metade do catálogo completo ({fmtBRL(bundle.price)} pelos 51). <a href="/#ofertas" onClick={onClose}>Comparar</a></p>}
    {recs.length>0&&<><strong>Combine com:</strong><div className="cart-recs">{recs.map((b)=><a key={b.id} href={'/livro/'+b.id}><BookCover book={b} className="book3d-cart-rec" alt="" /><span>{b.title}<small>{fmtBRL(b.price)}</small></span></a>)}</div></>}
  </div>;
}
function DeliverySteps({compact=false}){
  return <ol className={'delivery-steps'+(compact?' compact':'')} aria-label="Como funciona a entrega digital">
    <li><b>1</b><span><strong>Você paga</strong><small>Pix com 5% off, cartão em até 12x sem juros ou boleto, via Asaas, no checkout da loja</small></span></li>
    <li><b>2</b><span><strong>A confirmação chega</strong><small>O sistema confere o pagamento automaticamente</small></span></li>
    <li><b>3</b><span><strong>Você lê na hora</strong><small>Na Minha Biblioteca, no celular ou computador</small></span></li>
  </ol>;
}
function TrustSection({books}){
  const pages=books.reduce((a,b)=>a+Number(b.pages||0),0);
  return <section className="section trust-section" aria-label="Transparência da LOJA DE LIVROS DIGITAIS">
    <p className="badge">Transparência antes da compra</p>
    <h2>Você sabe exatamente o que está comprando</h2>
    <p className="section-sub">Nada de estrela inventada ou “milhares de alunos” sem prova. Aqui, a confiança vem do que dá para conferir:</p>
    <div className="trust-grid">
      <article><strong>{books.length} livros</strong><span>em 5 coleções, com capa, sinopse e contracapa de cada um</span></article>
      <article><strong>{pages.toLocaleString('pt-BR')} páginas</strong><span>de conteúdo prático em português simples</span></article>
      <article><strong>Prévia gratuita</strong><span>capítulos em destaque e trechos reais antes de pagar</span></article>
      <article><strong>Preço na tela</strong><span>o valor do checkout é conferido antes de abrir o pagamento</span></article>
      <article><strong>Autor identificado</strong><span>{catalogo.autor}, com WhatsApp comercial no rodapé</span></article>
      <article><strong>Leitura protegida</strong><span>progresso salvo na sua biblioteca, sem depender de arquivo</span></article>
    </div>
    <DeliverySteps />
  </section>;
}
function OfferCompare({offers,books,onBuy}){
  const avulso=offers.find((o)=>o.id==='avulso');
  const bundle=offers.find((o)=>o.id==='catalogo-completo');
  const cheapestCollection=offers.filter((o)=>o.kind==='collection').sort((a,b)=>a.price-b.price)[0];
  const rows=[
    {nome:'Um livro avulso',qtd:'1 livro',preco:avulso?.price,por:avulso?.price,ideal:'Resolver uma dor específica agora',acao:null},
    {nome:'Uma coleção',qtd:'7 a 20 livros',preco:cheapestCollection?.price,por:null,ideal:'Aprofundar um tema inteiro com desconto',acao:cheapestCollection},
    {nome:'Catálogo completo',qtd:books.length+' livros',preco:bundle?.price,por:bundle?bundle.price/books.length:null,ideal:'Biblioteca para negócio, fé, família e vida',acao:bundle,destaque:true},
  ];
  return <div className="offer-compare" aria-label="Comparativo de ofertas">
    {rows.map((r)=><article key={r.nome} className={r.destaque?'destaque':''}>
      {r.destaque&&<span className="offer-compare-badge">Menor preço por livro</span>}
      <h3>{r.nome}</h3><p>{r.qtd}</p>
      <strong>{r.nome==='Uma coleção'?'a partir de ':''}{fmtBRL(r.preco)}</strong>
      <small>{r.por?fmtBRL(r.por)+' por livro':'preço por livro cai conforme a coleção'}</small>
      <span>{r.ideal}</span>
      {r.acao&&<button className="btn btn-gold btn-small" onClick={()=>onBuy(r.acao)}>Quero esta opção</button>}
    </article>)}
  </div>;
}

// ---------------- Pacote de conversão 2.4.0 ----------------
// Caminho único por dor, confiança verdadeira, FAQ e favoritos.
// Nenhuma prova inventada: só fatos conferíveis da loja.
const CAMINHOS = [
  { dor: 'Quero vender mais', detalhe: 'Atrair cliente, anunciar e fechar venda com processo.', colecao: 'vendas', livro: 3 },
  { dor: 'Quero organizar o dinheiro', detalhe: 'Saber o lucro de verdade e parar de misturar as contas.', colecao: 'gestao', livro: 12 },
  { dor: 'Quero usar IA no negócio', detalhe: 'Automatizar atendimento e ganhar tempo sem complicação.', colecao: 'tecnologia', livro: 18 },
  { dor: 'Quero crescer como pessoa', detalhe: 'Foco, produtividade e mentalidade para sair do lugar.', colecao: 'desenvolvimento', livro: 24 },
  { dor: 'Quero fortalecer fé e família', detalhe: 'Vida com Deus, família abençoada e sucesso com propósito.', colecao: 'fe-vida-sucesso', livro: 32 },
];
function ComecePorAqui({ books, offerById, onColecao }) {
  return (
    <section className="section comece" id="comece" aria-label="Comece por aqui">
      <p className="badge">🎯 Comece por aqui</p>
      <h2>Qual é a sua dor hoje?</h2>
      <p className="section-sub">Não precisa olhar os 51 livros. Toque no seu objetivo e comece pelo livro certo — com prévia gratuita antes de pagar.</p>
      <div className="comece-grid">
        {CAMINHOS.map((c) => {
          const book = books.find((b) => b.id === c.livro) || catalogo.books.find((b) => b.id === c.livro);
          const info = catalogo.collections.find((x) => x.id === c.colecao);
          const oferta = offerById('colecao-' + c.colecao);
          const qtd = catalogo.books.filter((b) => b.collection === c.colecao).length;
          if (!book) return null;
          return (
            <article key={c.colecao} className="comece-card">
              <a className="comece-livro" href={'/livro/' + book.id}>
                <BookCover book={book} className="book3d-comece" alt={'Capa de ' + book.title} />
                <span>
                  <strong>{info?.icone} {c.dor}</strong>
                  <small>{c.detalhe}</small>
                  <em>Comece por: {book.title} · Vol. {book.id}</em>
                  <b>{fmtBRL(book.price)} · {fmtBRL(precoPix(book.price))} no Pix</b>
                </span>
              </a>
              <div className="comece-acoes">
                <a className="btn btn-gold btn-small" href={'/livro/' + book.id}>Ver este livro</a>
                {oferta && <button type="button" className="btn btn-ghost btn-small" onClick={() => onColecao(oferta)}>Coleção com {qtd} livros · {fmtBRL(oferta.price)}</button>}
              </div>
            </article>
          );
        })}
      </div>
      <p className="fineprint">Prefere responder 3 perguntas? <a href="#quiz">Faça o quiz de leitura</a> e receba a recomendação.</p>
    </section>
  );
}
function FaixaConfianca() {
  return (
    <section className="faixa-confianca" aria-label="Compra protegida">
      <article><span aria-hidden="true">🛡️</span><strong>Garantia de 7 dias</strong><small>Não gostou? Peça reembolso pelo WhatsApp da loja.</small></article>
      <article><span aria-hidden="true">⚡</span><strong>Entrega digital</strong><small>Na Minha Biblioteca após a confirmação do pagamento.</small></article>
      <article><span aria-hidden="true">🔒</span><strong>Pagamento via Asaas</strong><small>Pix com 5% off, cartão sem juros ou boleto.</small></article>
      <article><span aria-hidden="true">📖</span><strong>Leitura na loja</strong><small>No celular ou computador, progresso salvo, sem baixar arquivo.</small></article>
      <article><span aria-hidden="true">💬</span><strong>Suporte no WhatsApp</strong><small><a href={waLink('Olá! Vim pela LOJA DE LIVROS DIGITAIS e preciso de ajuda.')} target="_blank" rel="noreferrer">{waDisplay()}</a></small></article>
    </section>
  );
}
const PERGUNTAS = [
  ['Como recebo meu livro depois de pagar?', 'O acesso é liberado na Minha Biblioteca, no e-mail que você informar na compra, logo após a confirmação do pagamento. Você entra com esse e-mail, recebe um link de acesso e lê dentro da loja. Boleto confirma em 1 a 2 dias úteis.'],
  ['Preciso ter Kindle ou algum aplicativo pago?', 'Não. Você lê no nosso leitor, direto no navegador do celular ou do computador, com fonte ajustável, tema claro ou escuro e progresso salvo.'],
  ['Posso ler no celular?', 'Pode. A loja foi feita primeiro para o celular: capa, prévia, compra e leitura funcionam na tela do seu aparelho, e você pode instalar a loja como aplicativo.'],
  ['O livro é um PDF que baixa?', 'Não. A leitura acontece dentro da loja, na sua Minha Biblioteca. Assim seu acesso fica protegido, sempre atualizado e você continua de onde parou em qualquer aparelho.'],
  ['E se eu não gostar do livro?', 'Você tem 7 dias de garantia para pedir reembolso pelo WhatsApp da loja. Antes de pagar, aproveite a prévia gratuita com trechos reais de cada livro.'],
  ['Quais são as formas de pagamento?', 'Pix com 5% de desconto, cartão de crédito sem juros (livro avulso em até 5x; coleção e catálogo em até 12x) ou boleto, tudo pelo Asaas no checkout da loja.'],
  ['Comprei e o livro não apareceu. E agora?', 'Confira se você entrou na Minha Biblioteca com o mesmo e-mail da compra e olhe a caixa de spam do link de acesso. Se ainda não aparecer, chame no WhatsApp da loja que a gente resolve com você.'],
];
function PerguntasFrequentes() {
  return (
    <section className="section faq" id="perguntas" aria-label="Perguntas frequentes">
      <p className="badge">❓ Sem letra miúda</p>
      <h2>Perguntas de quem está pensando em comprar</h2>
      <div className="faq-lista">
        {PERGUNTAS.map(([pergunta, resposta]) => (
          <details key={pergunta} className="faq-item">
            <summary>{pergunta}</summary>
            <p>{resposta}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
function CarrinhoEsperando({ onOpen }) {
  const ids = useCart();
  const [fechado, setFechado] = useState(() => { try { return sessionStorage.getItem('carrinho-esperando-fechado') === '1'; } catch { return false; } });
  const items = ids.map((id) => catalogo.books.find((b) => b.id === id)).filter(Boolean);
  if (!items.length || fechado) return null;
  const total = items.reduce((a, b) => a + Number(b.price), 0);
  return (
    <div className="carrinho-esperando" role="status">
      <p>🛒 <strong>Seu carrinho está esperando:</strong> {items.length} {items.length === 1 ? 'livro' : 'livros'} · {fmtBRL(total)} ou {fmtBRL(precoPix(total))} no Pix. Ele fica salvo neste aparelho, sem pressa.</p>
      <button type="button" className="btn btn-gold btn-small" onClick={onOpen}>Ver carrinho</button>
      <button type="button" className="carrinho-esperando-fechar" aria-label="Fechar aviso do carrinho" onClick={() => { try { sessionStorage.setItem('carrinho-esperando-fechado', '1'); } catch {} setFechado(true); }}>✕</button>
    </div>
  );
}
function FavoritosPage() {
  const favIds = useFavs();
  const cartIds = useCart();
  const [cartOpen, setCartOpen] = useState(false);
  const [aviso, setAviso] = useState('');
  const livros = favIds.map((id) => catalogo.books.find((b) => b.id === id)).filter(Boolean);
  const mostrarAviso = (t) => { setAviso(t); setTimeout(() => setAviso(''), 6000); };
  useEffect(() => { document.title = 'Meus favoritos — LOJA DE LIVROS DIGITAIS'; }, []);
  return (
    <div className="page">
      <StoreHeader books={catalogo.books} cartCount={cartIds.length} onCart={() => setCartOpen(true)} />
      <section className="section favoritos-page">
        <p className="badge">❤️ Meus favoritos</p>
        <h2>Livros que você guardou neste aparelho</h2>
        <p className="section-sub">Favorito é caminho de volta: preço, Pix e compra a um toque, quando você decidir. Fica salvo só neste aparelho.</p>
        {livros.length === 0 ? (
          <div className="empty-state">
            <span className="empty-icon" aria-hidden="true">🤍</span>
            <h3>Nenhum favorito ainda</h3>
            <p>Abra um livro e toque no coração para guardar aqui.</p>
            <a className="btn btn-gold" href="/#comece">Começar pelo meu objetivo</a>
          </div>
        ) : (
          <div className="grid grid-books">
            {livros.map((b) => (
              <article key={b.id} className="card book-card">
                <a className="book-card-link" href={'/livro/' + b.id}>
                  <BookCover book={b} className="book3d-card" alt={'Capa do livro ' + b.title} />
                  <div className="book-info">
                    <span className="book-collection">{b.collection_name}</span>
                    <h3>{b.title}</h3>
                    <p className="book-meta">Vol. {b.id} · {b.pages} páginas · Leitura digital</p>
                    <p className="book-price">{fmtBRL(b.price)}<span className="pix-line">{fmtBRL(precoPix(b.price))} no Pix</span></p>
                  </div>
                </a>
                <div className="favorito-acoes">
                  <a className="btn btn-gold btn-small" href={'/checkout?plan=avulso&book=' + b.id}>Comprar agora</a>
                  <button type="button" className="btn btn-ghost btn-small" onClick={() => { addToCart(b.id); mostrarAviso('🛒 ' + b.title + ' entrou no carrinho'); }}>＋ Carrinho</button>
                  <button type="button" className="btn btn-ghost btn-small" onClick={() => { writeFavs(favIds.filter((id) => id !== b.id)); mostrarAviso('Removido dos favoritos'); }}>Remover</button>
                </div>
              </article>
            ))}
          </div>
        )}
        <p style={{ textAlign: 'center', marginTop: 26 }}><a className="btn btn-ghost" href="/">← Voltar para a loja</a></p>
      </section>
      <footer className="footer">
        <p className="fineprint"><a href="/privacidade">Política de Privacidade</a> · <a href="/termos">Termos de Uso</a> · <a href="/sobre-atualizacoes">Sobre e atualizações</a> · {versionLabel()}</p>
      </footer>
      {aviso && <div className="toast" role="status" aria-live="polite">{aviso}</div>}
      {cartOpen && <CartDrawer open onClose={() => setCartOpen(false)} onCheckout={(items) => { setCartOpen(false); if (items.length === 1) window.location.href = '/checkout?plan=avulso&book=' + items[0].id; else window.location.href = '/checkout?plan=carrinho&books=' + items.map((b) => b.id).join(','); }} />}
    </div>
  );
}

function Funil() {
  const [books, setBooks] = useState(catalogo.books);
  const [offers, setOffers] = useState(catalogo.offers);
  const [busca, setBusca] = useState(()=>new URLSearchParams(window.location.search).get('q')||'');
  useEffect(()=>{const pr=new URLSearchParams(window.location.search);if(!(pr.get('cat')||pr.get('buscar')||window.location.hash==='#catalogo'))return;let cancelado=false;const cancelar=()=>{cancelado=true};window.addEventListener('touchstart',cancelar,{passive:true,once:true});window.addEventListener('wheel',cancelar,{passive:true,once:true});const timers=[350,1000,1800,2800].map((ms,i)=>setTimeout(()=>{if(!cancelado)document.getElementById('catalogo')?.scrollIntoView({behavior:i?'auto':'smooth',block:'start'})},ms));return()=>{timers.forEach(clearTimeout);window.removeEventListener('touchstart',cancelar);window.removeEventListener('wheel',cancelar)}},[]);
  const [filtro, setFiltro] = useState(()=>new URLSearchParams(window.location.search).get('cat')||'todas');
  const [cartOpen,setCartOpen]=useState(()=>new URLSearchParams(window.location.search).get('carrinho')==='1'); const cartIds=useCart(); const [settings,setSettings]=useState(()=>getCachedStoreSettings());
  const [pedido, setPedido] = useState(null); // { offer, book? }
  const [aviso, setAviso] = useState('');
  const [interesse, setInteresse] = useState(''); // coleção pré-selecionada no formulário
  const [ordenacao,setOrdenacao]=useState('volume');
  const [compareOpen,setCompareOpen]=useState(false);
  const compareIds=useCompare();
  const [viewedIds,setViewedIds]=useState(readViewed);
  useEffect(()=>{const f=()=>setViewedIds(readViewed());window.addEventListener('appfacil-viewed',f);return()=>window.removeEventListener('appfacil-viewed',f)},[]);
  const catalogoRef = useRef(null);
  const ofertasRef = useRef(null);
  const quizRef = useRef(null);
  const leadRef = useRef(null);

  // Se o Supabase estiver configurado, usa livros/ofertas de lá (preços editáveis no /admin).
  useEffect(() => {
    fetchCatalogFromSupabase().then((data) => {
      if (data) {
        // Livros editados no /admin entram na loja (mescla segura por slug).
        const nextBooks=mergeBooks(catalogo.books, data.books).filter((b) => b.active !== false);
        const nextOffers=mergeOffers(catalogo.offers, data.offers).filter((o) => o.active !== false);
        setBooks((prev)=>(sameJson(prev,nextBooks)?prev:nextBooks));
        setOffers((prev)=>(sameJson(prev,nextOffers)?prev:nextOffers));
      }
    });
    fetchStoreSettings().then((next) => { if(next) setSettings((prev)=>(sameJson(prev,next)?prev:next)); });
  }, []);

  const offerById = (id) => offers.find((o) => o.id === id) || catalogo.offers.find((o) => o.id === id);
  const colecaoInfo = (id) => catalogo.collections.find((c) => c.id === id);
  const livrosDaColecao = (id) => books.filter((b) => b.collection === id);

  const livrosFiltrados = useMemo(() => {
    const ranked=searchBooks(books,busca,filtro).map((item)=>item.book);
    const sorted=[...ranked];
    if(ordenacao==='titulo')sorted.sort((a,b)=>a.title.localeCompare(b.title,'pt-BR'));
    else if(ordenacao==='paginas')sorted.sort((a,b)=>a.pages-b.pages);
    else if(ordenacao==='volume')sorted.sort((a,b)=>a.id-b.id);
    return sorted;
  }, [books, busca, filtro, ordenacao]);
  const recomendados = useMemo(()=>{
    const seeds=[...new Set([...cartIds,...viewedIds])];
    const personal=recommendBooks(books,seeds,{limit:10});
    if(personal.length>=4)return {books:personal,titulo:'Para você continuar',sub:'A partir dos livros que você viu ou colocou no carrinho neste aparelho.'};
    const curated=[4,12,18,38,24,32,7,43].map((id)=>books.find((b)=>b.id===id)).filter(Boolean);
    return {books:curated,titulo:'Seleção da casa para começar',sub:'Um de cada dor: vender, lucrar, usar IA, cuidar da mente e fortalecer a fé.'};
  },[books,cartIds,viewedIds]);

  const mostrarAviso = (texto) => {
    setAviso(texto);
    setTimeout(() => setAviso(''), 6000);
  };

  const irPara = (ref) => ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const abrirPedido = (offer, book = null) => {
    track('offer_click', { offer_id: offer.id, book_id: book?.id ?? null, collection: offer.collection });
    window.location.href = `/checkout?plan=${encodeURIComponent(offer.id)}${book ? `&book=${book.id}` : ''}`;
  };

  const fanBooks = [2, 6, 11, 3, 17, 23, 29].map((id) => books.find((b) => b.id === id)).filter(Boolean);
  const bundle = offerById('catalogo-completo');
  const avulso = offerById('avulso');

  return (
    <div className="page">
      <a className="skip-link" href="#catalogo">Pular para o catálogo</a>
      <StoreHeader books={books} settings={settings} busca={busca} setBusca={setBusca} cartCount={cartIds.length} onCart={()=>setCartOpen(true)} onCategoria={(id)=>{setFiltro(id);try{history.replaceState(null,'','/?cat='+encodeURIComponent(id)+'#catalogo')}catch{}requestAnimationFrame(()=>document.getElementById('catalogo')?.scrollIntoView({behavior:'auto',block:'start'}))}} />
      {/* ---------- HERO ---------- */}
      <section className="hero store-hero hero-v2">
        <div className="hero-glow" aria-hidden="true" />
        <div className="hero-copy">
          <p className="badge">📚 Biblioteca completa para negócio, fé e vida</p>
          <h1>Um livro prático para a sua dor de hoje, <span className="gold">sem enrolação.</span></h1>
          <p className="hero-sub">{settings?.hero_texto || '51 livros e 2.401 páginas em português simples para vender mais, organizar o dinheiro, usar IA, crescer e fortalecer fé e família. Prévia gratuita, garantia de 7 dias e leitura no celular.'}</p>
          <ul className="hero-points" aria-label="Assuntos da biblioteca">
            <li>💰 Vendas e lucro</li>
            <li>📱 Marketing digital</li>
            <li>🤖 IA e automação</li>
            <li>🚀 Crescimento</li>
            <li>🙏 Fé e família</li>
          </ul>
          <div className="hero-price" aria-label="Preço do catálogo completo">
            <span>Catálogo completo</span>
            <strong>{fmtBRL(bundle.price)}</strong>
            <span className="hero-price-pix">ou {fmtBRL(precoPix(bundle.price))} no Pix (5% off)</span>
            <em>cerca de {fmtBRL(bundle.price / 51)} por livro</em>
          </div>
          <div className="hero-ctas">
            <a className="btn btn-gold btn-big" href="#comece">🎯 Começar pelo meu objetivo</a>
            <button className="btn btn-ghost btn-big" onClick={() => abrirPedido(bundle)}>Quero os 51 livros — {fmtBRL(bundle.price)}</button>
          </div>
          <p className="hero-prova">51 livros · 2.401 páginas · prévia gratuita em todos · garantia de 7 dias · Pix com 5% off</p>
          <p className="hero-trust">Pix com 5% off, cartão em até 12x sem juros ou boleto, via Asaas · entrega digital após a confirmação · prévia gratuita · leitura protegida, sem baixar PDF.</p>
        </div>
        <div className="hero-visual">
          <div className="fan" aria-label="Capas de livros em destaque">
            {fanBooks.map((b, i) => (
              <a key={b.id} href={`/livro/${b.id}`} className="fan-link" aria-label={`Ver ${b.title}`}
                 style={{ '--fan-rotate': `${(i - 3) * 6}deg`, '--fan-y': `${Math.abs(i - 3) * 12}px`, zIndex: 10 - Math.abs(i - 3) }}>
                <BookCover book={b} className="fan-cover" loading="eager" alt={`Capa de ${b.title}`} />
              </a>
            ))}
          </div>
          <p className="hero-visual-caption">Toque numa capa para conhecer o livro<span className="caption-extra"> · prévia gratuita antes de comprar</span></p>
        </div>
      </section>
<CarrinhoEsperando onOpen={()=>setCartOpen(true)} />
<ComecePorAqui books={books} offerById={offerById} onColecao={(oferta)=>abrirPedido(oferta)} />
<FaixaConfianca />
<Shelf titulo={recomendados.titulo} sub={recomendados.sub} books={recomendados.books} compareIds={compareIds} onCompare={(b)=>toggleCompare(b,mostrarAviso)} onBuy={(b)=>abrirPedido({...avulso,price:Number(b.price)},b)} onCartAdd={(b)=>{addToCart(b.id);mostrarAviso('🛒 '+b.title+' entrou no carrinho')}} />
{catalogo.collections.map(c=><Shelf key={c.id} titulo={c.nome} sub={c.desc} books={livrosDaColecao(c.id)} compareIds={compareIds} onCompare={(b)=>toggleCompare(b,mostrarAviso)} onBuy={(b)=>abrirPedido({...avulso,price:Number(b.price)},b)} onCartAdd={(b)=>{addToCart(b.id);mostrarAviso('🛒 '+b.title+' entrou no carrinho')}} />)}
      {/* ---------- CATÁLOGO ---------- */}
      <section className="section" id="catalogo" ref={catalogoRef}>
        <h2>Catálogo completo</h2>
        <p className="section-sub">Busque pela sua dor, não só pelo título: a loja entende “vender mais”, “sair das dívidas” ou “ansiedade e fé” e ordena pelo que combina com você.</p>
        <div className="catalog-tools">
          <label className="sr-only" htmlFor="busca-catalogo">Buscar no catálogo</label>
          <input id="busca-catalogo" className="search" type="search" placeholder="🔎 Sua dor: vender, fé..."
                 value={busca} onChange={(e) => setBusca(e.target.value)} />
          <button type="button" className="btn btn-gold" onClick={async()=>{const dor=busca.trim();if(!dor){alert('Descreva sua dor na busca acima e toque de novo.');return}try{const r=await fetch('/api/recomendar',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({dor,livros:catalogo.books})});const d=await r.json();if(d.livro_id){const b=catalogo.books.find(x=>x.id===d.livro_id);sessionStorage.setItem('ia-motivo',d.motivo||'');location.href='/livro/'+d.livro_id+'?ia=1'}else alert('A IA ainda está sendo ativada. Use a busca: os livros já estão ordenados pela sua dor.')}catch{alert('A IA ainda está sendo ativada. Use a busca: os livros já estão ordenados pela sua dor.')}}}>✨ Indicar meu livro ideal</button>
          <label className="sort-box">Ordenar
            <select value={ordenacao} onChange={(e)=>setOrdenacao(e.target.value)} aria-label="Ordenar livros">
              <option value="relevancia">Mais relevantes</option>
              <option value="volume">Ordem da série</option>
              <option value="titulo">Título A–Z</option>
              <option value="paginas">Leitura mais curta</option>
            </select>
          </label>
          <div className="chips">
            <button className={filtro === 'todas' ? 'chip active' : 'chip'} onClick={() => setFiltro('todas')}>Todas (51)</button>
            {catalogo.collections.map((c) => (
              <button key={c.id} className={filtro === c.id ? 'chip active' : 'chip'} onClick={() => setFiltro(c.id)}>
                {c.icone} {c.nome} ({livrosDaColecao(c.id).length})
              </button>
            ))}
          </div>
        </div>
        {livrosFiltrados.length > 0 && <p className="results-count" role="status">{livrosFiltrados.length} {livrosFiltrados.length===1?'livro encontrado':'livros encontrados'}{busca.trim()?` para “${busca.trim()}”`:''}</p>}
        {livrosFiltrados.length === 0 && <div className="empty-state"><span className="empty-icon" aria-hidden="true">🔎</span><h3>Nenhum livro encontrado</h3><p>Não achamos nada com esse termo nessa coleção. Tente outra palavra ou limpe a busca para ver os 51 livros.</p><button className="btn btn-gold" onClick={()=>{setBusca('');setFiltro('todas')}}>Limpar busca e ver tudo</button></div>}
        <div className="grid grid-books">
          {livrosFiltrados.map((b) => (
            <article key={b.id} className="card book-card">
              <a className="book-card-link" href={`/livro/${b.id}`} onClick={() => track('book_view', { book_id: b.id, collection: b.collection })}>
                <BookCover book={b} className="book3d-card" alt={`Capa do livro ${b.title}`} />
                <div className="book-info">
                  <span className="book-collection">{colecaoInfo(b.collection)?.icone} {b.collection_name}</span>
                  <h3>{b.title}</h3>
                  <p className="book-author">Eliwelton Severino dos Santos</p><p className="book-meta">Vol. {b.id} · {b.pages} páginas · Leitura digital</p>
                  <p className="book-price">{fmtBRL(b.price)}<span className="pix-line">{fmtBRL(precoPix(b.price))} no Pix</span></p>
                  <span className="honest-badge">👀 Prévia gratuita · {readingEstimate(b.pages)}</span><span className="btn btn-gold btn-small">Ver sinopse e comprar</span>
                </div>
              </a>
              <button type="button" className={'btn btn-compare btn-small card-compare'+(compareIds.includes(b.id)?' active':'')} aria-pressed={compareIds.includes(b.id)} onClick={()=>toggleCompare(b,mostrarAviso)}>{compareIds.includes(b.id)?'✓ Comparando':'⇄ Comparar'}</button>
            </article>
          ))}
        </div>
      </section>

      {/* ---------- OFERTAS ---------- */}
      <section className="section" id="ofertas" ref={ofertasRef}>
        <h2>Escolha como começar</h2>
        <p className="section-sub">Um livro, uma coleção inteira ou o catálogo completo com o maior desconto.</p>

        <div className="bundle-card">
          <div className="bundle-badge">MAIS VANTAJOSO</div>
          <h3>🏆 Catálogo completo — os 51 livros</h3>
          <p>Todas as 5 coleções: vendas, gestão, tecnologia, crescimento e Fé, Vida e Sucesso. A biblioteca completa para o negócio e para a vida.</p>
          <p className="price-line">
            <strong className="price-big">{fmtBRL(bundle.price)}</strong> <span>no cartão · {fmtBRL(precoPix(bundle.price))} no Pix (5% off)</span>
          </p>
          <p className="economia">Sai por {fmtBRL(bundle.price / 51)} por livro.</p>
          <button className="btn btn-gold btn-big" onClick={() => abrirPedido(bundle)}>Quero os 51 livros</button>
        </div>

        <div className="grid grid-collections">
          {catalogo.collections.map((c) => {
            const oferta = offerById('colecao-' + c.id);
            if (!oferta) return null;
            const qtd = livrosDaColecao(c.id).length;
            return (
              <article key={c.id} className="card offer-card">
                <img draggable={false} width="1200" height="571" loading="lazy" decoding="async" className="collection-img" src={c.imagem} alt={c.nome} />
                <h3>{c.nome}</h3>
                <p>{qtd} livros da coleção</p>
                <p className="price-line"><strong className="gold">{fmtBRL(oferta.price)}</strong> <span>no cartão · {fmtBRL(precoPix(oferta.price))} no Pix</span></p>
                <p className="economia">{fmtBRL(oferta.price / qtd)} por livro</p>
                <button className="btn btn-gold" onClick={() => abrirPedido(oferta)}>Quero esta coleção</button><ShareStore collection={c} className="btn btn-share-collection" />
              </article>
            );
          })}
        </div>

        <div className="card avulso-card">
          <div>
            <h3>📖 Prefere começar com um só?</h3>
            <p>Qualquer livro avulso por <strong className="gold">{fmtBRL(avulso.price)}</strong>. Escolha no catálogo acima e toque em “Comprar”.</p>
          </div>
          <button className="btn btn-ghost" onClick={() => irPara(catalogoRef)}>Escolher meu livro</button>
        </div>
        <OfferCompare offers={offers} books={books} onBuy={(oferta)=>abrirPedido(oferta)} />
        <p className="fineprint">Pagamento no checkout da loja (Pix com 5% off, cartão em até 12x sem juros ou boleto, via Asaas) e leitura liberada aqui no site, na sua Minha Biblioteca — sem baixar arquivo. Preços em reais.</p>
      </section>
      <TrustSection books={books} /><SocialProof />

      <PerguntasFrequentes />
      {/* ---------- QUIZ ---------- */}
      <section className="section" id="quiz" ref={quizRef}>
        <Quiz books={books} offerById={offerById} colecaoInfo={colecaoInfo}
              onQueroColecao={(oferta) => abrirPedido(oferta)}
              onReceber={(colecao) => { setInteresse(colecao); irPara(leadRef); }}
              />
      </section>

      {/* ---------- LEAD ---------- */}
      <section className="section" ref={leadRef}>
        <LeadForm interesse={interesse} setInteresse={setInteresse} mostrarAviso={mostrarAviso} />
      </section>

      <footer className="footer">
        <img draggable={false} {...LOGO_SIZE} loading="lazy" decoding="async" className="footer-logo" src="/logo-appfacil-livros-clara.png" alt="LOJA DE LIVROS DIGITAIS" /><p><strong>Loja especialista em livros</strong> · Série LOJA DE LIVROS DIGITAIS — Negócios Digitais na Prática</p>
        <p>Autor: {catalogo.autor} · WhatsApp comercial: {waDisplay()}</p>
        <p className="fineprint">Livros digitais com leitura na Minha Biblioteca. Pagamento no checkout da loja (Pix com 5% off, cartão em até 12x sem juros ou boleto, via Asaas). <a href="/admin">Área do autor</a></p>
        <p className="fineprint"><a href="/privacidade">Política de Privacidade</a> · <a href="/termos">Termos de Uso</a> · <a href="/sobre-atualizacoes">Sobre e atualizações</a> · {versionLabel()}</p><p className="fineprint copyright-note">© LOJA DE LIVROS DIGITAIS · Capas, logomarca e conteúdo protegidos por direitos autorais. Reprodução ou uso sem autorização é proibido.</p>
      </footer>

      {aviso && <div className="toast" role="status" aria-live="polite">{aviso}</div>}

      {cartOpen&&<CartDrawer open onClose={()=>setCartOpen(false)} onCheckout={(items,total)=>{setCartOpen(false); if(items.length===1)abrirPedido({...avulso,price:Number(items[0].price)},items[0]); else window.location.href='/checkout?plan=carrinho&books='+items.map((b)=>b.id).join(',');}} />}
      <CompareBar books={books} onOpen={()=>setCompareOpen(true)} />
      {compareOpen&&<CompareModal books={books} onClose={()=>setCompareOpen(false)} onBuy={(b)=>{setCompareOpen(false);abrirPedido({...avulso,price:Number(b.price)},b)}} />}
    </div>
  );
}

// ---------------- Página individual do livro (/livro/:id) ----------------
// ---------------- Página do livro (novo visual aprovado, 51 livros) ----------------
// Estrutura inspirada em página de vendas de marketplace, com marca própria.
// Aprovada pelo dono na amostra do Vol. 37 em 01/01/2027; ?novo=1 abre a mesma página.
function BookPage({ bookId }) {
  const book = catalogo.books.find((b) => b.id === bookId);
  const colecao = catalogo.collections.find((c) => c.id === book?.collection);
  const qtdColecao = catalogo.books.filter((b) => b.collection === book?.collection).length;
  const colOffer = catalogo.offers.find((o) => o.id === 'colecao-' + book?.collection);
  const bundle = catalogo.offers.find((o) => o.id === 'catalogo-completo');
  const formatos = [
    { id: 'avulso', rotulo: 'Livro digital', detalhe: 'Só este livro · Vol. ' + bookId, qtd: 1, preco: book?.price, checkout: '/checkout?plan=avulso&book=' + bookId },
    { id: colOffer?.id, rotulo: 'Coleção completa', detalhe: qtdColecao + ' livros de ' + book?.collection_name, qtd: qtdColecao, preco: colOffer?.price, checkout: '/checkout?plan=' + encodeURIComponent(colOffer?.id || '') },
    { id: 'catalogo-completo', rotulo: 'Catálogo completo', detalhe: '51 livros · 5 coleções', qtd: 51, preco: bundle?.price, checkout: '/checkout?plan=catalogo-completo' },
  ];
  const [formato, setFormato] = useState(0);
  const [galeria, setGaleria] = useState(0);
  const [paginas, setPaginas] = useState([]);
  const [pagina, setPagina] = useState(0);
  const [previa, setPrevia] = useState(null);
  const [aviso, setAviso] = useState('');
  const [cartOpen, setCartOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const compareIds = useCompare();
  const [liberado, setLiberado] = useState(false);
  const [acessoConferido, setAcessoConferido] = useState(false);
  const cartIds = useCart();
  const favIds = useFavs();
  const [zoom, setZoom] = useState(null);
  const [zoomAmpliado, setZoomAmpliado] = useState(false);
  const [barraFixa, setBarraFixa] = useState(false);
  const compraRef = useRef(null);
  const toqueX = useRef(null);
  useEffect(() => {
    (async () => {
      try {
        const sess = getCustomerSession();
        if (!sess?.access_token) return;
        const email = sess.email || (await fetchMyEmail(sess.access_token));
        if (!email) return;
        const ents = await fetchMyEntitlements(email, sess.access_token);
        setLiberado(entitledBookIds(ents, catalogo.books).has(bookId));
      } catch { /* sem sessão: mostra comprar */ }
      finally { setAcessoConferido(true); }
    })();
  }, [bookId]);
  useEffect(() => { let vivo = true; import('./primeiras-paginas.json').then((m) => { if (vivo) setPaginas((m.default || m)[String(bookId)] || []); }).catch(() => {}); import('./previas-resumo.json').then((m) => { if (vivo) setPrevia((m.default || m)[String(bookId)] || null); }).catch(() => {}); return () => { vivo = false; }; }, [bookId]);
  useEffect(() => { if (book) { document.title = book.title + ' — LOJA DE LIVROS DIGITAIS'; track('book_view', { book_id: book.id, collection: book.collection, source: 'pagina-livro' }); } }, [bookId]); // eslint-disable-line
  if (!book) return <div className="page"><section className="section"><h2>Livro não encontrado</h2><a className="btn btn-gold" href="/">← Voltar ao catálogo</a></section></div>;
  const escolhido = formatos[formato];
  const parcelasDe = (preco) => Math.max(1, Math.min(12, Math.floor(preco / 5)));
  const parcelas = parcelasDe(escolhido.preco);
  const economia = (f) => f.qtd > 1 ? Math.round((1 - (f.preco / f.qtd) / book.price) * 1000) / 10 : 0;
  const dePor = (f) => f.qtd > 1 ? Math.round(f.qtd * book.price * 100) / 100 : null;
  const favorito = favIds.includes(book.id);
  const alternarFavorito = () => { const next = favorito ? favIds.filter((id) => id !== book.id) : [...favIds, book.id]; writeFavs(next); mostrarAviso(favorito ? 'Removido dos favoritos deste aparelho' : '❤️ Salvo nos favoritos deste aparelho'); track('favorite_toggle', { book_id: book.id, favorite: !favorito }); };
  const compartilharLivro = async () => { const url = window.location.origin + '/livro/' + book.id; const texto = 'Olha esse livro: "' + book.title + '" (Vol. ' + book.id + ') da LOJA DE LIVROS DIGITAIS, com prévia gratuita.'; track('share_store_click', { source: 'galeria-livro', book_id: book.id }); if (navigator.share) { try { await navigator.share({ title: book.title, text: texto, url }); return; } catch { /* cancelado */ } } try { await navigator.clipboard.writeText(url); mostrarAviso('🔗 Link do livro copiado'); } catch { mostrarAviso(url); } };
  const relacionados = catalogo.books.filter((b) => b.collection === book.collection && b.id !== bookId).slice(0, 8);
  const mostrarAviso = (t) => { setAviso(t); setTimeout(() => setAviso(''), 6000); };
  const comprar = () => { track('offer_click', { offer_id: escolhido.id, book_id: book.id, collection: book.collection, source: 'pagina-livro' }); window.location.href = escolhido.checkout; };
  useEffect(() => {
    const aoRolar = () => {
      const caixa = compraRef.current;
      const caixaVisivel = caixa ? caixa.getBoundingClientRect().bottom > 0 && caixa.getBoundingClientRect().top < window.innerHeight : false;
      setBarraFixa(window.scrollY > 620 && !caixaVisivel);
    };
    aoRolar();
    window.addEventListener('scroll', aoRolar, { passive: true });
    window.addEventListener('resize', aoRolar);
    return () => { window.removeEventListener('scroll', aoRolar); window.removeEventListener('resize', aoRolar); };
  }, []);
  useEffect(() => {
    document.body.classList.toggle('com-barra-compra', barraFixa);
    return () => document.body.classList.remove('com-barra-compra');
  }, [barraFixa]);
  useEffect(() => {
    if (window.location.hash === '#avaliar') {
      const t = setTimeout(() => document.getElementById('avaliar')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 450);
      return () => clearTimeout(t);
    }
  }, []);
  const atalhoFeito = useRef(false);
  useEffect(() => {
    if (atalhoFeito.current || !acessoConferido) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('previa') === '1') {
      atalhoFeito.current = true;
      setGaleria(2);
      requestAnimationFrame(() => document.querySelector('.amostra-galeria')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    } else if (params.get('comprar') === '1' && !liberado) {
      atalhoFeito.current = true;
      comprar();
    }
  }, [liberado, acessoConferido]); // eslint-disable-line
  const atual = paginas[Math.min(pagina, Math.max(paginas.length - 1, 0))];
  return (
    <div className="page book-page amostra-page"><SocialProof />
      <StoreHeader books={catalogo.books} cartCount={cartIds.length} onCart={() => setCartOpen(true)} />
      <CarrinhoEsperando onOpen={() => setCartOpen(true)} />
      <p className="book-breadcrumb"><a href="/">Loja</a> › <a href={'/?cat=' + book.collection + '#catalogo'}>{book.collection_name}</a> › {book.title}</p>

      <section className="amostra-hero">
        <div className="amostra-galeria">
          <div className="galeria-acoes"><button type="button" className={'galeria-icone' + (favorito ? ' ativo' : '')} aria-pressed={favorito} aria-label={favorito ? 'Remover dos favoritos' : 'Salvar nos favoritos'} onClick={alternarFavorito}>{favorito ? '❤️' : '🤍'}<span>{favorito ? 'Favorito' : 'Favoritar'}</span></button><button type="button" className="galeria-icone" aria-label="Compartilhar este livro" onClick={compartilharLivro}>↗<span>Compartilhar</span></button></div>
          <div className="gallery-main" role="tabpanel" onTouchStart={(e) => { toqueX.current = e.touches[0].clientX; }} onTouchEnd={(e) => { if (toqueX.current == null) return; const dx = e.changedTouches[0].clientX - toqueX.current; toqueX.current = null; if (Math.abs(dx) < 42) return; setGaleria((g) => dx < 0 ? Math.min(2, g + 1) : Math.max(0, g - 1)); }} aria-label={galeria === 0 ? 'Capa do livro' : galeria === 1 ? 'Contracapa do livro' : 'Prévia de leitura'}>
            {galeria === 0 && <BookShowcase3D book={book} author={catalogo.autor} alt={'Capa do livro ' + book.title} />}
            {galeria === 1 && <BookBackCover book={book} author={catalogo.autor} />}
            {galeria === 2 && (
              <div className="flipbook">
                <div className="flipbook-book" key={pagina}>
                  <span className="flipbook-spine" aria-hidden="true" />
                  <article className="flipbook-page">
                    <span className="flipbook-kicker">Prévia real · primeiras páginas</span>
                    <strong>{atual?.chapter || book.title}</strong>
                    {(atual?.text || book.description).split(/\n\s*\n/).slice(0, 3).map((par, i) => <p key={i}>{par}</p>)}
                    <small>{book.title} · página {pagina + 1} de {paginas.length || 1}</small>
                  </article>
                  <span className="flipbook-edge" aria-hidden="true" />
                </div>
                <div className="flipbook-controls">
                  <button type="button" onClick={() => setPagina(Math.max(0, pagina - 1))} disabled={pagina === 0}>← Anterior</button>
                  <span>{paginas.map((_, i) => <i key={i} className={i === pagina ? 'active' : ''} />)}</span>
                  <button type="button" onClick={() => setPagina(Math.min(paginas.length - 1, pagina + 1))} disabled={pagina >= paginas.length - 1}>Folhear →</button>
                </div>
                <p>Prévia gratuita com trecho real. O restante continua na Minha Biblioteca após a compra.</p>
              </div>
            )}
            {galeria < 2 && <button type="button" className="galeria-ampliar" onClick={() => { setZoom(galeria); setZoomAmpliado(false); }}>🔎 Toque para ampliar</button>}
          </div>
          <div className="galeria-pontinhos" role="tablist" aria-label="Posição na galeria">{['Capa', 'Contracapa', 'Prévia'].map((nome, i) => <button key={nome} type="button" role="tab" aria-selected={galeria === i} aria-label={'Ver ' + nome.toLowerCase()} className={galeria === i ? 'ativo' : ''} onClick={() => setGaleria(i)} />)}</div>
          <p className="galeria-dica">Arraste para o lado ou toque nas miniaturas: capa, contracapa e prévia.</p>
          <div className="gallery-thumbs gallery-tabs" role="tablist" aria-label="Ver capa, contracapa ou prévia">
            <button type="button" role="tab" aria-label="Ver capa" aria-selected={galeria === 0} className={galeria === 0 ? 'active' : ''} onClick={() => setGaleria(0)}><BookCover book={book} className="book3d-thumb" /><span className="gallery-thumb-label">Capa</span></button>
            <button type="button" role="tab" aria-label="Ver contracapa" aria-selected={galeria === 1} className={galeria === 1 ? 'active' : ''} onClick={() => setGaleria(1)}><BookBackThumb book={book} /><span className="gallery-thumb-label">Contracapa</span></button>
            <button type="button" role="tab" aria-label="Ver prévia de leitura" aria-selected={galeria === 2} className={galeria === 2 ? 'active' : ''} onClick={() => setGaleria(2)}><span className="gallery-reading-thumb" aria-hidden="true"><b>{book.title}</b><i /><i /><i /></span><span className="gallery-thumb-label">Prévia</span></button>
          </div>
        </div>

        <div className="amostra-info">
          <span className="book-collection">{colecao?.icone} {book.collection_name}</span>
          <h1>{book.title}</h1>
          <p className="amostra-autor">por <strong>{catalogo.autor}</strong> · Volume {book.id} de 51</p>
          <p className="amostra-fatos">{book.pages} páginas{previa ? ' · ' + previa.sumario.length + ' capítulos' : ''} · leitura digital na Minha Biblioteca · {readingEstimate(book.pages)}</p>
          <p className="amostra-desc">{book.description}</p>
          <div className="amostra-formatos" role="radiogroup" aria-label="Escolha o formato de compra">
            <h2>Escolha como quer levar</h2>
            {formatos.map((f, i) => (
              <button key={f.id} type="button" role="radio" aria-checked={formato === i} className={'amostra-formato' + (formato === i ? ' ativo' : '')} onClick={() => setFormato(i)}>
                <span className="amostra-formato-nome">{f.rotulo}</span>
                <span className="amostra-formato-detalhe">{f.detalhe}{f.qtd > 1 ? ' · ' + fmtBRL(f.preco / f.qtd) + ' por livro (' + economia(f).toFixed(1).replace('.', ',') + '% menos que o avulso de ' + fmtBRL(book.price) + ')' : ''}</span>
                <span className="amostra-formato-preco">{dePor(f) && <span className="preco-de">De <s>{fmtBRL(dePor(f))}</s> <em>-{economia(f).toFixed(1).replace('.', ',')}%</em></span>}<span className="preco-por">{dePor(f) ? 'Por ' : ''}{fmtBRL(f.preco)}</span><small>{fmtBRL(precoPix(f.preco))} no Pix · cartão até {parcelasDe(f.preco)}x de {fmtBRL(f.preco / parcelasDe(f.preco))}</small></span>
              </button>
            ))}
          </div>
          <ul className="amostra-aprende">
            {(book.learn || []).map((item) => <li key={item}>✅ {item}</li>)}
          </ul>
        </div>

        <aside className="amostra-compra" ref={compraRef} aria-label="Caixa de compra">
          <span className="amostra-compra-rotulo">{escolhido.rotulo}</span>
          {dePor(escolhido) && <span className="compra-de">De <s>{fmtBRL(dePor(escolhido))}</s> <em className="selo-oferta">-{economia(escolhido).toFixed(1).replace('.', ',')}%</em><small>comprando os {escolhido.qtd} livros avulsos</small></span>}
          <strong className="amostra-preco">{dePor(escolhido) ? 'Por ' : ''}{fmtBRL(escolhido.preco)}</strong>
          <span className="amostra-pix">ou <strong>{fmtBRL(precoPix(escolhido.preco))} no Pix</strong> (5% off)</span>
          <span className="amostra-parcelas">Cartão em até {parcelas}x de {fmtBRL(escolhido.preco / parcelas)} sem juros, ou boleto</span>
          <p className="amostra-entrega">⚡ <strong>Entrega digital</strong> na sua Minha Biblioteca logo após a confirmação do pagamento. Leitura dentro da loja, sem baixar arquivo.</p>
          {formato === 0 && !liberado && <button className="btn btn-cart amostra-btn btn-adicionar" onClick={() => { addToCart(book.id); mostrarAviso('🛒 Livro adicionado ao carrinho'); }}>🛒 Adicionar ao carrinho</button>}
          {liberado && formato === 0
            ? <a className="btn btn-gold btn-big amostra-btn" href={'/ler/' + book.id}>📖 Ler agora na biblioteca</a>
            : <button className="btn btn-gold btn-big amostra-btn btn-comprar-agora" onClick={comprar}>⚡ Comprar agora — {fmtBRL(escolhido.preco)}</button>}
          {formato > 0 && <p className="fineprint">Coleção e catálogo vão direto pelo botão Comprar agora.</p>}
          <ul className="caixa-confianca">
            <li>🏪 <span><strong>Vendido pela</strong> LOJA DE LIVROS DIGITAIS</span></li>
            <li>🔒 <span><strong>Pagamento seguro</strong> via Asaas: Pix, cartão ou boleto</span></li>
            <li>🛡️ <span><strong>Garantia de 7 dias</strong> para pedir reembolso</span></li>
            <li>⚡ <span><strong>Entrega digital</strong> na Minha Biblioteca após a confirmação</span></li>
            <li>📖 <span><strong>Leitura dentro da loja</strong>, sem baixar arquivo</span></li>
          </ul>
          <div className="amostra-acoes">
            <button type="button" className={'btn btn-compare' + (compareIds.includes(book.id) ? ' active' : '')} aria-pressed={compareIds.includes(book.id)} onClick={() => toggleCompare(book, mostrarAviso)}>{compareIds.includes(book.id) ? '✓ Na comparação' : '⇄ Comparar com outro livro'}</button>
            <ShareStore book={book} className="btn btn-share-book" />
            <a className="btn btn-ghost" href={waLink('Olá! Quero saber mais sobre o livro "' + book.title + '" (Vol. ' + book.id + ') da LOJA DE LIVROS DIGITAIS.')} target="_blank" rel="noreferrer">Tirar dúvida no WhatsApp</a>
          </div>
        </aside>
      </section>

      <section className="book-sections">
        <article className="card book-section"><h2>📖 Descrição</h2><p>{book.synopsis || book.description}</p></article>
        <article className="card book-section"><h2>🎯 O que você vai aprender</h2><ul className="learn-list">{(book.learn || []).map((item) => <li key={item}>✅ {item}</li>)}</ul></article>
        <article className="card book-section"><h2>👤 Para quem é</h2><p>{book.audience}</p></article>
      </section>

      {previa && (
        <section className="card preview-section">
          <span className="preview-badge">👀 Prévia gratuita</span>
          <h2>Capítulos deste livro</h2>
          <p className="section-sub">{previa.sumario.length} capítulos reais da edição que você lê na Minha Biblioteca.</p>
          <ol className="amostra-sumario">{previa.sumario.map((t) => <li key={t}>{t}</li>)}</ol>
          <button type="button" className="btn btn-gold btn-big" onClick={() => { setGaleria(2); requestAnimationFrame(() => document.querySelector('.amostra-galeria')?.scrollIntoView({ behavior: 'smooth', block: 'start' })); }}>👀 Ler a prévia gratuita</button>
        </section>
      )}

      <section className="card kindle-flow" aria-label="Da compra à leitura">
        <h2>Da compra à leitura, sem sair da loja</h2>
        <ol className="kindle-steps">
          <li><b>1</b><span><strong>Você compra</strong><small>Pix com 5% off, cartão sem juros (livro avulso até 5x; coleção e catálogo até 12x) ou boleto, via Asaas</small></span></li>
          <li><b>2</b><span><strong>Confirmação do pagamento</strong><small>O sistema confere e libera seu acesso</small></span></li>
          <li><b>3</b><span><strong>Entra na Minha Biblioteca</strong><small>Com seu e-mail, no celular ou no computador</small></span></li>
          <li><b>4</b><span><strong>Lê no nosso leitor</strong><small>Fonte ajustável, tema claro/escuro e progresso salvo</small></span></li>
        </ol>
      </section>

      <AvaliacoesLivro book={book} />
      <PerguntasFrequentes />
      <section className="card juntos" aria-label="Leve junto e economize">
        <h2>Leve junto e economize de verdade</h2>
        <p className="section-sub">Sem estatística inventada: é só a conta. Comprando avulso sai mais caro; levando o conjunto, cada livro sai por menos.</p>
        <div className="juntos-grid">
          {formatos.slice(1).map((f, i) => (
            <article key={f.id} className="juntos-card">
              <h3>{f.rotulo}</h3>
              <p>{f.detalhe}</p>
              <p className="juntos-conta">De <s>{fmtBRL(dePor(f))}</s> comprando avulso<br /><strong>Por {fmtBRL(f.preco)}</strong> · {fmtBRL(f.preco / f.qtd)} por livro<br />Você economiza {fmtBRL(dePor(f) - f.preco)} ({economia(f).toFixed(1).replace('.', ',')}%)</p>
              <p className="pix-line">{fmtBRL(precoPix(f.preco))} no Pix · cartão até {parcelasDe(f.preco)}x de {fmtBRL(f.preco / parcelasDe(f.preco))}</p>
              <button type="button" className="btn btn-gold btn-big" onClick={() => { setFormato(i + 1); track('offer_click', { offer_id: f.id, book_id: book.id, source: 'leve-junto' }); window.location.href = f.checkout; }}>Levar {i === 0 ? 'a coleção completa' : 'o catálogo completo'}</button>
            </article>
          ))}
        </div>
      </section>

      <section className="card sobre-autor" aria-label="Sobre o autor">
        <span className="autor-iniciais" aria-hidden="true">ES</span>
        <div>
          <h2>Sobre o autor</h2>
          <p><strong>{catalogo.autor}</strong> é o autor dos 51 livros da LOJA DE LIVROS DIGITAIS, organizados em 5 coleções: Vendas e Marketing Digital, Gestão e Finanças, Tecnologia e Inteligência Artificial, Desenvolvimento e Crescimento e Fé, Vida e Sucesso. Os livros são práticos, em português simples, para aplicar na vida e no negócio.</p>
          <div className="autor-video-slot" aria-label="Vídeo do autor em breve">
            <span aria-hidden="true">🎬</span>
            <p><strong>Uma palavra do autor, em vídeo, está a caminho.</strong><br />Enquanto isso, conheça os livros pela prévia gratuita e tire qualquer dúvida no WhatsApp da loja.</p>
          </div>
          <p className="autor-links"><a href={'/?cat=' + book.collection + '#catalogo'}>Ver a coleção {book.collection_name}</a> · <a href="/#catalogo">Ver todos os 51 livros</a></p>
        </div>
      </section>

      <section className="card product-details"><h2>Detalhes do livro</h2>
        <div className="detalhes-grade">
          <div><span aria-hidden="true">📄</span><small>Páginas</small><strong>{book.pages} páginas reais</strong></div>
          {previa && <div><span aria-hidden="true">🧭</span><small>Capítulos</small><strong>{previa.sumario.length} capítulos</strong></div>}
          <div><span aria-hidden="true">🗣️</span><small>Idioma</small><strong>Português</strong></div>
          <div><span aria-hidden="true">📱</span><small>Formato</small><strong>Livro digital</strong></div>
          <div><span aria-hidden="true">📚</span><small>Coleção</small><strong>{book.collection_name}</strong></div>
          <div><span aria-hidden="true">🔢</span><small>Volume</small><strong>{book.id} de 51</strong></div>
          <div><span aria-hidden="true">⏱️</span><small>Tempo de leitura</small><strong>{readingEstimate(book.pages)}</strong></div>
          <div><span aria-hidden="true">✍️</span><small>Autor</small><strong>{catalogo.autor}</strong></div>
          <div><span aria-hidden="true">⚡</span><small>Entrega</small><strong>Digital, após confirmação</strong></div>
        </div>
        <p className="fineprint">Tempo de leitura é uma estimativa pela quantidade de páginas; cada pessoa lê no seu ritmo.</p>
      </section>

      {relacionados.length > 0 && (
        <section className="section">
          <h2>Você também vai gostar</h2>
          <p className="section-sub">Outros livros da coleção {book.collection_name}, com prévia gratuita.</p>
          <div className="grid grid-books">
            {relacionados.map((b) => (
              <article key={b.id} className="card book-card">
                <a className="book-card-link" href={'/livro/' + b.id}>
                  <BookCover book={b} className="book3d-card" alt={'Capa do livro ' + b.title} />
                  <div className="book-info">
                    <span className="book-collection">{colecao?.icone} {b.collection_name}</span>
                    <h3>{b.title}</h3>
                    <p className="book-meta">Vol. {b.id} · {b.pages} páginas · Leitura digital</p>
                    <p className="book-price">{fmtBRL(b.price)}<span className="pix-line">{fmtBRL(precoPix(b.price))} no Pix</span></p>
                    <span className="btn btn-gold btn-small">Ver sinopse e comprar</span>
                  </div>
                </a>
              </article>
            ))}
          </div>
        </section>
      )}

      <p style={{ textAlign: 'center', marginTop: 34 }}><a className="btn btn-ghost" href="/">← Voltar ao catálogo completo</a></p>
      <footer className="footer">
        <img draggable={false} {...LOGO_SIZE} loading="lazy" decoding="async" className="footer-logo" src="/logo-appfacil-livros-clara.png" alt="LOJA DE LIVROS DIGITAIS" />
        <p><strong>Loja especialista em livros</strong> · Autor: {catalogo.autor}</p>
        <p className="fineprint"><a href="/privacidade">Política de Privacidade</a> · <a href="/termos">Termos de Uso</a> · <a href="/sobre-atualizacoes">Sobre e atualizações</a> · {versionLabel()}</p>
      </footer>
      {barraFixa && (
        <div className="barra-compra-fixa" role="region" aria-label="Comprar este livro">
          <span className="barra-compra-preco"><strong>{fmtBRL(escolhido.preco)}</strong><small>{fmtBRL(precoPix(escolhido.preco))} no Pix · {escolhido.rotulo}</small></span>
          {liberado && formato === 0
            ? <a className="btn btn-gold" href={'/ler/' + book.id}>📖 Ler agora</a>
            : <button type="button" className="btn btn-gold" onClick={comprar}>⚡ Comprar agora</button>}
        </div>
      )}
      {zoom !== null && (
        <div className="zoom-fundo" role="dialog" aria-modal="true" aria-label={zoom === 0 ? 'Capa ampliada' : 'Contracapa ampliada'} onClick={() => setZoom(null)}>
          <div className="zoom-caixa" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="zoom-fechar" aria-label="Fechar imagem ampliada" onClick={() => setZoom(null)}>✕ Fechar</button>
            <div className="zoom-area">
              <img draggable={false} className={'zoom-img' + (zoomAmpliado ? ' ampliada' : '')} src={zoom === 0 ? coverSrc(book) : backCoverSrc(book)} alt={(zoom === 0 ? 'Capa' : 'Contracapa') + ' do livro ' + book.title} onClick={() => setZoomAmpliado((v) => !v)} />
            </div>
            <p className="zoom-dica">Toque na imagem para {zoomAmpliado ? 'voltar ao tamanho normal' : 'ampliar mais'} · no celular, use a pinça dos dedos.</p>
            <div className="zoom-miniaturas">
              <button type="button" aria-label="Ver capa ampliada" aria-pressed={zoom === 0} className={zoom === 0 ? 'ativo' : ''} onClick={() => { setZoom(0); setZoomAmpliado(false); }}><BookCover book={book} className="book3d-thumb" /><span>Capa</span></button>
              <button type="button" aria-label="Ver contracapa ampliada" aria-pressed={zoom === 1} className={zoom === 1 ? 'ativo' : ''} onClick={() => { setZoom(1); setZoomAmpliado(false); }}><BookBackThumb book={book} /><span>Contracapa</span></button>
            </div>
          </div>
        </div>
      )}
      {aviso && <div className="toast" role="status" aria-live="polite">{aviso}</div>}
      {cartOpen && <CartDrawer open onClose={() => setCartOpen(false)} onCheckout={(items) => { setCartOpen(false); if (items.length === 1) window.location.href = '/checkout?plan=avulso&book=' + items[0].id; else window.location.href = '/checkout?plan=carrinho&books=' + items.map((b) => b.id).join(','); }} />}
      <CompareBar books={catalogo.books} onOpen={() => setCompareOpen(true)} />
      {compareOpen && <CompareModal books={catalogo.books} onClose={() => setCompareOpen(false)} onBuy={(b) => { setCompareOpen(false); window.location.href = '/checkout?plan=avulso&book=' + b.id; }} />}
    </div>
  );
}

// ---------------- Retorno do pagamento (/pagamento-concluido) ----------------
// Rota legada mantida só como retorno genérico: o pagamento hoje é no
// checkout da loja (Asaas) e a liberação sai no webhook. Quem cair aqui
// (link antigo) é levado para a Minha Biblioteca, sem marca de provedor.
function PagamentoConcluido() {
  useEffect(() => {
    const t = setTimeout(() => { window.location.replace('/minha-biblioteca'); }, 4000);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="page"><section className="section"><div className="quiz-box">
      <img draggable={false} {...LOGO_SIZE} loading="eager" decoding="async" className="footer-logo footer-logo-light" src="/logo-appfacil-livros.png" alt="LOJA DE LIVROS DIGITAIS" />
      <div className="success-icon">🎉</div><h2>Pagamento recebido!</h2>
      <p className="section-sub">Seu acesso é liberado na Minha Biblioteca no e-mail informado na compra, assim que o pagamento confirma. Estamos te levando para lá…</p>
      <div className="quiz-actions">
        <a className="btn btn-gold btn-big" href="/minha-biblioteca">📚 Ir para Minha Biblioteca</a>
        <a className="btn btn-whats btn-big" href={waLink('Olá! Acabei de pagar e quero confirmar a liberação do meu acesso na LOJA DE LIVROS DIGITAIS.')} target="_blank" rel="noreferrer">💬 Confirmar no WhatsApp</a>
        <a className="btn btn-ghost" href="/">← Voltar ao catálogo</a>
      </div>
    </div></section></div>
  );
}


// ---------------- Páginas legais (aprovadas pelo dono em 29/12/2026) ----------------
function LegalPage({ tipo }) {
  const privacidade = tipo === 'privacidade';
  useEffect(() => {
    document.title = (privacidade ? 'Política de Privacidade' : 'Termos de Uso') + ' — LOJA DE LIVROS DIGITAIS';
  }, [privacidade]);
  return (
    <div className="page">
      <header className="topbar">
        <a className="brand" href="/"><img draggable={false} {...LOGO_SIZE} loading="eager" decoding="async" src="/logo-appfacil-livros.png" alt="LOJA DE LIVROS DIGITAIS" /></a>
        <nav><a className="btn btn-ghost btn-small" href="/">Voltar à loja</a></nav>
      </header>
      <main className="section legal-page">
        <p className="badge">{privacidade ? 'Privacidade e LGPD' : 'Termos de Uso'}</p>
        <h2>{privacidade ? 'Política de Privacidade' : 'Termos de Uso'}</h2>
        <p className="fineprint">Versão aprovada e publicada em 29/12/2026. Vale a versão publicada nesta página na data da compra.</p>
        {privacidade ? (<>
          <h3>Quem somos</h3>
          <p>A LOJA DE LIVROS DIGITAIS vende livros digitais com leitura dentro do site, na Minha Biblioteca. Responsável pelos dados: Eliwelton Severino dos Santos, autor e responsável pela loja. Contato pelo WhatsApp da loja: {waDisplay()}.</p>
          <h3>Dados que coletamos</h3>
          <ul>
            <li><strong>Compra e acesso:</strong> nome, e-mail, CPF ou CNPJ e telefone/WhatsApp, pedidos no fechamento para criar o pedido, processar o pagamento no Asaas e liberar a leitura no e-mail informado.</li>
            <li><strong>Quiz e recomendações:</strong> suas respostas, para indicar livros e, com seu consentimento, enviar a recomendação.</li>
            <li><strong>Chatbot:</strong> mensagens da conversa, para responder, melhorar o atendimento e registrar pedidos de contato consentidos.</li>
            <li><strong>Leitura:</strong> progresso de leitura e preferências de lembrete (push/e-mail), só com seu consentimento por canal.</li>
            <li><strong>Uso da loja:</strong> cliques em livros/ofertas, para entender o que interessa e melhorar a loja.</li>
          </ul>
          <h3>Para que usamos</h3>
          <p>Executar a compra e liberar o acesso, atender você, enviar lembretes consentidos, prevenir fraude e abuso, e melhorar a loja. Não vendemos seus dados. Pagamento é processado pelo Asaas; não guardamos número de cartão. Para operar, compartilhamos só o necessário com: Asaas (pagamento), Supabase (banco e autenticação), Cloudflare e Vercel (hospedagem) e Resend (avisos e lembretes por e-mail, quando aplicável).</p>
          <h3>Retenção</h3>
          <p>Pedidos e acessos ficam enquanto durar sua biblioteca e pelos prazos legais/fiscais. Leads, respostas do quiz e conversas do chatbot são mantidos para atendimento e melhoria e podem ser apagados a seu pedido. Progresso de leitura fica enquanto sua conta existir.</p>
          <h3>Seus direitos (LGPD)</h3>
          <p>Você pode pedir acesso, correção, exclusão, portabilidade e revogação de consentimento dos seus dados, e informações sobre compartilhamento. Fale pelo WhatsApp da loja ({waDisplay()}) informando o e-mail usado na compra. Respondemos no prazo legal.</p>
          <h3>Cookies e armazenamento local</h3>
          <p>Usamos armazenamento do navegador para carrinho, sessão da biblioteca e progresso. Não usamos isso para vender dados a terceiros.</p>
        </>) : (<>
          <h3>O produto</h3>
          <p>São 51 livros digitais em 5 coleções, vendidos avulsos, por coleção, no carrinho ou no catálogo completo, com leitura dentro do site, na Minha Biblioteca, liberada no e-mail informado na compra. O acesso à biblioteca é por link enviado a esse e-mail, sem senha. Não entregamos PDF nem arquivo para download; o acesso é pessoal e intransferível.</p>
          <h3>Preço e pagamento</h3>
          <p>Preços exibidos na loja, validados no servidor no fechamento. Pix tem 5% de desconto sobre o preço exibido; cartão em até 12x sem juros (parcela mínima de R$ 5,00) ou boleto, via Asaas. A liberação acontece após a confirmação do pagamento pelo Asaas. No boleto, a confirmação pode levar de 1 a 2 dias úteis após o pagamento. Confira o e-mail digitado no fechamento: é nele que o acesso é liberado.</p>
          <h3>Acesso e uso</h3>
          <p>É proibido copiar, reproduzir, revender ou compartilhar o conteúdo dos livros, bem como tentar baixar o acervo ou burlar proteções. O acesso pode ser suspenso em caso de abuso, fraude ou chargeback.</p>
          <h3>Garantia, arrependimento e reembolso</h3>
          <p>Você tem 7 dias corridos de garantia a partir da confirmação do pagamento: se não gostar, peça o reembolso pelo WhatsApp da loja ({waDisplay()}), informando o e-mail da compra. Isso inclui o direito de arrependimento de compras pela internet (art. 49 do CDC). Aprovado o reembolso, o valor volta pelo mesmo meio de pagamento, nos prazos do Asaas e do seu banco, e o acesso aos livros reembolsados é desativado. Problemas de acesso: chame no WhatsApp com o e-mail da compra e o comprovante.</p>
          <h3>Propriedade intelectual</h3>
          <p>Capas, logomarca e conteúdo dos livros são protegidos por direitos autorais. A compra concede licença pessoal de leitura, não transfere direitos sobre a obra.</p>
          <h3>Alterações</h3>
          <p>Estes termos podem ser atualizados; vale a versão publicada nesta página na data da compra.</p>
        </>)}
        <p><a href={privacidade ? '/termos' : '/privacidade'}>{privacidade ? 'Ver Termos de Uso' : 'Ver Política de Privacidade'}</a> · <a href="/">Voltar à loja</a></p>
      <SocialProof /></main>
    </div>
  );
}

// ---------------- Quiz ----------------
function Quiz({ books, offerById, colecaoInfo, onQueroColecao, onReceber }) {
  const [passo, setPasso] = useState(0);
  const [respostas, setRespostas] = useState({});
  const [resultado, setResultado] = useState(null);

  const responder = async (opcao) => {
    const novas = { ...respostas, [QUIZ[passo].id]: opcao.texto, ...(opcao.colecao ? { ['colecao_' + QUIZ[passo].id]: opcao.colecao } : {}), ...(opcao.trilha ? { trilha_qtd: opcao.trilha } : {}) };
    setRespostas(novas);
    if (passo < QUIZ.length - 1) {
      setPasso(passo + 1);
      return;
    }
    // Conta os pontos por coleção
    const pontos = {};
    Object.entries(novas).forEach(([k, v]) => {
      if (k.startsWith('colecao_')) pontos[v] = (pontos[v] || 0) + 1;
    });
    const recomendada = Object.entries(pontos).sort((a, b) => b[1] - a[1])[0]?.[0] || 'vendas';
    const qtd = Math.min(novas.trilha_qtd || 3, books.filter((b) => b.collection === recomendada).length);
    const trilha = books.filter((b) => b.collection === recomendada).slice(0, qtd);
    setResultado({ colecao: recomendada, trilha });
    track('quiz_complete', { collection: recomendada });
    await insertRow('quiz_responses', {
      id: uuid(),
      answers: novas,
      recommended_collection: recomendada,
      trail: trilha.map((b) => b.id),
    });
  };

  const refazer = () => { setPasso(0); setRespostas({}); setResultado(null); };

  if (resultado) {
    const info = colecaoInfo(resultado.colecao);
    const oferta = offerById('colecao-' + resultado.colecao);
    return (
      <div className="quiz-box">
        <p className="badge">Sua recomendação</p>{info?.imagem && <img draggable={false} width="1200" height="571" loading="lazy" decoding="async" className="quiz-collection-img" src={info.imagem} alt={info.nome} />}
        <h2>{info?.icone} Comece por: {info?.nome}</h2>
        <p className="section-sub">{info?.desc} Sua trilha de leitura, na ordem:</p>
        <ol className="trail">
          {resultado.trilha.map((b) => (
            <li key={b.id}>
              <BookCover book={b} className="book3d-trail" />
              <div><strong>{b.title}</strong><span>Vol. {b.id} · {b.pages} páginas</span></div>
            </li>
          ))}
        </ol>
        <div className="quiz-actions">
          {oferta && (
            <button className="btn btn-gold btn-big" onClick={() => onQueroColecao(oferta)}>
              Quero a coleção por {fmtBRL(oferta.price)}
            </button>
          )}
          <button className="btn btn-ghost" onClick={() => onReceber(resultado.colecao)}>Receber novidades dessa coleção</button>
          <button className="btn btn-ghost" onClick={refazer}>Refazer o quiz</button>
        </div>
      </div>
    );
  }

  const atual = QUIZ[passo];
  return (
    <div className="quiz-box">
      <p className="badge">Quiz rápido · {passo + 1} de {QUIZ.length}</p>
      <h2>Por onde você deve começar?</h2>
      <div className="quiz-progress"><div style={{ width: `${((passo + 1) / QUIZ.length) * 100}%` }} /></div>
      <p className="quiz-question">{atual.pergunta}</p>
      <div className="quiz-options">
        {atual.opcoes.map((o) => (
          <button key={o.texto} className="quiz-option" onClick={() => responder(o)}>{o.texto}</button>
        ))}
      </div>
    </div>
  );
}

// ---------------- Captura de lead ----------------
function LeadForm({ interesse, setInteresse, mostrarAviso }) {
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [whats, setWhats] = useState('');
  const [consent, setConsent] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [feito, setFeito] = useState(false);

  const enviar = async (e) => {
    e.preventDefault();
    if (nome.trim().length < 2) return mostrarAviso('Escreva seu nome para continuar 🙂');
    if (!consent) return mostrarAviso('Marque a caixinha de autorização para a gente poder te avisar 🙂');
    setEnviando(true);
    const onde = await insertRow('leads', {
      id: uuid(),
      name: nome.trim(),
      email: email.trim() || null,
      whatsapp: whats.trim() || null,
      collection: interesse || null,
      source: 'funil',
      consent: true,
    });
    track('lead_created', { collection: interesse || null });
    setEnviando(false);
    setFeito(true);
    mostrarAviso(onde === 'supabase' ? '✅ Cadastro recebido! Obrigado.' : '✅ Cadastro salvo neste aparelho. Obrigado!');
  };

  if (feito) {
    return (
      <div className="quiz-box success">
        <div className="success-icon">🎉</div>
        <h2>Você entrou para a lista!</h2>
        <p className="section-sub">Vamos te avisar das novidades e ofertas da LOJA DE LIVROS DIGITAIS. Quer falar agora?</p>
        <a className="btn btn-gold" href={waLink('Olá! Acabei de me cadastrar no site da LOJA DE LIVROS DIGITAIS e quero saber mais.')}
           target="_blank" rel="noreferrer" onClick={() => track('whatsapp_click', { source: 'lead' })}>
          💬 Chamar no WhatsApp
        </a>
      </div>
    );
  }

  return (
    <div className="quiz-box">
      <p className="badge">Lista de lançamento</p>
      <h2>Receba novidades e ofertas</h2>
      <p className="section-sub">Deixe seu contato e avisamos quando tiver lançamento, promoção e conteúdo novo. Sem spam.</p>
      <form onSubmit={enviar} className="form form-grid">
        <label>Seu nome *
          <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Maria Silva" required />
        </label>
        <label>Seu e-mail
          <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@email.com" type="email" />
        </label>
        <label>Seu WhatsApp
          <input value={whats} onChange={(e) => setWhats(e.target.value)} placeholder="(81) 99999-9999" inputMode="tel" />
        </label>
        <label>Coleção de interesse
          <select value={interesse} onChange={(e) => setInteresse(e.target.value)}>
            <option value="">Todas / ainda não sei</option>
            {catalogo.collections.map((c) => (
              <option key={c.id} value={c.id}>{c.icone} {c.nome}</option>
            ))}
          </select>
        </label>
        <label className="consent">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>Autorizo a LOJA DE LIVROS DIGITAIS a me enviar novidades e ofertas por e-mail/WhatsApp. Posso cancelar quando quiser. *</span>
        </label>
        <button className="btn btn-gold btn-big" disabled={enviando}>
          {enviando ? 'Enviando...' : 'Quero receber as novidades'}
        </button>
      </form>
      {!supabaseConfigured && <p className="fineprint">Os cadastros ficam salvos neste navegador por enquanto.</p>}
    </div>
  );
}

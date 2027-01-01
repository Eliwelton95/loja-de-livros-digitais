import { Suspense, lazy, memo, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import catalogo from './catalogo.json';
const Admin = lazy(() => import('./Admin.jsx'));
const Biblioteca = lazy(() => import('./Library.jsx').then((m) => ({ default: m.Biblioteca })));
const Leitor = lazy(() => import('./Library.jsx').then((m) => ({ default: m.Leitor })));
const Checkout = lazy(() => import('./Checkout.jsx'));
import { BookBackCover, BookBackThumb, BookCover, BookShowcase3D } from './BookCover.jsx';
import { InstallBanner } from './pwa.jsx';
import { Chatbot } from './Chatbot.jsx';
import { versionLabel } from './version.js';
import { AboutUpdates, VersionNotice } from './version.jsx';
import { fmtBRL, uuid, insertRow, track, fetchCatalogFromSupabase, supabaseConfigured, getCustomerSession, fetchMyEmail, fetchMyEntitlements, entitledBookIds, mergeBooks, mergeOffers, precoPix, getCachedStoreSettings, fetchStoreSettings, parseAuthCallback, authCallbackIntent } from './lib.js';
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
function AvaliacoesLivro({book,amostra=false}){
  const [lista,setLista]=useState(null); const [nome,setNome]=useState(''); const [estrelas,setEstrelas]=useState(5); const [texto,setTexto]=useState(''); const [msg,setMsg]=useState('');
  useEffect(()=>{let vivo=true;(async()=>{try{const {supabaseRest}=await import('./lib.js');const res=await supabaseRest(`book_reviews?select=name,stars,comment,created_at&book_id=eq.${book.id}&approved=eq.true&order=created_at.desc&limit=20`);const data=res.ok?await res.json():[];if(vivo)setLista(Array.isArray(data)?data:[])}catch{if(vivo)setLista([])}})();return()=>{vivo=false}},[book.id]);
  const enviar=async(e)=>{e.preventDefault();try{const {insertRow}=await import('./lib.js');const r=await insertRow('book_reviews',{book_id:book.id,name:nome.trim(),stars:estrelas,comment:texto.trim(),approved:false});if(r!=='supabase')throw new Error(r);setMsg('✅ Obrigado! Sua avaliação foi enviada e aparece após aprovação.');setNome('');setTexto('')}catch{setMsg('Não foi possível enviar agora. Tente de novo em instantes.')}};
  const media=lista&&lista.length?(lista.reduce((s,r)=>s+r.stars,0)/lista.length):0;
  return <section className="card reviews" aria-label="Avaliações de leitores">
    <h2>{amostra?'Avaliações de leitores':'⭐ Avaliações de leitores'}</h2>
    {lista===null?<p>Carregando avaliações…</p>:lista.length===0?<p>{amostra?'Este livro ainda não tem avaliação de leitor publicada. Aqui não tem nota nem contagem inventada: quando um leitor de verdade avaliar e a avaliação for aprovada, ela aparece nesta seção.':'Ainda sem avaliações aprovadas para este livro. Seja o primeiro leitor a avaliar — avaliação de verdade, de quem leu.'}</p>:<>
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
      <button type="button" onClick={()=>goSection('quiz')}><span>🧭 Quiz de leitura</span><span aria-hidden="true">›</span></button>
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
  <p className="fineprint">Dica: coleções e catálogo completo têm desconto maior na área de ofertas.</p>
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
  else {
    const ler = path.match(/^\/ler\/(\d+)\/?$/);
    const livro = path.match(/^\/livro\/(\d+)\/?$/);
    if (ler) page = <Suspense fallback={<div className="page"><p>Abrindo seu livro...</p></div>}><Leitor bookId={ler[1]} /></Suspense>;
    else if (livro) page = (Number(livro[1]) === 37 && new URLSearchParams(window.location.search).get('novo') === '1') ? <BookPageSample bookId={37} /> : <BookPage bookId={Number(livro[1])} />;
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
          <h1>Pare de trabalhar muito e <span className="gold">lucrar pouco.</span></h1>
          <p className="hero-sub">{settings?.hero_texto || 'Livros práticos para vender mais, organizar o dinheiro, fortalecer a fé, cuidar da família e crescer com propósito. Linguagem simples e um passo para aplicar hoje.'}</p>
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
            <button className="btn btn-gold btn-big" onClick={() => abrirPedido(bundle)}>
              Quero acesso completo — {fmtBRL(bundle.price)}
            </button>
            <button className="btn btn-ghost btn-big" onClick={() => irPara(quizRef)}>Qual livro é para mim? →</button>
          </div>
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
function BookPage({ bookId }) {
  const [books, setBooks] = useState(catalogo.books);
  const [offers, setOffers] = useState(catalogo.offers);
  const [pedido, setPedido] = useState(null);
  const [aviso, setAviso] = useState('');
  const [liberado, setLiberado] = useState(false); const [cartOpen,setCartOpen]=useState(false); const cartIds=useCart(); const [galeria,setGaleria]=useState(0);
  const [previa,setPrevia]=useState(null); const [paginas,setPaginas]=useState([]); const [pagina,setPagina]=useState(0); const [virando,setVirando]=useState(''); const toqueX=useRef(null); const [compareOpen,setCompareOpen]=useState(false); const compareIds=useCompare();
  useEffect(()=>{let vivo=true;import('./primeiras-paginas.json').then((m)=>{if(vivo){setPaginas((m.default||m)[String(bookId)]||[]);setPagina(0)}}).catch(()=>{});import('./previas-resumo.json').then((m)=>{if(vivo)setPrevia((m.default||m)[String(bookId)]||null)}).catch(()=>{});return()=>{vivo=false}},[bookId]);

  useEffect(() => {
    fetchCatalogFromSupabase().then((data) => {
      if (data) {
        // Mantém sinopse/aprendizados do catálogo embutido se o banco não tiver esses campos.
        const nextBooks=mergeBooks(catalogo.books, data.books);
        const nextOffers=mergeOffers(catalogo.offers, data.offers).filter((o) => o.active !== false);
        setBooks((prev)=>(sameJson(prev,nextBooks)?prev:nextBooks));
        setOffers((prev)=>(sameJson(prev,nextOffers)?prev:nextOffers));
      }
    });
  }, []);

  const book = books.find((b) => b.id === bookId) || catalogo.books.find((b) => b.id === bookId);
  const avulso = offers.find((o) => o.id === 'avulso') || catalogo.offers.find((o) => o.id === 'avulso');
  const colecao = catalogo.collections.find((c) => c.id === book?.collection);
  const relacionados = books.filter((b) => b.collection === book?.collection && b.id !== bookId).slice(0, 4);
  const combine = recommendBooks(books,[bookId],{limit:8}).filter((b)=>b.collection!==book?.collection).slice(0,4);

  useEffect(() => { if (book) { document.title = `${book.title} — LOJA DE LIVROS DIGITAIS`; rememberViewed(book.id); track('book_view', { book_id: book.id, collection: book.collection, source: 'pagina-livro' }); } }, [bookId]); // eslint-disable-line
  const [acessoConferido, setAcessoConferido] = useState(false);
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

  const mostrarAviso = (t) => { setAviso(t); setTimeout(() => setAviso(''), 6000); };
  if (!book) return (
    <div className="page"><section className="section"><div className="quiz-box">
      <h2>Livro não encontrado</h2><p className="section-sub">Esse volume não existe no catálogo.</p>
      <a className="btn btn-gold" href="/">← Voltar ao catálogo</a>
    </div></section></div>
  );

  const comprar = () => {
    track('offer_click', { offer_id: avulso.id, book_id: book.id, collection: book.collection, source: 'pagina-livro' });
    window.location.href = `/checkout?plan=avulso&book=${book.id}`;
  };

  // Atalhos do chatbot: ?comprar=1 abre o checkout e ?previa=1 abre a
  // aba Leitura folheável. Quem já tem o livro não vê checkout de novo.
  const atalhoFeito = useRef(false);
  useEffect(() => {
    if (atalhoFeito.current || liberado || !acessoConferido) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('previa') === '1') {
      atalhoFeito.current = true;
      setGaleria(2);
      requestAnimationFrame(()=>document.querySelector('.gallery-main')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    } else if (params.get('comprar') === '1') {
      atalhoFeito.current = true;
      comprar();
    }
  }, [liberado, acessoConferido]); // eslint-disable-line

  return (
    <div className="page book-page"><SocialProof />
      <StoreHeader books={books} cartCount={cartIds.length} onCart={()=>setCartOpen(true)} />
      <p className="book-breadcrumb"><a href="/">Início</a> › <a href={`/?cat=${book.collection}#catalogo`}>{book.collection_name}</a> › Volume {book.id}</p>

      <section className="book-hero">
        <div className="book-cover-wrap">
          <div className={'gallery-main galeria-'+['capa','contracapa','leitura'][galeria]} role="tabpanel" aria-label={galeria===0?'Capa do livro':galeria===1?'Contracapa do livro':'Leitura do livro'}>
            {galeria===0 && <BookShowcase3D book={book} author={catalogo.autor} alt={`Capa do livro ${book.title}, em formato físico e vista de lado`} />}
            {galeria===1 && <BookBackCover book={book} author={catalogo.autor} />}
            {galeria===2 && (()=>{const lista=paginas;const atual=lista[Math.min(pagina,Math.max(lista.length-1,0))];const ir=(d)=>{const alvo=Math.min(Math.max(pagina+d,0),lista.length-1);if(alvo===pagina)return;setVirando(d>0?'next':'prev');setTimeout(()=>{setPagina(alvo);setVirando('');requestAnimationFrame(()=>document.querySelector('.flipbook-controls')?.scrollIntoView({behavior:'smooth',block:'nearest'}))},180)};return (
              <div className="flipbook" onTouchStart={(e)=>{toqueX.current=e.touches[0].clientX}} onTouchEnd={(e)=>{const dx=e.changedTouches[0].clientX-(toqueX.current||0);if(Math.abs(dx)>42)ir(dx<0?1:-1)}}>
                <div className={'flipbook-book'+(virando?' turning-'+virando:'')} key={pagina}>
                  <span className="flipbook-spine" aria-hidden="true" />
                  <article className="flipbook-page">
                    <span className="flipbook-kicker">Prévia real · primeiras páginas</span>
                    <strong>{atual?.chapter||book.title}</strong>
                    {(atual?.text||book.description).split(/\n\s*\n/).slice(0,3).map((par,i)=><p key={i}>{par}</p>)}
                    <small>{book.title} · página {pagina+1} de {lista.length||1}</small>
                  </article>
                  <span className="flipbook-edge" aria-hidden="true" />
                </div>
                <div className="flipbook-controls">
                  <button type="button" onClick={()=>ir(-1)} disabled={pagina===0}>← Anterior</button>
                  <span>{lista.map((_,i)=><i key={i} className={i===pagina?'active':''} />)}</span>
                  <button type="button" onClick={()=>ir(1)} disabled={pagina>=lista.length-1}>Folhear →</button>
                </div>
                <p>Arraste ou toque em Folhear. O restante continua na Minha Biblioteca após a compra.</p>
              </div>)})()}
          </div>
          <div className="gallery-thumbs gallery-tabs" role="tablist" aria-label="Ver capa, contracapa ou leitura do livro">
            <button type="button" role="tab" aria-label="Ver capa" aria-selected={galeria===0} aria-pressed={galeria===0} className={galeria===0?'active':''} onClick={()=>setGaleria(0)}><BookCover book={book} className="book3d-thumb" /><span className="gallery-thumb-label">Capa</span></button>
            <button type="button" role="tab" aria-label="Ver contracapa" aria-selected={galeria===1} aria-pressed={galeria===1} className={galeria===1?'active':''} onClick={()=>setGaleria(1)}><BookBackThumb book={book} /><span className="gallery-thumb-label">Contracapa</span></button>
            <button type="button" role="tab" aria-label="Ver leitura" aria-selected={galeria===2} aria-pressed={galeria===2} className={galeria===2?'active':''} onClick={()=>{setGaleria(2);requestAnimationFrame(()=>document.querySelector('.gallery-main')?.scrollIntoView({behavior:'smooth',block:'start'}))}}><span className="gallery-reading-thumb" aria-hidden="true"><b>{book.title}</b><i /><i /><i /></span><span className="gallery-thumb-label">Leitura</span></button>
          </div>
        </div>
        <div className="book-hero-info">
          <span className="book-collection">{colecao?.icone} {book.collection_name}</span>
          <h1>{book.title}</h1>
          <p className="book-meta">Volume {book.id} da Série LOJA DE LIVROS DIGITAIS · {book.pages} páginas · leitura na Minha Biblioteca</p><p className="honest-facts"><span>👀 Prévia gratuita com trechos reais</span><span>⏱️ {readingEstimate(book.pages)}</span><span>⚡ Entrega digital após a confirmação</span></p><div className="detail-pills"><span>Formato digital</span><span>{book.pages} páginas</span><span>Autor: {catalogo.autor}</span><span>{book.collection_name}</span></div>
          <div className="book-buy-box">
            <div><span className="book-price-label">Livro avulso</span><strong className="price-big">{fmtBRL(book.price)}</strong>
            <span className="book-pix-price">ou {fmtBRL(precoPix(book.price))} no Pix (5% off)</span>
            <span className="book-pay-note">Pix com 5% off, cartão em até 12x sem juros ou boleto, via Asaas</span></div>
            {liberado ? (
              <a className="btn btn-gold btn-big" href={`/ler/${book.id}`}>📖 Ler agora na biblioteca</a>
            ) : (
              <button className="btn btn-gold btn-big" onClick={comprar}>🛒 Comprar agora — {fmtBRL(book.price)}</button>
            )}
            <button className="btn btn-cart" onClick={()=>{addToCart(book.id);mostrarAviso('🛒 Livro adicionado ao carrinho')}}>Adicionar ao carrinho</button>
            <button type="button" className={'btn btn-compare'+(compareIds.includes(book.id)?' active':'')} aria-pressed={compareIds.includes(book.id)} onClick={()=>toggleCompare(book,mostrarAviso)}>{compareIds.includes(book.id)?'✓ Na comparação':'⇄ Comparar com outro livro'}</button>
            <ShareStore book={book} className="btn btn-share-book" />
            <a className="btn btn-ghost" href={waLink(`Olá! Quero saber mais sobre o livro "${book.title}" (Vol. ${book.id}) da Série LOJA DE LIVROS DIGITAIS.`)}
               target="_blank" rel="noreferrer" onClick={() => track('whatsapp_click', { book_id: book.id, collection: book.collection, source: 'pagina-livro' })}>
              Tirar dúvida no WhatsApp
            </a>
            <p className="fineprint">Após a confirmação do pagamento, a leitura é liberada na sua Minha Biblioteca — sem baixar arquivo.</p>
          </div>
        </div>
      </section>


      
      <section className="book-sections">
        <article className="card book-section">
          <h2>📖 Sinopse</h2>
          <p>{book.synopsis || book.description}</p>
        </article>
        <article className="card book-section">
          <h2>🎯 O que você vai aprender</h2>
          <ul className="learn-list">
            {(book.learn || []).map((item) => <li key={item}>✅ {item}</li>)}
          </ul>
        </article>
        <article className="card book-section">
          <h2>👤 Para quem é</h2>
          <p>{book.audience}</p>
          <p className="book-meta">{book.pages} páginas · Coleção {book.collection_name} · Autor: {catalogo.autor}</p>
        </article>
      </section>

      {previa && (
      <section className="card preview-section protected-area" onContextMenu={(e)=>e.preventDefault()}>
        <span className="preview-badge">👀 Prévia gratuita</span>
        <h2>Sinta o gostinho antes de comprar</h2>
        <p className="section-sub">Sumário e destaques deste livro, com a página de rosto na galeria acima. O conteúdo completo continua na sua biblioteca após a compra.</p>
        <div className="preview-grid">
          <div className="preview-sumario">
            <h3>📌 Capítulos em destaque</h3>
            <ol>{previa.sumario.map((t)=><li key={t}>{t}</li>)}</ol>
          </div>
        </div>
        <button type="button" className="btn btn-gold btn-big" onClick={()=>{setGaleria(2);requestAnimationFrame(()=>document.querySelector('.gallery-main')?.scrollIntoView({behavior:'smooth',block:'start'}))}}>👀 Ler a prévia gratuita</button>
        <p className="fineprint">Pix com 5% off, cartão em até 12x sem juros ou boleto, via Asaas · acesso digital após a confirmação.</p>
      </section>
      )}

      {(() => { const colOffer=catalogo.offers.find((o)=>o.id==='colecao-'+book.collection); const bundle=catalogo.offers.find((o)=>o.id==='catalogo-completo'); const qtd=books.filter((b)=>b.collection===book.collection).length; if(!colOffer||!bundle) return null; return (
      <section className="upsell" aria-label="Leve mais e pague menos por livro">
        <p className="upsell-kicker">💡 Antes de fechar, compare</p>
        <h2>Um livro resolve hoje. A coleção resolve o assunto.</h2>
        <div className="upsell-grid">
          <article className="upsell-card">
            <span className="upsell-tag">COLEÇÃO COMPLETA</span>
            <h3>Coleção {book.collection_name}</h3>
            <p>{qtd} livros, incluindo este. Sai por <strong>{fmtBRL(colOffer.price/qtd)} por livro</strong> em vez de {fmtBRL(book.price)} avulso.</p>
            <p className="upsell-price">{fmtBRL(colOffer.price)} <span>ou {fmtBRL(precoPix(colOffer.price))} no Pix</span></p>
            <button className="btn btn-gold btn-big" onClick={()=>{track('upsell_click',{offer_id:colOffer.id,book_id:book.id,source:'pagina-livro'});window.location.href='/checkout?plan='+encodeURIComponent(colOffer.id)}}>Quero a coleção completa</button>
            <ShareStore collection={colecao||{id:book.collection,nome:book.collection_name}} className="btn btn-share-collection" />
          </article>
          <article className="upsell-card upsell-best">
            <span className="upsell-tag">MELHOR VALOR</span>
            <h3>Catálogo completo — 51 livros</h3>
            <p>Todas as 5 coleções. Sai por <strong>{fmtBRL(bundle.price/51)} por livro</strong>, o menor preço da loja.</p>
            <p className="upsell-price">{fmtBRL(bundle.price)} <span>ou {fmtBRL(precoPix(bundle.price))} no Pix</span></p>
            <button className="btn btn-gold btn-big" onClick={()=>{track('upsell_click',{offer_id:bundle.id,book_id:book.id,source:'pagina-livro'});window.location.href='/checkout?plan=catalogo-completo'}}>Quero os 51 livros</button>
          </article>
        </div>
        <p className="fineprint">Pix com 5% off, cartão em até 12x sem juros ou boleto, via Asaas · leitura liberada na Minha Biblioteca após a confirmação.</p>
      </section> ); })()}
      <section className="card kindle-flow" aria-label="Como funciona: da compra à leitura">
        <h2>Da compra à leitura, sem sair da loja</h2>
        <ol className="kindle-steps">
          <li><b>1</b><span><strong>Você compra</strong><small>Pix com 5% off, cartão em até 12x sem juros ou boleto, via Asaas</small></span></li>
          <li><b>2</b><span><strong>Confirmação automática</strong><small>O sistema confere o pagamento e libera seu acesso</small></span></li>
          <li><b>3</b><span><strong>Entra na Minha Biblioteca</strong><small>Com seu e-mail, no celular ou no computador</small></span></li>
          <li><b>4</b><span><strong>Lê no nosso leitor</strong><small>Estilo Kindle: fonte ajustável, tema claro/escuro e progresso salvo</small></span></li>
        </ol>
        <div className="kindle-mock" aria-hidden="true">
          <div className="kindle-mock-head"><span>📖 {book.title}</span><span>Aa</span></div>
          <p className="kindle-mock-title">Capítulo 1</p>
          <p className="kindle-mock-text">A leitura abre direto no seu aparelho, página a página, do ponto onde você parou — sem baixar arquivo e sem instalar nada.</p>
          <div className="kindle-mock-bar"><i style={{width:'38%'}} /></div>
          <p className="kindle-mock-meta">38% lido · progresso salvo automaticamente</p>
        </div>
        <div className="kindle-ctas">
          <button type="button" className="btn btn-ghost" onClick={()=>{setGaleria(2);requestAnimationFrame(()=>document.querySelector('.gallery-main')?.scrollIntoView({behavior:'smooth',block:'start'}))}}>👀 Ver a prévia gratuita</button>
        </div>
      </section>

      <AvaliacoesLivro book={book} />
      <section className="card product-details"><h2>Detalhes do produto</h2><dl>
        <div><dt>Título</dt><dd>{book.title}</dd></div><div><dt>Autor</dt><dd>{catalogo.autor}</dd></div>
        <div><dt>Coleção</dt><dd>{book.collection_name}</dd></div><div><dt>Volume</dt><dd>{book.id} de 51</dd></div>
        <div><dt>Páginas</dt><dd>{book.pages}</dd></div><div><dt>Formato</dt><dd>Livro digital · leitura na Minha Biblioteca</dd></div>
        <div><dt>Pagamento</dt><dd>Asaas · Pix com 5% off, cartão em até 12x sem juros ou boleto</dd></div><div><dt>Entrega</dt><dd>Digital, após confirmação do pagamento</dd></div>
      </dl></section>
      {relacionados.length > 0 && (
        <section className="section">
          <h2>Da mesma coleção</h2>
          <p className="section-sub">Continue a trilha de {book.collection_name}.</p>
          <div className="grid grid-books">
            {relacionados.map((b) => (
              <article key={b.id} className="card book-card">
                <a className="book-card-link" href={`/livro/${b.id}`}>
                  <BookCover book={b} className="book3d-card" alt={`Capa do livro ${b.title}`} />
                  <div className="book-info">
                    <span className="book-collection">{colecao?.icone} {b.collection_name}</span>
                    <h3>{b.title}</h3>
                    <p className="book-author">Eliwelton Severino dos Santos</p><p className="book-meta">Vol. {b.id} · {b.pages} páginas · Leitura digital</p>
                    <p className="book-price">{fmtBRL(b.price)}<span className="pix-line">{fmtBRL(precoPix(b.price))} no Pix</span></p>
                    <span className="honest-badge">👀 Prévia gratuita</span><span className="btn btn-gold btn-small">Ver sinopse e comprar</span>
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
        <p><strong>Loja especialista em livros</strong> · Série LOJA DE LIVROS DIGITAIS — Negócios Digitais na Prática · Autor: {catalogo.autor}</p>
        <p className="fineprint">Pagamento no checkout da loja (Pix com 5% off, cartão em até 12x sem juros ou boleto, via Asaas) e leitura na Minha Biblioteca.</p>
        <p className="fineprint"><a href="/privacidade">Política de Privacidade</a> · <a href="/termos">Termos de Uso</a> · <a href="/sobre-atualizacoes">Sobre e atualizações</a> · {versionLabel()}</p><p className="fineprint copyright-note">© LOJA DE LIVROS DIGITAIS · Capas, logomarca e conteúdo protegidos por direitos autorais. Reprodução ou uso sem autorização é proibido.</p>
      </footer>
      {aviso && <div className="toast" role="status" aria-live="polite">{aviso}</div>}
      {cartOpen&&<CartDrawer open onClose={()=>setCartOpen(false)} onCheckout={(items,total)=>{setCartOpen(false); if(items.length===1)window.location.href='/checkout?plan=avulso&book='+items[0].id; else window.location.href='/checkout?plan=carrinho&books='+items.map((b)=>b.id).join(',');}} />}
      <CompareBar books={books} onOpen={()=>setCompareOpen(true)} />
      {compareOpen&&<CompareModal books={books} onClose={()=>setCompareOpen(false)} onBuy={(b)=>{setCompareOpen(false);window.location.href='/checkout?plan=avulso&book='+b.id}} />}
    </div>
  );
}

// ---------------- AMOSTRA novo visual página do livro (?novo=1, só Vol. 37) ----------------
// Estrutura inspirada em página de vendas de marketplace, com marca própria.
// Não altera a página normal nem os outros livros até aprovação do dono.
function BookPageSample({ bookId }) {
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
  const cartIds = useCart();
  useEffect(() => { let vivo = true; import('./primeiras-paginas.json').then((m) => { if (vivo) setPaginas((m.default || m)[String(bookId)] || []); }).catch(() => {}); import('./previas-resumo.json').then((m) => { if (vivo) setPrevia((m.default || m)[String(bookId)] || null); }).catch(() => {}); return () => { vivo = false; }; }, [bookId]);
  useEffect(() => { if (book) { document.title = book.title + ' — LOJA DE LIVROS DIGITAIS'; track('book_view', { book_id: book.id, collection: book.collection, source: 'amostra-novo-visual' }); } }, [bookId]); // eslint-disable-line
  if (!book) return <div className="page"><section className="section"><h2>Livro não encontrado</h2><a className="btn btn-gold" href="/">← Voltar ao catálogo</a></section></div>;
  const escolhido = formatos[formato];
  const parcelasDe = (preco) => Math.max(1, Math.min(12, Math.floor(preco / 5)));
  const parcelas = parcelasDe(escolhido.preco);
  const economia = (f) => f.qtd > 1 ? Math.round((1 - (f.preco / f.qtd) / book.price) * 1000) / 10 : 0;
  const relacionados = catalogo.books.filter((b) => b.collection === book.collection && b.id !== bookId).slice(0, 4);
  const mostrarAviso = (t) => { setAviso(t); setTimeout(() => setAviso(''), 6000); };
  const comprar = () => { track('offer_click', { offer_id: escolhido.id, book_id: book.id, collection: book.collection, source: 'amostra-novo-visual' }); window.location.href = escolhido.checkout; };
  const atual = paginas[Math.min(pagina, Math.max(paginas.length - 1, 0))];
  return (
    <div className="page book-page amostra-page">
      <StoreHeader books={catalogo.books} cartCount={cartIds.length} onCart={() => setCartOpen(true)} />
      <p className="amostra-banner">🧪 Amostra do novo visual da página do livro — só neste link de teste. <a href={'/livro/' + book.id}>Ver a página atual</a></p>
      <p className="book-breadcrumb"><a href="/">Loja</a> › <a href={'/?cat=' + book.collection + '#catalogo'}>{book.collection_name}</a> › {book.title}</p>

      <section className="amostra-hero">
        <div className="amostra-galeria">
          <div className="gallery-main" role="tabpanel" aria-label={galeria === 0 ? 'Capa do livro' : galeria === 1 ? 'Contracapa do livro' : 'Prévia de leitura'}>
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
          </div>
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
                <span className="amostra-formato-preco">{fmtBRL(f.preco)}<small>{fmtBRL(precoPix(f.preco))} no Pix · cartão até {parcelasDe(f.preco)}x de {fmtBRL(f.preco / parcelasDe(f.preco))}</small></span>
              </button>
            ))}
          </div>
          <ul className="amostra-aprende">
            {(book.learn || []).map((item) => <li key={item}>✅ {item}</li>)}
          </ul>
        </div>

        <aside className="amostra-compra" aria-label="Caixa de compra">
          <span className="amostra-compra-rotulo">{escolhido.rotulo}</span>
          <strong className="amostra-preco">{fmtBRL(escolhido.preco)}</strong>
          <span className="amostra-pix">ou <strong>{fmtBRL(precoPix(escolhido.preco))} no Pix</strong> (5% off)</span>
          <span className="amostra-parcelas">Cartão em até {parcelas}x de {fmtBRL(escolhido.preco / parcelas)} sem juros, ou boleto</span>
          <p className="amostra-entrega">⚡ <strong>Entrega digital</strong> na sua Minha Biblioteca logo após a confirmação do pagamento. Leitura dentro da loja, sem baixar arquivo.</p>
          <button className="btn btn-gold btn-big amostra-btn" onClick={comprar}>🛒 Comprar agora — {fmtBRL(escolhido.preco)}</button>
          {formato === 0
            ? <button className="btn btn-cart amostra-btn" onClick={() => { addToCart(book.id); mostrarAviso('🛒 Livro adicionado ao carrinho'); }}>Adicionar ao carrinho</button>
            : <p className="fineprint">Coleção e catálogo vão direto pelo botão Comprar agora.</p>}
          <p className="amostra-garantia">🛡️ Garantia de 7 dias · pagamento via Asaas (Pix, cartão ou boleto)</p>
          <div className="amostra-acoes">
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

      <AvaliacoesLivro book={book} amostra />
      <section className="card product-details"><h2>Detalhes do livro</h2><dl>
        <div><dt>Autor</dt><dd>{catalogo.autor}</dd></div>
        <div><dt>Coleção</dt><dd>{book.collection_name}</dd></div>
        <div><dt>Volume</dt><dd>{book.id} de 51</dd></div>
        <div><dt>Páginas</dt><dd>{book.pages}</dd></div>
        {previa && <div><dt>Capítulos</dt><dd>{previa.sumario.length}</dd></div>}
        <div><dt>Idioma</dt><dd>Português</dd></div>
        <div><dt>Formato</dt><dd>Livro digital · leitura na Minha Biblioteca</dd></div>
        <div><dt>Entrega</dt><dd>Digital, após confirmação do pagamento</dd></div>
      </dl></section>

      {relacionados.length > 0 && (
        <section className="section">
          <h2>Livros da mesma coleção</h2>
          <p className="section-sub">Continue a trilha de {book.collection_name}.</p>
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
      {aviso && <div className="toast" role="status" aria-live="polite">{aviso}</div>}
      {cartOpen && <CartDrawer open onClose={() => setCartOpen(false)} onCheckout={(items) => { setCartOpen(false); if (items.length === 1) window.location.href = '/checkout?plan=avulso&book=' + items[0].id; else window.location.href = '/checkout?plan=carrinho&books=' + items.map((b) => b.id).join(','); }} />}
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

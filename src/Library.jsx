import { useEffect, useMemo, useRef, useState } from 'react';
import catalogo from './catalogo.json';
import { BookCover } from './BookCover.jsx';
import { normalize, recommendBooks, readingEstimate } from './discovery.js';
import {
  supabaseConfigured, sendMagicLink, getCustomerSession, saveCustomerSession, clearCustomerSession,
  fetchMyEmail, fetchMyEntitlements, consumeMagicLinkSession, ensureFreshCustomerSession, parseAuthCallback, fetchChapters, saveProgress, localProgress, fetchMyProgress, entitledBookIds, track,
  fetchReminderPrefs, saveReminderPrefs, enablePushReminders, disablePushReminders, pushSupported,
} from './lib.js';
import { normalizeWhatsapp } from './reminders.js';
import { InternalShell } from './InternalShell.jsx';

const waLink = (t) => `https://wa.me/${catalogo.whatsapp}?text=${encodeURIComponent(t)}`;

// Capítulos de demonstração gerados dos metadados (conteúdo completo vem do banco, por capítulos)
export function demoChapters(book) {
  const tema = book.title;
  return [
    { title: 'Capa e apresentação', body: `${tema}\nVolume ${book.id} da Série LOJA DE LIVROS DIGITAIS — Negócios Digitais na Prática.\nAutor: ${catalogo.autor} · ${book.pages} páginas · Coleção ${book.collection_name}.` },
    { title: 'Introdução', body: `${book.description}\n\nNeste livro você vai direto ao ponto: entender o problema, aplicar o passo a passo e conferir o resultado no seu negócio, sem enrolação.` },
    { title: 'Capítulo 1 — O ponto de partida', body: `Antes de aplicar qualquer técnica de "${tema}", faça o diagnóstico honesto do seu negócio hoje: onde você está, qual número quer melhorar e em quanto tempo. Anote. Quem não mede, não sabe se melhorou.` },
    { title: 'Capítulo 2 — O passo a passo', body: `Aplique uma etapa de cada vez, na ordem do livro. Para cada etapa: execute, registre o que fez e confira o resultado antes de avançar. Pequeno negócio ganha com constância, não com pressa.` },
    { title: 'Capítulo 3 — Erros que custam caro', body: `Os erros mais comuns são pular o básico, copiar concorrente sem adaptar e desistir na primeira semana. Revise este capítulo sempre que travar.` },
    { title: 'Checklist de aplicação', body: `☐ Diagnóstico feito e anotado\n☐ Primeira etapa aplicada\n☐ Resultado conferido\n☐ Ajuste feito\n☐ Próxima etapa agendada` },
    { title: 'Conclusão', body: `Você terminou a leitura de demonstração. O conteúdo completo deste livro é liberado capítulo a capítulo nesta área, após a confirmação do pagamento — sem precisar baixar arquivo nenhum.` },
  ];
}

function useCustomer() {
  const [session, setSession] = useState(() => getCustomerSession());
  const [email, setEmail] = useState(session?.email || '');
  // Retorno do link em formato código/token_hash/erro (hash já é lido acima)
  useEffect(() => {
    if (session?.access_token || !supabaseConfigured || !parseAuthCallback().isCallback) return;
    consumeMagicLinkSession()
      .then(async (sess) => {
        if (!sess?.access_token) return;
        const em = await fetchMyEmail(sess.access_token);
        const completa = { ...sess, email: em };
        saveCustomerSession(completa); setSession(completa); if (em) setEmail(em);
      })
      .catch(() => { /* mensagem de link expirado aparece ao pedir novo link */ });
  }, []); // eslint-disable-line
  useEffect(() => { ensureFreshCustomerSession(session).then(s=>{ if(s&&s!==session){setSession(s); if(s.email)setEmail(s.email);} if(!s&&session?.access_token){setSession(null);setEmail('');} }); }, []); // eslint-disable-line
  useEffect(() => {
    if (session?.access_token && !session.email && supabaseConfigured) {
      fetchMyEmail(session.access_token).then((em) => {
        if (em) { const s = { ...session, email: em }; saveCustomerSession(s); setSession(s); setEmail(em); }
      });
    }
  }, []); // eslint-disable-line
  return { session, setSession, email, setEmail };
}


// Lembrete de leitura: opt-in por canal, sem spam (escada 2/5/10 dias, silêncio 21h–8h).
function ReminderCard({ email, token }) {
  const [prefs,setPrefs]=useState(null);
  const [whats,setWhats]=useState('');
  const [msg,setMsg]=useState('');
  const [busy,setBusy]=useState(false);
  useEffect(()=>{ fetchReminderPrefs(email,token).then((p)=>{ setPrefs(p||{enabled:true,push_consent:false,email_consent:false,whatsapp_consent:false}); setWhats(p?.whatsapp||''); }).catch(()=>setPrefs({enabled:true})); },[email]); // eslint-disable-line
  if(!prefs) return null;
  const salvar=async(next)=>{
    setBusy(true); setMsg('');
    try{
      const numero=next.whatsapp_consent?normalizeWhatsapp(whats):null;
      if(next.whatsapp_consent&&!numero) throw new Error('Digite um WhatsApp válido com DDD para ligar esse canal.');
      const row={...next,whatsapp:numero};
      if(row.push_consent&&!prefs.push_consent) await enablePushReminders(email,token);
      if(!row.push_consent&&prefs.push_consent) await disablePushReminders(email,token);
      await saveReminderPrefs(email,row,token);
      setPrefs(row); setMsg('✅ Preferências salvas. Você pode desligar quando quiser, aqui mesmo.');
    }catch(e){ setMsg('⚠️ '+e.message); }
    finally{ setBusy(false); }
  };
  const toggle=(key)=>(e)=>salvar({...prefs,[key]:e.target.checked});
  return (
    <section className="reminder-card" aria-label="Lembrete de leitura">
      <div>
        <h3>🔔 Quer um empurrãozinho para voltar a ler?</h3>
        <p>Se você parar no meio de um livro, a gente lembra com carinho onde parou — no máximo 3 vezes por livro, nunca de madrugada e só nos canais que você ligar. Sem spam.</p>
      </div>
      <label className="reminder-toggle"><input type="checkbox" checked={Boolean(prefs.push_consent)} disabled={busy} onChange={toggle('push_consent')} />
        <span><strong>Notificação no celular</strong><small>{pushSupported()?'Toque para permitir neste aparelho.':'Neste aparelho, instale o app primeiro (iPhone: Tela de Início).'}</small></span></label>
      <label className="reminder-toggle"><input type="checkbox" checked={Boolean(prefs.email_consent)} disabled={busy} onChange={toggle('email_consent')} />
        <span><strong>E-mail</strong><small>Para {email}, só quando fizer dias que você não lê.</small></span></label>
      <label className="reminder-toggle"><input type="checkbox" checked={Boolean(prefs.whatsapp_consent)} disabled={busy} onChange={toggle('whatsapp_consent')} />
        <span><strong>WhatsApp</strong><small>Só com seu número e sua autorização abaixo.</small></span></label>
      <div className="reminder-whats">
        <input type="tel" inputMode="tel" autoComplete="tel" value={whats} onChange={(e)=>setWhats(e.target.value)}
          placeholder="Seu WhatsApp com DDD — (81) 99999-9999" aria-label="Seu WhatsApp com DDD" />
        {prefs.whatsapp_consent&&<button type="button" className="btn btn-ghost btn-small" disabled={busy} onClick={()=>salvar(prefs)}>Salvar número</button>}
      </div>
      {msg&&<p className="notice" role="status">{msg}</p>}
    </section>
  );
}

const BIBLIOTECA_SECOES = {
  inicio: { title: 'Início', subtitle: 'Continue de onde parou' },
  'meus-livros': { title: 'Meus livros', subtitle: 'Só os livros liberados para você, por coleção' },
  catalogo: { title: 'Catálogo da loja', subtitle: 'Conheça os próximos livros da sua trilha' },
  ajuda: { title: 'Ajuda e acesso', subtitle: 'Como seu livro chega e como entrar' },
};

export function Biblioteca() {
  const { session, setSession, email, setEmail } = useCustomer();
  const [input, setInput] = useState('');
  const [msg, setMsg] = useState('');
  const [entitlements, setEntitlements] = useState(null);
  const [progress, setProgress] = useState([]);
  const [erro, setErro] = useState('');
  const [buscaBib, setBuscaBib] = useState('');
  const [ordemBib, setOrdemBib] = useState('continuar');
  const hashInicial = typeof window !== 'undefined' ? window.location.hash.replace('#', '') : '';
  const [secao, setSecao] = useState(BIBLIOTECA_SECOES[hashInicial] ? hashInicial : 'inicio');

  const logado = Boolean(email);
  const carregandoLivros = logado && entitlements === null && !erro;
  const carregando = (<div className="internal-empty" role="status"><span className="internal-empty-icon" aria-hidden="true">⏳</span><h3>Carregando seus livros...</h3><p>Um instante, estamos buscando os livros liberados para o seu e-mail.</p></div>);
  useEffect(() => {
    if (!logado) return;
    (async()=>{let s=session;try{s=await ensureFreshCustomerSession(session)||session;if(s&&s!==session)setSession(s)}catch{};try{setEntitlements(await fetchMyEntitlements(email,s?.access_token))}catch{try{const s2=await ensureFreshCustomerSession(s);setEntitlements(await fetchMyEntitlements(email,s2?.access_token))}catch{setErro('Sua sessão expirou. Saia e entre de novo com seu e-mail para ver seus livros.')}}})();
    fetchMyProgress(email, session?.access_token).then(setProgress);
  }, [logado, email]); // eslint-disable-line

  const ids = useMemo(() => entitledBookIds(entitlements, catalogo.books), [entitlements, logado]); // eslint-disable-line
  const meus = catalogo.books.filter((b) => ids.has(b.id));
  const prog = (id) => progress.find((p) => p.book_id === id);
  const continuar = [...meus].filter((b)=>(prog(b.id)?.percent||0)>0&&(prog(b.id)?.percent||0)<100)
    .sort((a,b)=>(prog(b.id)?.percent||0)-(prog(a.id)?.percent||0))[0] || meus[0];
  const meusFiltrados = useMemo(()=>{
    const termo=normalize(buscaBib);
    const lista=meus.filter((b)=>!termo||normalize(b.title+' '+b.collection_name+' volume '+b.id).includes(termo));
    if(ordemBib==='titulo')return [...lista].sort((a,b)=>a.title.localeCompare(b.title,'pt-BR'));
    if(ordemBib==='progresso')return [...lista].sort((a,b)=>(prog(b.id)?.percent||0)-(prog(a.id)?.percent||0));
    if(ordemBib==='colecao')return [...lista].sort((a,b)=>a.collection_name.localeCompare(b.collection_name,'pt-BR')||a.id-b.id);
    return lista;
  },[meus,buscaBib,ordemBib,progress]); // eslint-disable-line
  const gruposMeus = useMemo(() => {
    const grupos = new Map();
    meusFiltrados.forEach((b) => {
      if (!grupos.has(b.collection_name)) grupos.set(b.collection_name, []);
      grupos.get(b.collection_name).push(b);
    });
    return [...grupos.entries()];
  }, [meusFiltrados]);
  const faltam = recommendBooks(catalogo.books,meus.map((b)=>b.id),{limit:4,excludeIds:meus.map((b)=>b.id)});
  const paginasMeus = meus.reduce((a,b)=>a+Number(b.pages||0),0);

  const entrar = async (e) => {
    e.preventDefault();
    const em = input.trim().toLowerCase();
    if (!em.includes('@')) return setMsg('Digite um e-mail válido 🙂');
    if (supabaseConfigured) {
      try { await sendMagicLink(em); setMsg(`✅ Enviamos um link de acesso para ${em}. Abra seu e-mail e toque no link para entrar — sem senha. Não chegou? Confira a caixa de spam/lixo eletrônico.`); }
      catch (err) { setMsg('⚠️ ' + err.message); }
    } else {
      setMsg('⚠️ Biblioteca indisponível neste endereço no momento. Por segurança, nenhum acesso é liberado assim. Avise o suporte pelo WhatsApp da loja.');
    }
  };
  const sair = () => { clearCustomerSession(); setSession(null); setEmail(''); setEntitlements([]); };
  const irPara = (id) => {
    setSecao(id);
    try { window.history.replaceState(null, '', `#${id}`); } catch { /* sem hash, sem problema */ }
    window.scrollTo({ top: 0 });
  };

  const grupos = [{
    label: 'Minha Biblioteca',
    items: [
      { id: 'inicio', label: 'Início', icon: '🏠' },
      { id: 'meus-livros', label: 'Meus livros', icon: '📚', badge: logado ? meus.length : 0 },
      { id: 'catalogo', label: 'Catálogo da loja', icon: '🛍️' },
      { id: 'ajuda', label: 'Ajuda e acesso', icon: '❓' },
    ],
  }];
  const atual = BIBLIOTECA_SECOES[secao];

  const cartaoLivro = (b) => (
    <article key={b.id} className="card book-card internal-book-card">
      <BookCover book={b} className="book3d-card" alt={`Capa de ${b.title}`} />
      <div className="book-info">
        <span className="book-collection">{b.collection_name}</span>
        <h3>{b.title}</h3>
        <p className="book-meta">Vol. {b.id} · {b.pages} páginas</p>
        {prog(b.id) && <div className="quiz-progress"><div style={{ width: `${prog(b.id).percent || 0}%` }} /></div>}
        <a className="btn btn-gold" href={`/ler/${b.id}`}>{prog(b.id) ? `Continuar lendo (${prog(b.id).percent || 0}%)` : '📖 Ler agora'}</a>
        <a className="btn btn-ghost btn-small avaliar-livro-link" href={`/livro/${b.id}#avaliar`}>⭐ Avaliar este livro</a>
      </div>
    </article>
  );

  const vazio = (
    <div className="internal-empty">
      <span className="internal-empty-icon" aria-hidden="true">📚</span>
      <h3>Nenhum livro liberado ainda</h3>
      <p>Assim que o pagamento confirma, o livro comprado aparece aqui sozinho, no e-mail da compra — sem baixar arquivo, você lê dentro do app.</p>
      <ol className="internal-steps">
        <li><b>1.</b> Escolha e pague na loja (Pix, cartão ou boleto).</li>
        <li><b>2.</b> A confirmação libera o acesso no seu e-mail. Boleto: 1 a 2 dias úteis.</li>
        <li><b>3.</b> Entre aqui com o mesmo e-mail e toque em “Ler agora”.</li>
      </ol>
      <p>Já comprou e não apareceu? Confira se entrou com o mesmo e-mail da compra.</p>
      <div className="internal-empty-actions">
        <button type="button" className="btn btn-gold" onClick={() => irPara('catalogo')}>Ver o catálogo</button>
        <a className="btn btn-whats" href={waLink('Olá! Comprei um livro na LOJA DE LIVROS DIGITAIS e quero ajuda para acessar minha biblioteca.')} target="_blank" rel="noreferrer">💬 Falar no WhatsApp</a>
      </div>
    </div>
  );

  return (
    <InternalShell area="Área do cliente" title={logado ? atual.title : 'Minha Biblioteca'}
      subtitle={logado ? atual.subtitle : 'Entre com o e-mail da compra'}
      email={logado ? email : ''} groups={grupos} active={secao}
      onNavigate={irPara} onSignOut={logado ? sair : null}>
      {!logado ? (
        <div className="internal-login">
          <div className="quiz-box internal-login-box">
            <p className="badge">Área do cliente</p>
            <h2>📚 Minha Biblioteca</h2>
            <p className="section-sub">Entre com <strong>o mesmo e-mail usado na compra</strong>. Enviamos um link de acesso — sem senha e sem baixar arquivo: você lê aqui dentro, no celular ou computador. Se o link não chegar, confira a caixa de spam/lixo eletrônico.</p>
            <form onSubmit={entrar} className="form">
              <label>Seu e-mail
                <input type="email" value={input} onChange={(e) => setInput(e.target.value)} placeholder="voce@email.com" required />
              </label>
              <button className="btn btn-gold btn-big">Receber link de acesso</button>
            </form>
            {msg && <p className="notice">{msg}</p>}
            {!supabaseConfigured && <p className="fineprint">⚠️ A biblioteca está fechada neste endereço por segurança. Avise o suporte pelo WhatsApp da loja.</p>}
          </div>
          <div className="internal-login-help">
            <h3>Como seu livro chega</h3>
            <ol className="internal-steps">
              <li><b>1.</b> Você compra na loja com seu e-mail.</li>
              <li><b>2.</b> O pagamento confirmado libera o livro neste e-mail.</li>
              <li><b>3.</b> Você pede o link acima, toca nele e lê aqui dentro.</li>
            </ol>
          </div>
        </div>
      ) : (
        <>
          {msg && <p className="notice">{msg}</p>}
          {erro && <div className="notice notice-erro"><p>{erro}</p><button className="btn btn-gold" onClick={sair}>Entrar de novo com meu e-mail</button></div>}

          {secao === 'inicio' && (
            <>
              <p className="internal-greeting">Olá, <strong>{email}</strong> — estes são os livros liberados para você.</p>
              {carregandoLivros ? carregando : carregandoLivros ? carregando : meus.length === 0 ? vazio : (
                <>
                  <div className="library-dashboard">
                    <article><strong>{meus.length}</strong><span>{meus.length===1?'livro liberado':'livros liberados'}</span></article>
                    <article><strong>{paginasMeus.toLocaleString('pt-BR')}</strong><span>páginas na sua biblioteca</span></article>
                    <article><strong>{progress.filter((x)=>(x.percent||0)>=100).length}</strong><span>leituras concluídas</span></article>
                    {continuar&&<a className="library-continue" href={'/ler/'+continuar.id}>
                      <BookCover book={continuar} className="book3d-library-continue" alt="" />
                      <span><small>{prog(continuar.id)?'Continue de onde parou':'Comece por aqui'}</small><strong>{continuar.title}</strong>
                      <em>{prog(continuar.id)?(prog(continuar.id).percent||0)+'% lido · ':''}{readingEstimate(continuar.pages)}</em></span>
                      <b>Ler →</b></a>}
                  </div>
                  <div className="internal-section-head">
                    <h2>Seus livros</h2>
                    <button type="button" className="btn btn-ghost btn-small" onClick={() => irPara('meus-livros')}>Ver todos por coleção →</button>
                  </div>
                  <div className="grid grid-books">{meus.slice(0, 4).map(cartaoLivro)}</div>
                </>
              )}
              <ReminderCard email={email} token={session?.access_token} />
            </>
          )}

          {secao === 'meus-livros' && (
            carregandoLivros ? carregando : meus.length === 0 ? vazio : (
              <>
                <div className="library-tools">
                  <input type="search" value={buscaBib} onChange={(e)=>setBuscaBib(e.target.value)} placeholder="🔎 Buscar na minha biblioteca..." aria-label="Buscar na minha biblioteca" />
                  <label>Ordenar <select value={ordemBib} onChange={(e)=>setOrdemBib(e.target.value)} aria-label="Ordenar minha biblioteca">
                    <option value="continuar">Ordem da série</option><option value="progresso">Mais avançados</option>
                    <option value="titulo">Título A–Z</option><option value="colecao">Coleção</option></select></label>
                </div>
                {meusFiltrados.length===0&&<p className="notice">Nenhum livro da sua biblioteca combina com essa busca.</p>}
                {gruposMeus.map(([colecao, livros]) => (
                  <section key={colecao} className="internal-collection">
                    <div className="internal-section-head"><h2>{colecao}</h2><span>{livros.length} {livros.length===1?'livro':'livros'}</span></div>
                    <div className="grid grid-books">{livros.map(cartaoLivro)}</div>
                  </section>
                ))}
              </>
            )
          )}

          {secao === 'catalogo' && (
            <>
              <p className="internal-greeting">São <strong>{catalogo.books.length} livros</strong> em {catalogo.collections.length} coleções, com prévia gratuita antes de comprar. O que você comprar entra direto em “Meus livros”.</p>
              <div className="internal-collections">
                {catalogo.collections.map((c) => (
                  <a key={c.id} className="internal-collection-card" href={`/?cat=${c.id}#catalogo`}>
                    <span aria-hidden="true">{c.icone}</span>
                    <strong>{c.nome}</strong>
                    <small>{catalogo.books.filter((b)=>b.collection===c.id).length} livros · ver na loja →</small>
                  </a>
                ))}
                <a className="internal-collection-card destaque" href="/#catalogo">
                  <span aria-hidden="true">📚</span>
                  <strong>Catálogo completo</strong>
                  <small>Todos os {catalogo.books.length} livros · ver na loja →</small>
                </a>
              </div>
              {faltam.length>0&&meus.length<catalogo.books.length&&<section className="library-next">
                <h3>Complete sua trilha</h3>
                <p className="section-sub">Livros que conversam com os que você já tem — com prévia gratuita antes de comprar.</p>
                <div className="grid grid-books">{faltam.map((b)=><article key={b.id} className="card book-card internal-book-card">
                  <a className="book-card-link" href={'/livro/'+b.id}><BookCover book={b} className="book3d-card" alt={'Capa de '+b.title} />
                  <div className="book-info"><span className="book-collection">{b.collection_name}</span><h3>{b.title}</h3>
                  <p className="book-meta">Vol. {b.id} · {b.pages} páginas</p><p className="book-price">R$ {Number(b.price).toFixed(2).replace('.',',')}</p>
                  <span className="honest-badge">👀 Prévia gratuita</span></div></a></article>)}</div>
              </section>}
            </>
          )}

          {secao === 'ajuda' && (
            <div className="internal-help">
              <article className="card">
                <h3>🔑 Como o acesso é liberado</h3>
                <ol className="internal-steps">
                  <li><b>1.</b> Você compra informando seu e-mail no checkout.</li>
                  <li><b>2.</b> Pix e cartão liberam assim que o pagamento confirma; boleto, após a compensação do banco (1 a 2 dias úteis).</li>
                  <li><b>3.</b> O livro aparece em “Meus livros”, neste mesmo e-mail: <strong>{email}</strong>.</li>
                  <li><b>4.</b> Para entrar, peça o link de acesso — sem senha. Confira a caixa de spam se não chegar.</li>
                </ol>
              </article>
              <article className="card">
                <h3>📖 Como ler</h3>
                <p>Toque em “Ler agora” no livro. A leitura fica dentro do app, no celular ou computador, e o progresso é salvo sozinho — você continua de onde parou. Nenhum arquivo é enviado: é assim que seu acesso fica protegido e sempre atualizado.</p>
              </article>
              <article className="card">
                <h3>❓ Comprou e não apareceu?</h3>
                <p>Confira se entrou com o mesmo e-mail da compra e se o boleto já compensou. Se ainda assim não aparecer, chame no WhatsApp com o e-mail da compra que a gente libera para você.</p>
                <a className="btn btn-whats" href={waLink(`Olá! Comprei um livro e quero ajuda para acessar minha biblioteca. Meu e-mail: ${email}`)} target="_blank" rel="noreferrer">💬 Pedir ajuda no WhatsApp</a>
              </article>
              <ReminderCard email={email} token={session?.access_token} />
            </div>
          )}
        </>
      )}
    </InternalShell>
  );
}


// Paginação estilo Kindle: quebra cada capítulo em páginas de leitura
export function paginateChapters(chapters, charsPerPage=950){
  const pages=[];
  chapters.forEach((cap,ci)=>{
    const paras=String(cap.body||'').split(/\n+/).map(x=>x.trim()).filter(Boolean).filter((x,i)=>!(i===0&&/^#{1,3}\s/.test(x)));
    let cur=[]; let len=0;
    const push=()=>{ if(cur.length){pages.push({chapter:ci,title:cap.title,paras:cur});cur=[];len=0;} };
    paras.forEach(par=>{
      if(len+par.length>charsPerPage && cur.length) push();
      // parágrafo muito longo: divide em frases
      if(par.length>charsPerPage){
        par.split(/(?<=[.!?])\s+/).forEach(f=>{ if(len+f.length>charsPerPage&&cur.length)push(); cur.push(f); len+=f.length; });
      } else { cur.push(par); len+=par.length; }
    });
    push();
    if(!pages.length||pages[pages.length-1].chapter!==ci) pages.push({chapter:ci,title:cap.title,paras:[]});
  });
  return pages;
}

export function Leitor({ bookId }) {
  const { session, email } = useCustomer();
  const book = catalogo.books.find((b) => b.id === Number(bookId));
  const [chapters, setChapters] = useState(null);
  const [page, setPage] = useState(0);
  const [dir, setDir] = useState(1);
  const [liberado, setLiberado] = useState(null);
  const [conteudoReal, setConteudoReal] = useState(false);
  const [toc, setToc] = useState(false); const [controlesVisiveis,setControlesVisiveis]=useState(true);
  const [fonte,setFonte]=useState(()=>Number(localStorage.getItem('appfacil-reader-font')||100));
  const [tema,setTema]=useState(()=>localStorage.getItem('appfacil-reader-theme')||'claro');
  const [marks,setMarks]=useState(()=>{try{return JSON.parse(localStorage.getItem('appfacil-marks-'+bookId)||'[]')}catch{return[]}});
  const touchX=useRef(null);
  const mudarFonte=(v)=>{const next=Math.max(85,Math.min(130,v));setFonte(next);try{localStorage.setItem('appfacil-reader-font',String(next))}catch{}};
  const mudarTema=(v)=>{setTema(v);try{localStorage.setItem('appfacil-reader-theme',v)}catch{}};
  const pages=useMemo(()=>chapters?paginateChapters(chapters, Math.round(95000/fonte)):[] ,[chapters,fonte]);
  const total=pages.length; const pg=Math.max(0,Math.min(page,Math.max(0,total-1)));
  const atual=pages[pg]; const percent=total?Math.round(((pg+1)/total)*100):0;
  const minutosRestantes=Math.max(0,Math.round((total-pg-1)*1.6));
  const ir=(n)=>{const alvo=Math.max(0,Math.min(n,total-1)); setDir(alvo>=pg?1:-1); setPage(alvo);};
  const virar=(d)=>ir(pg+d);
  const alternarMarca=()=>{const next=marks.includes(pg)?marks.filter(x=>x!==pg):[...marks,pg].sort((a,b)=>a-b);setMarks(next);try{localStorage.setItem('appfacil-marks-'+bookId,JSON.stringify(next))}catch{}};

  useEffect(() => {
    if (!book || !email) return;
    fetchMyEntitlements(email, session?.access_token).then((ents) => {
      const ids = entitledBookIds(ents, catalogo.books);
      if (!supabaseConfigured) ids.add(1);
      setLiberado(ids.has(book.id));
    }).catch(() => setLiberado(false));
    fetchChapters(book.id, session?.access_token).then((rows) => {
      setConteudoReal(Boolean(rows)); setChapters(rows ? rows.map((r) => ({ title: r.title, body: r.body })) : (!supabaseConfigured ? demoChapters(book) : []));
    });
    track('book_read', { book_id: book.id, collection: book.collection });
  }, [email]); // eslint-disable-line

  // Retoma na página salva (progresso guardado como capítulo+página)
  useEffect(()=>{
    if(!book||!email||!total)return;
    try{const saved=JSON.parse(localStorage.getItem('appfacil-page-'+email+'-'+book.id)||'null');
      if(saved&&Number.isFinite(saved.page)) setPage(Math.min(saved.page,total-1));
      else {const p=localProgress(email,book.id); if(p){const first=pages.findIndex(x=>x.chapter===(p.chapter||0)); if(first>0)setPage(first);}}
    }catch{}
  },[total]); // eslint-disable-line

  useEffect(() => {
    if (book && email && total && liberado) {
      try{localStorage.setItem('appfacil-page-'+email+'-'+book.id,JSON.stringify({page:pg,percent,at:Date.now()}))}catch{}
      saveProgress(email, book.id, atual?.chapter||0, chapters.length, session?.access_token, { page: pg, totalPages: total, percent });
    }
  }, [pg]); // eslint-disable-line

  useEffect(()=>{
    const key=(e)=>{ if(e.key==='ArrowRight'||e.key===' ')virar(1); if(e.key==='ArrowLeft')virar(-1); if(e.key==='Escape')setToc(false); };
    window.addEventListener('keydown',key); return ()=>window.removeEventListener('keydown',key);
  },[pg,total]); // eslint-disable-line

  // Proteção honesta: dificulta cópia casual; screenshot do aparelho não é bloqueável na web.
  useEffect(()=>{
    const block=(e)=>{e.preventDefault();};
    const key=(e)=>{const k=String(e.key||'').toLowerCase(); if((e.ctrlKey||e.metaKey)&&['s','p','u','c','x'].includes(k))e.preventDefault(); if(k==='printscreen'){try{navigator.clipboard?.writeText('')}catch{}}};
    document.addEventListener('copy',block);document.addEventListener('cut',block);document.addEventListener('contextmenu',block);
    document.addEventListener('dragstart',block);document.addEventListener('selectstart',block);document.addEventListener('keydown',key);
    return ()=>{document.removeEventListener('copy',block);document.removeEventListener('cut',block);document.removeEventListener('contextmenu',block);document.removeEventListener('dragstart',block);document.removeEventListener('selectstart',block);document.removeEventListener('keydown',key);};
  },[]);

  if (!book) return <div className="page"><section className="section"><h2>Livro não encontrado</h2><p className="section-sub"><a href="/minha-biblioteca">← Voltar à Minha Biblioteca</a></p></section></div>;
  if (!email) return (
    <div className="page"><section className="section"><div className="quiz-box">
      <h2>🔐 Entre para ler</h2><p className="section-sub">A leitura é pessoal e fica dentro da sua biblioteca.</p>
      <a className="btn btn-gold btn-big" href="/minha-biblioteca">Entrar na Minha Biblioteca</a>
    </div></section></div>
  );
  if (liberado === false) return (
    <div className="page"><section className="section"><div className="quiz-box">
      <h2>Este livro ainda não está liberado para {email}</h2>
      <p className="section-sub">Confira o e-mail da compra ou fale com a gente para liberar seu acesso.</p>
      <a className="btn btn-gold" href={waLink(`Olá! Comprei o livro "${book.title}" e quero liberar meu acesso na Minha Biblioteca. Meu e-mail: ${email}`)} target="_blank" rel="noreferrer">💬 Pedir liberação no WhatsApp</a>
    </div></section></div>
  );
  if (liberado === null || !chapters) return <div className="page"><section className="section"><p className="section-sub">Abrindo seu livro...</p></section></div>;
  if (chapters.length===0||!atual) return <div className="page"><section className="section"><div className="quiz-box"><h2>Conteúdo em preparação</h2><p className="section-sub">Seu acesso está liberado, mas os capítulos não carregaram agora. Recarregue ou chame no WhatsApp.</p></div></section></div>;

  const primeiraDoCapitulo = pg===0 || pages[pg-1]?.chapter!==atual.chapter;
  return (
    <div className={`page reader-page kindle reader-theme-${tema} ${controlesVisiveis?'controles-on':'controles-off'}`}>
      <header className="kindle-top">
        <a className="btn btn-ghost btn-small" href="/minha-biblioteca">← Biblioteca</a>
        <button type="button" className="kindle-tool" onClick={()=>setToc(!toc)} aria-expanded={toc}>☰ Sumário</button>
        <span className="kindle-loc">Vol. {book.id} · {conteudoReal?'livro completo':'demonstração'}</span>
        <div className="reader-tools" aria-label="Ajustes de leitura">
          <button type="button" onClick={()=>mudarFonte(fonte-10)} aria-label="Diminuir fonte">A−</button>
          <button type="button" onClick={()=>mudarFonte(fonte+10)} aria-label="Aumentar fonte">A+</button>
          <select value={tema} onChange={(e)=>mudarTema(e.target.value)} aria-label="Tema de leitura">
            <option value="claro">Claro</option><option value="sepia">Sépia</option><option value="escuro">Escuro</option>
          </select>
          <button type="button" onClick={alternarMarca} aria-pressed={marks.includes(pg)} title="Marcar página">{marks.includes(pg)?'🔖':'🏷️'}</button>
        </div>
      </header>

      {toc&&<aside className="kindle-toc" aria-label="Sumário do livro">
        <h3>{book.title}</h3>
        {chapters.map((c,i)=>{const first=pages.findIndex(x=>x.chapter===i);return(
          <button key={i} type="button" className={atual.chapter===i?'active':''} onClick={()=>{ir(first);setToc(false);}}>
            <span>{i+1}. {c.title}</span><em>pág. {first+1}</em></button>);})}
        {marks.length>0&&<><h4>🔖 Suas marcas</h4>{marks.map(m=><button key={m} type="button" onClick={()=>{ir(m);setToc(false);}}><span>Página {m+1}</span><em>{pages[m]?.title}</em></button>)}</>}
      </aside>}

      <main className="kindle-stage"
        onClick={(e)=>{if(e.target.closest('.kindle-zone'))return;setControlesVisiveis(v=>!v)}} onTouchStart={(e)=>{touchX.current=e.touches[0].clientX}}
        onTouchEnd={(e)=>{if(touchX.current==null)return;const dx=e.changedTouches[0].clientX-touchX.current;touchX.current=null;if(Math.abs(dx)>45)virar(dx<0?1:-1);}}>
        <button type="button" className="kindle-zone left" aria-label="Página anterior" onClick={()=>virar(-1)} />
        <article key={pg} className={`kindle-page flip-${dir>0?'next':'prev'}`} style={{fontSize:(fonte/100*1.08)+'rem'}}
          onCopy={(e)=>e.preventDefault()} onContextMenu={(e)=>e.preventDefault()}>
          <div className="watermark" aria-hidden="true">{Array.from({length:9}).map((_,i)=><span key={i}>{email}</span>)}</div>
          <p className="kindle-chapter">{book.collection_name} · {atual.title}</p>
          {pg===0&&<><BookCover book={book} className="reader-cover" loading="eager" alt={`Capa de ${book.title}`} />
            <h2 className="kindle-title">{book.title}</h2><p className="kindle-author">{catalogo.autor} · Volume {book.id}</p></>}
          {primeiraDoCapitulo&&pg!==0&&<h2 className="kindle-h">{atual.title}</h2>}
          {atual.paras.map((par,i)=>/^#{2,4}\s/.test(par)?<h3 key={i} className="kindle-sub">{par.replace(/^#{2,4}\s/,'')}</h3>:/^-\s/.test(par)?<p key={i} className="kindle-item">{par.replace(/^-\s/,'')}</p>:<p key={i}>{par.replace(/\*\*/g,'')}</p>)}
          <footer className="kindle-foot"><span>{email}</span><span>{pg+1}</span></footer>
        </article>
        <button type="button" className="kindle-zone right" aria-label="Próxima página" onClick={()=>virar(1)} />
      </main>

      <footer className="kindle-bottom">
        <button type="button" className="btn btn-ghost" disabled={pg===0} onClick={()=>virar(-1)}>← Anterior</button>
        <div className="kindle-progress" aria-label={`Progresso ${percent}%`}>
          <input type="range" min="0" max={Math.max(0,total-1)} value={pg} onChange={(e)=>ir(Number(e.target.value))} aria-label="Ir para página" />
          <span>Página {pg+1} de {total} · {percent}%{minutosRestantes?` · faltam ~${minutosRestantes} min`:''}</span>
        </div>
        <button type="button" className="btn btn-gold" disabled={pg>=total-1} onClick={()=>virar(1)}>{pg>=total-1?'Fim ✓':'Folhear →'}</button>
      </footer>
      <p className="fineprint kindle-note">Leitura pessoal de {email}, dentro da sua biblioteca — sem download do PDF. Toque nas laterais ou arraste para folhear. A proteção dificulta cópia e compartilhamento; capturas de tela do aparelho não podem ser bloqueadas totalmente na web, por isso cada página leva sua marca.</p>
    </div>
  );
}

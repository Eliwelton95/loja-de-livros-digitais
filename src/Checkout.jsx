// Checkout próprio da LOJA DE LIVROS DIGITAIS (pagamento via Asaas).
// Rota /checkout?plan=<oferta>&book=<id>&books=<ids do carrinho>
import React, { useEffect, useMemo, useRef, useState } from 'react';
import catalogo from './catalogo.json';
import { fmtBRL, getCustomerSession, fetchMyEmail, track } from './lib.js';
import { maskCpfCnpj, maskPhone, maskCard, maskExpiry, maskCep, validCpfCnpj, onlyDigits, installmentOptions } from './checkout-utils.js';
import './checkout.css';

const waLink = (t) => `https://wa.me/${String(catalogo.whatsapp).replace(/\D/g, '')}?text=${encodeURIComponent(t)}`;

export default function Checkout() {
  const q = new URLSearchParams(window.location.search);
  const planId = q.get('plan') || 'catalogo-completo';
  const bookId = Number(q.get('book')) || null;
  const cartIds = (q.get('books') || '').split(',').map(Number).filter(Boolean);
  const planoValido = planId === 'carrinho' ? cartIds.length > 0 && cartIds.every((id) => catalogo.books.some((b) => b.id === id)) : catalogo.offers.some((o) => o.id === planId) && (planId !== 'livro-avulso' || Boolean(catalogo.books.some((b) => b.id === bookId))) && !(bookId && planId !== 'livro-avulso');
  const offer = useMemo(() => {
    if (planId === 'carrinho' && cartIds.length) {
      const items = catalogo.books.filter((b) => cartIds.includes(b.id));
      return { id: 'carrinho', title: `${items.length} livros da LOJA DE LIVROS DIGITAIS`, price: items.reduce((a, b) => a + Number(b.price), 0),
        items, benefits: ['Leitura na Minha Biblioteca, sem baixar arquivo', 'Acesso no e-mail informado na compra', 'Prévia gratuita antes de comprar'] };
    }
    const o = catalogo.offers.find((x) => x.id === planId) || catalogo.offers.find((x) => x.id === 'catalogo-completo');
    const book = bookId ? catalogo.books.find((b) => b.id === bookId) : null;
    const items = book ? [book] : o.collection ? catalogo.books.filter((b) => b.collection === o.collection && b.active !== false)
      : catalogo.books.filter((b) => b.active !== false);
    return { ...o, items, book, title: book ? `"${book.title}" (Vol. ${book.id})` : o.title, price: book ? Number(book.price) : Number(o.price),
      benefits: ['Leitura na Minha Biblioteca, sem baixar arquivo', 'Acesso no e-mail informado na compra', 'Prévia gratuita antes de comprar'] };
  }, []);
  const [email, setEmail] = useState('');
  const [logado, setLogado] = useState(false);
  const [nome, setNome] = useState('');
  const [doc, setDoc] = useState('');
  const [fone, setFone] = useState('');
  const [metodo, setMetodo] = useState('pix');
  const [card, setCard] = useState({ number: '', holder: '', expiry: '', ccv: '', cep: '', address_number: '' });
  const [parcelas, setParcelas] = useState(1);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState(null); // {method,pix?,boleto?,payment_id}
  const [pago, setPago] = useState(false);
  const timer = useRef(null);
  const total = metodo === 'pix' ? Math.round(offer.price * 95) / 100 : offer.price;
  const opcoesParcelas = installmentOptions(Math.round(offer.price * 100));
  const parcela = opcoesParcelas.find((o) => o.count === parcelas) || opcoesParcelas[0];

  useEffect(() => {
    document.title = 'Finalizar compra — LOJA DE LIVROS DIGITAIS';
    (async () => {
      try {
        const sess = await getCustomerSession();
        if (sess?.access_token) { const e = await fetchMyEmail(sess.access_token); if (e) { setEmail(e); setLogado(true); } }
      } catch { /* visitante: e-mail digitado recebe o acesso */ }
    })();
    return () => clearInterval(timer.current);
  }, []);

  const poll = (paymentId) => {
    clearInterval(timer.current);
    timer.current = setInterval(async () => {
      try {
        const r = await fetch('/api/asaas/status', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ payment_id: paymentId }) });
        const d = await r.json().catch(() => ({}));
        if (d.paid) { clearInterval(timer.current); setPago(true); }
      } catch { /* continua tentando */ }
    }, 4000);
  };

  const pagar = async (e) => {
    e.preventDefault(); setErro('');
    if (!planoValido) return setErro('Este link de compra está incompleto ou inválido. Volte ao catálogo e escolha o livro de novo.');
    if (nome.trim().length < 2) return setErro('Informe seu nome completo.');
    if (!email.includes('@')) return setErro('Informe o e-mail que vai receber o acesso à Minha Biblioteca.');
    if (!validCpfCnpj(doc)) return setErro('CPF/CNPJ inválido. Confira os números.');
    if (metodo === 'card' && onlyDigits(fone).length < 10) return setErro('Para cartão, informe telefone com DDD.');
    setEnviando(true);
    try {
      const res = await fetch('/api/asaas/create', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ offer_id: offer.id, book_id: bookId, book_ids: cartIds.length ? cartIds : null,
          payment_method: metodo, name: nome.trim(), email: email.trim(), cpf_cnpj: doc, phone: fone,
          installments: metodo === 'card' ? parcelas : 1, card: metodo === 'card' ? card : undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Não foi possível gerar o pagamento agora.');
      track('order_created', { offer_id: offer.id, book_id: bookId, source: 'asaas' });
      setResultado(data);
      if (data.paid) setPago(true); else poll(data.payment_id);
    } catch (err) { setErro(err.message); }
    setEnviando(false);
  };

  const copiar = async (texto) => { try { await navigator.clipboard.writeText(texto); } catch { /* manual */ } };

  const produto = (
    <div className="ck-product">
      {offer.items?.length === 1 ? (
        <img className="ck-cover" src={offer.items[0].cover} alt={`Capa de ${offer.items[0].title}`} />
      ) : (
        <div className="ck-covers" aria-hidden="true">
          {(offer.items || []).slice(0, 5).map((b) => <img key={b.id} src={b.cover} alt="" loading="lazy" />)}
        </div>
      )}
      <div className="ck-product-info">
        <strong>{offer.title}</strong>
        {offer.book?.description && <span>{offer.book.description}</span>}
        {!offer.book && offer.items?.length > 1 && <span>{offer.items.length} livros incluídos · leitura na Minha Biblioteca</span>}
        {offer.id === 'carrinho' && (
          <ul className="ck-cart-items">
            {offer.items.map((b) => (
              <li key={b.id}><img src={b.cover} alt="" loading="lazy" /><span>{b.title} (Vol. {b.id})</span><strong>1 × {fmtBRL(Number(b.price))}</strong></li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );

  return (
    <div className="ck-page">
      <header className="ck-top">
        <a className="ck-brand" href="/"><img src="/logo-appfacil-livros-clara.png" alt="LOJA DE LIVROS DIGITAIS" width="1000" height="320" /></a>
        <span className="ck-secure">🔒 Pagamento seguro</span>
      </header>
      <main className="ck-grid">
        <section className="ck-main">
          {pago ? (
            <div className="ck-card ck-center">
              <div className="ck-success">🎉</div>
              <h1>Pagamento confirmado!</h1>
              <p>Seu acesso já está sendo liberado na Minha Biblioteca no e-mail <strong>{email}</strong>.</p>
              <p className="ck-note">Para ler agora ou depois: toque no botão abaixo, digite <strong>o mesmo e-mail da compra</strong> e receba um link de acesso — <strong>sem senha</strong>. Se o link não chegar em alguns minutos, confira a caixa de <strong>spam/lixo eletrônico</strong>.</p>
              <a className="btn btn-gold btn-big" href="/minha-biblioteca">📚 Ir para Minha Biblioteca</a>
            </div>
          ) : resultado ? (
            <div className="ck-card ck-center">
              {resultado.method === 'pix' && <>
                <h1>Pague com Pix — {fmtBRL(resultado.amount_cents / 100)}</h1>
                {resultado.pix?.encodedImage && <img className="ck-qr" alt="QR Code Pix" src={`data:image/png;base64,${resultado.pix.encodedImage}`} />}
                <p className="ck-wait">⏳ Aguardando a confirmação do Pix…</p>
                <div className="ck-copy"><input readOnly value={resultado.pix?.payload || ''} /><button type="button" className="btn btn-gold" onClick={() => copiar(resultado.pix?.payload)}>Copiar</button></div>
              </>}
              {resultado.method === 'boleto' && <>
                <h1>Boleto gerado — {fmtBRL(resultado.amount_cents / 100)}</h1>
                <p>Geramos o boleto na hora; o acesso libera quando o banco confirmar (<strong>1 a 2 dias úteis</strong> após o pagamento).</p>
                <p className="ck-note">Quando liberar, entre em <strong>Minha Biblioteca</strong> com o e-mail <strong>{email}</strong> e peça o link de acesso — sem senha. Confira também a caixa de spam/lixo eletrônico.</p>
                <p className="ck-wait">⏳ Aguardando a confirmação do boleto…</p>
                <div className="ck-copy"><input readOnly value={resultado.boleto?.identificationField || ''} /><button type="button" className="btn btn-gold" onClick={() => copiar(resultado.boleto?.identificationField)}>Copiar</button></div>
                {resultado.boleto?.bankSlipUrl && <a className="btn btn-gold btn-big" href={resultado.boleto.bankSlipUrl} target="_blank" rel="noreferrer">Abrir boleto em PDF</a>}
              </>}
              {resultado.method === 'card' && <>
                <h1>Processando seu cartão…</h1>
                <p className="ck-wait">⏳ Aguardando a confirmação do cartão…</p>
              </>}
              <button type="button" className="ck-link" onClick={() => { clearInterval(timer.current); setResultado(null); }}>Pagar de outra forma</button>
            </div>
          ) : (
            <form onSubmit={pagar}>
              <h1>Finalizar compra</h1>
              <div className="ck-product-mobile">{produto}</div>
              <p className="ck-sub">{logado ? <>Você está comprando como <strong>{email}</strong></> : 'O acesso é liberado no e-mail informado abaixo. Já tem conta? Use o mesmo e-mail da Minha Biblioteca.'}</p>
              <div className="ck-card">
                <h2>Seus dados</h2>
                <label>Nome completo<input value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" required /></label>
                <label>E-mail de acesso<input value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="email" required /></label>
                <p className="ck-note">É neste e-mail que seu acesso nasce: confira letra por letra. Depois da compra, você entra em Minha Biblioteca com ele e recebe um link de acesso, sem senha.</p>
                <label>CPF ou CNPJ<input value={doc} onChange={(e) => setDoc(maskCpfCnpj(e.target.value))} inputMode="numeric" required /></label>
                <label>Telefone/WhatsApp<input value={fone} onChange={(e) => setFone(maskPhone(e.target.value))} inputMode="tel" autoComplete="tel" /></label>
              </div>
              <div className="ck-card">
                <h2>Forma de pagamento</h2>
                <div className="ck-methods" role="radiogroup" aria-label="Forma de pagamento">
                  {[['pix', 'Pix', 'Ativa na hora · 5% off'], ['card', 'Cartão', `Até ${opcoesParcelas.length}x sem juros`], ['boleto', 'Boleto', '1–2 dias úteis']].map(([id, label, selo]) => (
                    <button key={id} type="button" role="radio" aria-checked={metodo === id}
                      className={'ck-method' + (metodo === id ? ' active' : '')} onClick={() => setMetodo(id)}>
                      <strong>{label}</strong><span>{selo}</span>
                    </button>
                  ))}
                </div>
                {metodo === 'pix' && <p className="ck-ok">Ativação imediata: ao confirmar, mostramos o QR Code e seu acesso libera após a confirmação do pagamento após o pagamento.</p>}
                {metodo === 'boleto' && <p className="ck-note">Geramos o boleto na hora; o acesso ativa quando o banco confirmar o pagamento (1 a 2 dias úteis).</p>}
                {metodo === 'card' && <div className="ck-cardform">
                  <label>Número do cartão<input value={card.number} onChange={(e) => setCard({ ...card, number: maskCard(e.target.value) })} inputMode="numeric" autoComplete="cc-number" required /></label>
                  <label>Nome impresso no cartão<input value={card.holder} onChange={(e) => setCard({ ...card, holder: e.target.value.toUpperCase() })} autoComplete="cc-name" required /></label>
                  <div className="ck-row">
                    <label>Validade MM/AA<input value={card.expiry} onChange={(e) => setCard({ ...card, expiry: maskExpiry(e.target.value) })} inputMode="numeric" autoComplete="cc-exp" required /></label>
                    <label>CVV<input value={card.ccv} onChange={(e) => setCard({ ...card, ccv: onlyDigits(e.target.value).slice(0, 4) })} inputMode="numeric" autoComplete="cc-csc" required /></label>
                  </div>
                  <div className="ck-row">
                    <label>CEP<input value={card.cep} onChange={(e) => setCard({ ...card, cep: maskCep(e.target.value) })} inputMode="numeric" autoComplete="postal-code" required /></label>
                    <label>Número do endereço<input value={card.address_number} onChange={(e) => setCard({ ...card, address_number: e.target.value })} required /></label>
                  </div>
                  <label>Parcelas (sem juros)
                    <select value={parcelas} onChange={(e) => setParcelas(Number(e.target.value))} aria-label="Número de parcelas">
                      {opcoesParcelas.map((o) => (
                        <option key={o.count} value={o.count}>
                          {o.count}x de {fmtBRL(o.value_cents / 100)}{o.count > 1 ? ' sem juros' : ' à vista'} — total {fmtBRL(o.total_cents / 100)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>}
              </div>
              {erro && <p className="ck-erro" role="alert">⚠️ {erro}</p>}
              <button className="btn btn-gold btn-big ck-pay" disabled={enviando}>
                {enviando ? 'Gerando pagamento…' : metodo === 'pix' ? `Gerar Pix de ${fmtBRL(total)}` : metodo === 'boleto' ? `Gerar boleto de ${fmtBRL(total)}` : parcelas > 1 ? `Pagar em ${parcelas}x de ${fmtBRL(parcela.value_cents / 100)}` : `Pagar ${fmtBRL(total)} no cartão`}
              </button>
              <p className="ck-fine">🛡️ Pagamento processado com segurança pelo Asaas. 7 dias de garantia: se não gostar, devolvemos seu dinheiro.</p>
            </form>
          )}
        </section>
        <aside className="ck-side">
          <div className="ck-card ck-summary">
            {offer.id === 'catalogo-completo' && <span className="ck-badge">Sem limites</span>}
            {produto}
            <p className="ck-price">{fmtBRL(total)}{metodo === 'pix' && <small> no Pix (5% off)</small>}</p>
            <ul>{offer.benefits.map((b) => <li key={b}>✓ {b}</li>)}</ul>
            <div className="ck-line"><span>Compra única</span><strong>{fmtBRL(offer.price)}</strong></div>
            {metodo === 'pix' && <div className="ck-line"><span>Desconto Pix</span><strong>−{fmtBRL(offer.price - total)}</strong></div>}
            <div className="ck-line"><span>Taxa de adesão</span><strong>Grátis</strong></div>
            {metodo === 'card' && parcelas > 1 && <div className="ck-line"><span>Cartão parcelado</span><strong>{parcelas}x de {fmtBRL(parcela.value_cents / 100)} sem juros</strong></div>}
            <div className="ck-line ck-total"><span>{metodo === 'card' && parcelas > 1 ? 'Total da compra' : 'Hoje você paga'}</span><strong>{fmtBRL(total)}</strong></div>
            <p className="ck-note">Acesso liberado na Minha Biblioteca após a confirmação do pagamento. 7 dias de garantia: se não gostar, devolvemos seu dinheiro.</p>
            <a href={waLink('Olá! Tenho uma dúvida sobre a compra na LOJA DE LIVROS DIGITAIS.')} target="_blank" rel="noreferrer">Dúvidas? Fale no WhatsApp</a>
          </div>
        </aside>
      </main>
      <footer className="ck-foot">LOJA DE LIVROS DIGITAIS · Pagamento seguro via Asaas · <a href="/privacidade">Privacidade</a></footer>
    </div>
  );
}

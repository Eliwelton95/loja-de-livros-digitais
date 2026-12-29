// Loja — somente servidor (funções serverless Vercel/Cloudflare).
// Catálogo/preços validados, pedidos e liberação de acesso (entitlements).
// Pagamento é 100% Asaas (api/asaas/); aqui não há provedor de pagamento.
import { BOOKS, OFFERS } from './_catalog.js';

export function json(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

export async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch { return {}; } }
  const chunks = []; let size=0;
  for await (const c of req) { size+=c.length; if(size>65536) return {}; chunks.push(c); }
  const raw = Buffer.concat(chunks).toString('utf8');
  try { return raw ? JSON.parse(raw) : {}; } catch { return {}; }
}

const ORIGENS_PERMITIDAS = [
  'https://livros-digitais.setacorp.com.br', // domínio definitivo do dono
  'https://loja-de-livros-digitais.pages.dev', // Cloudflare (teste/publicação)
  'https://loja-de-livros-digitais.vercel.app', // domínio novo (Vercel)
  'https://appfacil-livros.pages.dev', // antigo, reserva durante a transição
  'https://serie-appfacil-funil.vercel.app', // antigo, reserva durante a transição
];
export function origin(req) {
  const site = (process.env.SITE_URL || '').trim().replace(/\/$/, '');
  if (site) return site;
  try {
    const url = new URL(req?.url || '');
    if (ORIGENS_PERMITIDAS.includes(url.origin)) return url.origin;
  } catch { /* requisição sem URL válida: usa o fallback abaixo */ }
  return 'https://loja-de-livros-digitais.pages.dev';
}

// Pix com 5% de desconto (decisão do dono): o SERVIDOR calcula sobre o
// preço validado; o navegador só escolhe a forma ('pix' ou 'card').
// Ex.: livro de R$ 29,90 -> R$ 28,41 no Pix. Proporcional nos demais.
export const PIX_DESCONTO = 0.05;
export function precoPixCents(priceCents) {
  return Math.round(Number(priceCents || 0) * (1 - PIX_DESCONTO));
}
export function aplicarDescontoPix(offer) {
  if (!offer || !(offer.price_cents > 0)) return offer;
  const totalPix = precoPixCents(offer.price_cents);
  let items = null;
  if (Array.isArray(offer.items) && offer.items.length) {
    items = offer.items.map((i) => ({ ...i, price: precoPixCents(i.price) }));
    const diff = totalPix - items.reduce((a, i) => a + i.price * (i.quantity || 1), 0);
    if (diff !== 0) items[items.length - 1] = { ...items[items.length - 1], price: items[items.length - 1].price + diff };
  }
  return { ...offer, price_cents: totalPix, price_cents_card: offer.price_cents, items, payment_method: 'pix' };
}

// Valida oferta/livro e devolve preço do servidor. O front nunca manda preço.
export function resolveCart(bookIds) {
  const ids=[...new Set((Array.isArray(bookIds)?bookIds:[]).map(Number))].filter(id=>BOOKS[id]);
  if(ids.length<2||ids.length>51) return null;
  const items=ids.map(id=>({quantity:1,price:2990,description:`${BOOKS[id].title} — Série LOJA DE LIVROS DIGITAIS (livro digital)`}));
  return {id:'carrinho',title:`${ids.length} livros da Série LOJA DE LIVROS DIGITAIS`,book_id:null,book_ids:ids,price_cents:items.reduce((a,i)=>a+i.price,0),items,description:ids.map(id=>BOOKS[id].title).join(' + ')};
}
export function resolveOffer(offerId, bookId) {
  const offer = OFFERS[String(offerId || '')];
  if (!offer) return null;
  if (offer.kind === 'book') {
    const book = BOOKS[Number(bookId)];
    if (!book) return null;
    return { ...offer, id: ({avulso:'livro-avulso','catalogo-completo':'biblioteca-completa'})[String(offerId)] || String(offerId), book_id: Number(bookId), description: `${book.title} — Série LOJA DE LIVROS DIGITAIS (livro digital)` };
  }
  return { ...offer, id: ({avulso:'livro-avulso','catalogo-completo':'biblioteca-completa'})[String(offerId)] || String(offerId), book_id: null, description: `${offer.title} — Série LOJA DE LIVROS DIGITAIS (livros digitais)` };
}


// ---- Supabase opcional, só no servidor com service role (nunca no front) ----
const supabaseUrl = () => (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
const serviceKey = () => (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
export const supabaseServerConfigured = () => Boolean(supabaseUrl() && serviceKey());

async function supabaseRequest(path, method, body, prefer = 'return=minimal') {
  const key = serviceKey();
  const res = await fetch(`${supabaseUrl()}/rest/v1/${path}`, {
    method,
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: prefer },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, data };
}

async function supabase(path, method, body) {
  return (await supabaseRequest(path, method, body)).ok;
}

export async function insertOrder(row) {
  if (!supabaseServerConfigured()) { insertOrder.ultimoErro = 'sem_configuracao'; return false; }
  try {
    const r1 = await supabaseRequest('orders', 'POST', row);
    if (r1.ok) return true;
    const { book_ids, ...semBookIds } = row;
    if (book_ids) { const r2 = await supabaseRequest('orders', 'POST', semBookIds); if (r2.ok) return true; insertOrder.ultimoErro = `http_${r2.status}_${r2.data?.code || ''}`; return false; }
    insertOrder.ultimoErro = `http_${r1.status}_${r1.data?.code || ''}_${String(r1.data?.message || '').slice(0,120)}`;
    return false;
  } catch (e) { insertOrder.ultimoErro = 'excecao'; return false; }
}

const COLLECTIONS = new Set(['vendas', 'gestao', 'tecnologia', 'desenvolvimento', 'fe-vida-sucesso']);
const validEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim().toLowerCase());
const uniqueBookIds = (value) => [...new Set((Array.isArray(value) ? value : []).map(Number))]
  .filter((id) => Number.isInteger(id) && id > 0);

// Regra única da entrega automática. Carrinho é tratado antes de qualquer
// kind da oferta técnica: nunca vira catálogo. Desconhecido não libera nada.
export function entitlementSpecsForOrder(order, offer) {
  if (!order || !validEmail(order.email)) return { specs: [], reason: 'email_invalido' };
  if (order.offer_id === 'carrinho') {
    const ids = uniqueBookIds(order.book_ids);
    return ids.length
      ? { specs: ids.map((book_id) => ({ scope: 'book', book_id, collection: null })), reason: null }
      : { specs: [], reason: 'carrinho_sem_livros' };
  }
  if (!offer || offer.id !== order.offer_id) return { specs: [], reason: 'oferta_desconhecida' };
  if (offer.kind === 'book') {
    const bookId = Number(order.book_id);
    return Number.isInteger(bookId) && bookId > 0
      ? { specs: [{ scope: 'book', book_id: bookId, collection: null }], reason: null }
      : { specs: [], reason: 'livro_nao_identificado' };
  }
  if (offer.kind === 'collection') {
    return COLLECTIONS.has(offer.collection)
      ? { specs: [{ scope: 'collection', book_id: null, collection: offer.collection }], reason: null }
      : { specs: [], reason: 'colecao_invalida' };
  }
  if (offer.kind === 'bundle') {
    return { specs: [{ scope: 'catalog', book_id: null, collection: null }], reason: null };
  }
  return { specs: [], reason: 'oferta_desconhecida' };
}

// amount/paid_amount em centavos. Valor realmente menor nunca libera.
// Única tolerância: cartão parcelado, em que o total conferido é
// parcela x nº de parcelas e cada parcela pode vir arredondada para
// baixo em menos de 1 centavo — faltam no máximo (parcelas - 1)
// centavos (teto de 11 em 12x). Pix/boleto/à vista: tolerância zero.
export function paymentAmountMatches(order, paymentData) {
  const expected = Math.round(Number(order?.amount || 0) * 100);
  if (!(expected > 0)) return { matches: false, checked: false, reason: 'valor_pedido_invalido' };
  const amount = Number(paymentData?.amount);
  const paidAmount = Number(paymentData?.paid_amount);
  const hasAmount = Number.isFinite(amount) && amount > 0;
  const hasPaidAmount = Number.isFinite(paidAmount) && paidAmount > 0;
  if (!hasAmount && !hasPaidAmount) return { matches: false, checked: false, reason: 'valor_nao_confirmado' };
  const installments = Math.max(1, Math.floor(Number(paymentData?.installments) || 1));
  const tolerance = installments > 1 ? Math.min(installments - 1, 11) : 0;
  const matches = (!hasAmount || Math.round(amount) >= expected - tolerance)
    && (!hasPaidAmount || Math.round(paidAmount) >= expected - tolerance);
  return { matches, checked: true, tolerance_cents: tolerance, reason: matches ? null : 'valor_divergente' };
}

async function patchOrder(order, fields) {
  const now = new Date().toISOString();
  const body = { ...fields, updated_at: now };
  const path = `orders?id=eq.${encodeURIComponent(order.id)}`;
  if (await supabase(path, 'PATCH', body)) return true;
  if (!Object.prototype.hasOwnProperty.call(body, 'paid_at')) return false;
  const { paid_at, ...semPaidAt } = body;
  return supabase(path, 'PATCH', semPaidAt);
}

async function flagManualReview(order, reason) {
  const marker = `[REVISÃO MANUAL: ${reason}]`;
  if (String(order.notes || '').includes(marker)) return true;
  const notes = [order.notes, marker].filter(Boolean).join(' · ').slice(0, 2000);
  return patchOrder(order, { notes });
}

async function fetchOrder(orderNsu) {
  const sel = await supabaseSelect(`orders?select=*&id=eq.${encodeURIComponent(orderNsu)}&limit=1`);
  if (sel.erro) return { order: null, erro: sel.erro };
  return { order: sel.rows?.[0] || null, erro: null };
}

async function fetchOfferForOrder(order) {
  if (order.offer_id === 'carrinho') return { id: 'carrinho', kind: 'bundle', collection: null };
  const sel = await supabaseSelect(`offers?select=id,kind,collection&id=eq.${encodeURIComponent(order.offer_id)}&limit=1`);
  if (sel.rows?.[0]) return sel.rows[0];
  const fallback = OFFERS[order.offer_id];
  return fallback ? { id: order.offer_id, kind: fallback.kind, collection: fallback.collection } : null;
}

async function booksExist(specs) {
  const ids = specs.filter((s) => s.scope === 'book').map((s) => s.book_id);
  if (!ids.length) return true;
  const sel = await supabaseSelect(`books?select=id&id=in.(${ids.join(',')})`);
  if (sel.erro) return 'erro';
  return Boolean(sel.rows && new Set(sel.rows.map((b) => Number(b.id))).size === ids.length);
}

// Insere um acesso por vez. O índice único parcial de acesso ativo transforma
// repetição/concorrência em 409, tratado como "já liberado" (idempotente).
export async function insertEntitlements(order, offer) {
  if (!supabaseServerConfigured()) return { released: 0, already: 0, reviewRequired: true, reason: 'servidor_sem_service_role' };
  const { specs, reason } = entitlementSpecsForOrder(order, offer);
  if (!specs.length) {
    await flagManualReview(order, reason);
    return { released: 0, already: 0, reviewRequired: true, reason };
  }
  const exist = await booksExist(specs);
  if (exist === 'erro') {
    await flagManualReview(order, 'falha_liberacao_automatica');
    return { released: 0, already: 0, reviewRequired: true, reason: 'falha_liberacao_automatica' };
  }
  if (!exist) {
    await flagManualReview(order, 'livro_nao_encontrado');
    return { released: 0, already: 0, reviewRequired: true, reason: 'livro_nao_encontrado' };
  }

  let released = 0;
  let already = 0;
  for (const spec of specs) {
    const result = await supabaseRequest('entitlements', 'POST', {
      user_email: String(order.email).trim().toLowerCase(),
      scope: spec.scope,
      book_id: spec.book_id,
      collection: spec.collection,
      active: true,
      source: 'automatico-asaas',
      order_id: order.id,
    });
    if (result.ok) released += 1;
    else if (result.status === 409) already += 1;
    else {
      await flagManualReview(order, 'falha_liberacao_automatica');
      return { released, already, reviewRequired: true, reason: 'falha_liberacao_automatica' };
    }
  }
  return { released, already, reviewRequired: false, reason: null };
}

// Aviso pós-liberação reaproveitando o provedor dos lembretes (Resend),
// sem segredo novo: sem RESEND_API_KEY/REMINDER_FROM_EMAIL configurados,
// simplesmente não envia — a tela de sucesso e a biblioteca orientam o
// cliente a pedir o link com o e-mail da compra.
export async function notifyAccessReleased(order) {
  const key = (process.env.RESEND_API_KEY || '').trim();
  const from = (process.env.REMINDER_FROM_EMAIL || '').trim();
  const email = String(order?.email || '').trim().toLowerCase();
  if (!key || !from || !validEmail(email)) return { sent: false, reason: 'email_sem_provedor_configurado' };
  const url = 'https://livros-digitais.setacorp.com.br/minha-biblioteca';
  const text = 'Seu pagamento foi confirmado e seu acesso já está liberado na Minha Biblioteca da LOJA DE LIVROS DIGITAIS.\n\n'
    + `Para ler: abra ${url} e entre com este mesmo e-mail (${email}). Enviamos um link de acesso — sem senha.\n`
    + 'Se o link não chegar, confira a caixa de spam/lixo eletrônico.';
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from, to: [email], subject: '📚 Seu livro chegou — Minha Biblioteca',
      text,
      html: `<p>Seu pagamento foi confirmado e seu acesso já está liberado na <strong>Minha Biblioteca</strong> da LOJA DE LIVROS DIGITAIS.</p>`
        + `<p><a href="${url}">📚 Abrir Minha Biblioteca</a></p>`
        + `<p>Entre com este mesmo e-mail (${email}): enviamos um link de acesso, sem senha. `
        + 'Se o link não chegar, confira a caixa de spam/lixo eletrônico.</p>',
    }),
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  return { sent: Boolean(res?.ok), reason: res?.ok ? 'resend' : `resend_${res?.status || 'rede'}` };
}

// Só chamar depois de o Asaas confirmar o pagamento (webhook/reconciliação). Marca pago,
// confere o valor e libera. Divergência/desconhecido fica para revisão manual.
export async function confirmPaidOrder(orderNsu, paymentData = null) {
  const empty = { markedPaid: false, released: 0, already: 0, reviewRequired: false, reason: null };
  if (!supabaseServerConfigured() || !orderNsu) return { ...empty, reviewRequired: true, reason: 'servidor_sem_service_role' };
  try {
    const { order, erro } = await fetchOrder(orderNsu);
    if (erro) return { ...empty, reviewRequired: true, reason: 'falha_confirmacao' };
    if (!order) return { ...empty, reviewRequired: true, reason: 'pedido_nao_encontrado' };
    if (order.status === 'cancelado') {
      await flagManualReview(order, 'pagamento_em_pedido_cancelado');
      return { ...empty, reviewRequired: true, reason: 'pagamento_em_pedido_cancelado' };
    }

    const amountCheck = paymentAmountMatches(order, paymentData);
    if (!amountCheck.matches) {
      // Valor divergente NÃO marca pago (não entra em BI/prova social).
      await flagManualReview(order, amountCheck.reason);
      return { ...empty, reviewRequired: true, reason: amountCheck.reason };
    }
    const now = new Date().toISOString();
    const markedPaid = order.status === 'pago'
      ? true
      : await patchOrder(order, { status: 'pago', paid_at: order.paid_at || now });
    if (!markedPaid) return { ...empty, reviewRequired: true, reason: 'falha_marcar_pago' };

    const offer = await fetchOfferForOrder(order);
    const result = await insertEntitlements({ ...order, status: 'pago' }, offer);
    // Aviso "seu livro chegou" só quando algo foi liberado AGORA (reenvio
    // duplicado cai em already e não manda de novo). Melhor esforço: se o
    // provedor de e-mail não estiver configurado, não bloqueia nada.
    if (result.released > 0) await notifyAccessReleased(order).catch(() => {});
    return { markedPaid: true, ...result };
  } catch {
    return { ...empty, reviewRequired: true, reason: 'falha_confirmacao' };
  }
}

export async function markOrderPaid(orderNsu, paymentData = null) {
  return (await confirmPaidOrder(orderNsu, paymentData)).markedPaid;
}


// Preço editado no /admin: se o servidor tiver service role, o checkout lê
// oferta/livro do Supabase (preço atual). Sem service role, vale o catálogo
// do código (_catalog.js) — o painel avisa isso na aba Ofertas.
// Retorna { rows } em sucesso, { rows: null, erro } quando o Supabase está
// configurado mas a leitura falhou (M3: nunca cair no preço do código em
// silêncio), e { rows: null, semBanco: true } sem service role (aí o
// catálogo do código é a fonte declarada, avisada no painel/README).
async function supabaseSelect(path) {
  if (!supabaseServerConfigured()) return { rows: null, semBanco: true };
  try {
    const key = serviceKey();
    const res = await fetch(`${supabaseUrl()}/rest/v1/${path}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) { console.error('precos_supabase_http', res.status); return { rows: null, erro: `http_${res.status}` }; }
    const rows = await res.json();
    return { rows: Array.isArray(rows) ? rows : null, erro: Array.isArray(rows) ? null : 'resposta_invalida' };
  } catch (e) { console.error('precos_supabase_falha', e?.name || 'erro'); return { rows: null, erro: 'rede' }; }
}
export const ERRO_PRECOS = { erro: 'precos_indisponiveis' };
const cents = (v) => Math.round(Number(v || 0) * 100);

export async function resolveOfferAsync(offerId, bookId) {
  const fallback = resolveOffer(offerId, bookId);
  const alias={'avulso':'livro-avulso','catalogo-completo':'biblioteca-completa'}[String(offerId||'')];
  let sel = await supabaseSelect(`offers?select=*&id=eq.${encodeURIComponent(String(offerId || ''))}&active=eq.true`);
  if (sel.erro) return ERRO_PRECOS; // M3: preço do banco ilegível = não vende no escuro
  let rows = sel.rows;
  if(rows && !rows.length && alias) { sel = await supabaseSelect(`offers?select=*&id=eq.${alias}&active=eq.true`); if (sel.erro) return ERRO_PRECOS; rows = sel.rows; }
  const dbOffer = rows?.[0];
  if (rows && !dbOffer) return null; // inativo/inexistente no banco: não vender pelo fallback
  if (!dbOffer || !(cents(dbOffer.price) > 0)) return fallback;
  if (dbOffer.kind === 'book') {
    const selBook = await supabaseSelect(`books?select=*&id=eq.${Number(bookId)}&active=eq.true`);
    if (selBook.erro) return ERRO_PRECOS;
    const bookRows = selBook.rows;
    const dbBook = bookRows?.[0];
    const known = BOOKS[Number(bookId)];
    // Livro conhecido: exige slug coerente com o catálogo p/ não cobrar livro trocado.
    if (bookRows && !dbBook) return null;
    if (!dbBook || (known && dbBook.collection !== known.collection)) return fallback;
    const price = cents(dbBook.price) > 0 ? cents(dbBook.price) : cents(dbOffer.price);
    return { id: dbOffer.id, title: dbOffer.title, kind: 'book', collection: dbOffer.collection,
      price_cents: price, book_id: Number(bookId),
      description: `${dbBook.title} — Série LOJA DE LIVROS DIGITAIS (livro digital)` };
  }
  return { id: dbOffer.id, title: dbOffer.title, kind: dbOffer.kind, collection: dbOffer.collection,
    price_cents: cents(dbOffer.price), book_id: null,
    description: `${dbOffer.title} — Série LOJA DE LIVROS DIGITAIS (livros digitais)` };
}

export async function resolveCartAsync(bookIds) {
  const fallback = resolveCart(bookIds);
  const ids = [...new Set((Array.isArray(bookIds) ? bookIds : []).map(Number))].filter((id) => id > 0);
  if (ids.length < 2 || ids.length > 60) return fallback;
  const sel = await supabaseSelect(`books?select=id,title,price&active=eq.true&id=in.(${ids.join(',')})`);
  if (sel.erro) return ERRO_PRECOS;
  const rows = sel.rows;
  if (rows && rows.length !== ids.length) return null;
  if (!rows) return fallback;
  const items = rows.map((b) => ({ quantity: 1, price: cents(b.price) > 0 ? cents(b.price) : 2990,
    description: `${b.title} — Série LOJA DE LIVROS DIGITAIS (livro digital)` }));
  return { id: 'carrinho', title: `${ids.length} livros da Série LOJA DE LIVROS DIGITAIS`, book_id: null, book_ids: ids,
    price_cents: items.reduce((a, i) => a + i.price, 0), items,
    description: rows.map((b) => b.title).join(' + ') };
}

// Reconciliação: pedidos Asaas recentes aguardando pagamento ou pagos,
// para conferir no Asaas e liberar acesso que ficou para trás.
export async function listOrdersForReconciliation(limit = 20) {
  const sel = await supabaseSelect(
    `orders?select=id,status,amount,email,offer_id,provider,provider_payment_id,created_at&status=in.(aguardando_pagamento,pago)&provider=eq.asaas&provider_payment_id=not.is.null&order=created_at.desc&limit=${Math.min(200, Math.max(1, limit))}`);
  if (sel.erro) return { orders: null, erro: sel.erro };
  return { orders: sel.rows || [], semBanco: Boolean(sel.semBanco) };
}

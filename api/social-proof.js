// GET /api/social-proof — prova social REAL: só pedidos pagos de verdade.
// Devolve apenas primeiro nome + o que comprou + há quanto tempo.
// Sem compra real, devolve lista vazia (nada inventado).
import { json, supabaseServerConfigured } from './_loja-lib.js';
import { BOOKS, OFFERS } from './_catalog.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return json(res, 405, { error: 'Método não permitido.' });
  if (!supabaseServerConfigured()) return json(res, 200, { compras: [] });
  let rows=[]; try{ const key=process.env.SUPABASE_SERVICE_ROLE_KEY; const url=process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL; const r=await fetch(`${url}/rest/v1/orders?select=customer_name,offer_id,book_id,created_at,paid_at&status=eq.pago&order=paid_at.desc.nullslast&limit=12`,{headers:{apikey:key,Authorization:`Bearer ${key}`}}); if(r.ok) rows=await r.json(); }catch{}
  const compras = (Array.isArray(rows)?rows:[]).map((o) => {
    const livro = BOOKS[String(o.book_id)];
    const oferta = OFFERS[o.offer_id];
    return {
      nome: String(o.customer_name || 'Um leitor').trim().split(/\s+/)[0],
      item: livro ? livro.title : (oferta ? oferta.title : 'um livro da loja'),
      quando: o.paid_at || o.created_at,
    };
  });
  res.setHeader?.('Cache-Control', 'public, max-age=300');
  return json(res, 200, { compras });
}

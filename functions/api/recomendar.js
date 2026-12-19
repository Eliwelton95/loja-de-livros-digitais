// IA da Cloudflare (Workers AI) indica o livro ideal pela dor do cliente.
// Sem binding AI, responde 503 e a loja usa a busca inteligente local.
export async function onRequestPost({ request, env }) {
  if (!env.AI) return Response.json({ erro: 'ia_indisponivel' }, { status: 503 });
  const { dor, livros } = await request.json().catch(() => ({}));
  if (!dor || !Array.isArray(livros)) return Response.json({ erro: 'pedido_invalido' }, { status: 400 });
  const catalogo = livros.slice(0, 51).map(l => `${l.id}. ${l.title} (${l.collection_name})`).join('\n');
  const prompt = `Você é o vendedor da LOJA DE LIVROS DIGITAIS. O cliente disse: "${String(dor).slice(0,300)}"\nCatálogo:\n${catalogo}\nResponda SOMENTE JSON: {"livro_id": numero, "motivo": "uma frase direta em pt-BR: este livro ajuda porque... (ligue a dor ao tema do livro, sem promessa de resultado, sem poesia)"}`;
  try {
    const r = await env.AI.run('@cf/meta/llama-3.2-3b-instruct', { messages: [{ role: 'user', content: prompt }], max_tokens: 160 });
    const texto = typeof r.response === 'string' ? r.response : JSON.stringify(r.response || r);
    const m = texto.match(/\{[\s\S]*\}/);
    const dados = m ? JSON.parse(m[0]) : null;
    if (!dados?.livro_id) return Response.json({ erro: 'sem_indicacao' }, { status: 502 });
    return Response.json(dados);
  } catch (e) { return Response.json({ erro: 'ia_falhou', detalhe: String(e?.message||e).slice(0,200) }, { status: 502 }); }
}

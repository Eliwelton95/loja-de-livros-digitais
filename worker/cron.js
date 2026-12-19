// Worker de cron dos lembretes de leitura (Pages Functions não têm cron).
// Todo dia 12:00 UTC (9h Recife) chama POST /api/reminders/run da loja,
// com o mesmo CRON_SECRET cadastrado nos dois lados.
// Config: wrangler.cron.toml | Guia: GUIA-CLOUDFLARE.md
export default {
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(runDaily(env));
  },
  // GET manual só para conferir que o Worker está no ar (não dispara envio).
  async fetch() {
    return new Response('LOJA DE LIVROS DIGITAIS — cron de lembretes ativo. Envio só pelo horário agendado.', {
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  },
};

async function runDaily(env) {
  await runReminders(env);
  await runReconcile(env);
}

async function runReconcile(env) {
  const site = (env.SITE_URL || '').replace(/\/$/, '');
  if (!site || !env.CRON_SECRET) return;
  try {
    const res = await fetch(`${site}/api/orders/reconcile`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.CRON_SECRET}` },
    });
    const data = await res.json().catch(() => ({}));
    console.log('reconciliacao_pedidos', res.status, JSON.stringify(data));
  } catch (e) { console.error('reconciliacao_falhou', e?.name || 'erro'); }
}

async function runReminders(env) {
  const site = (env.SITE_URL || '').replace(/\/$/, '');
  if (!site || !env.CRON_SECRET) {
    console.error('cron_sem_configuracao: defina SITE_URL e CRON_SECRET');
    return;
  }
  const res = await fetch(`${site}/api/reminders/run`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.CRON_SECRET}` },
  });
  const data = await res.json().catch(() => ({}));
  console.log('lembretes', res.status, JSON.stringify({
    avaliados: data.avaliados, enviados: data.enviados, enfileirados: data.enfileirados,
  }));
}

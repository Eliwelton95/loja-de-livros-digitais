# LOJA DE LIVROS DIGITAIS — relatório de publicação (auditoria aplicada)

Data: 18/12/2026 (America/Recife). **Nada foi publicado por este trabalho**:
sem push, sem deploy, sem SQL no banco vivo. Tudo pronto para o agente
principal publicar via GitHub/navegador, com a aprovação do Eliwelton.

## Decisões padrão assumidas (cobertas pelo "aplicar tudo")

- **Pix com 5% off** calculado no servidor: livro R$ 29,90 → **R$ 28,41**;
  proporcional nos demais (catálogo R$ 697 → R$ 662,15). Cliente escolhe
  Pix ou cartão no checkout; navegador nunca manda preço.
- **Domínios novos**: oficial `loja-de-livros-digitais.pages.dev`
  (Cloudflare) e `loja-de-livros-digitais.vercel.app` (Vercel); repo novo
  `Eliwelton95/loja-de-livros-digitais`. Antigos mantidos permitidos no
  retorno do pagamento como reserva na transição.
- **Preços riscados removidos** da exibição (loja, chatbot, merge de
  ofertas) até comprovação; SQL proposto limpa `compare_at` com backup.
- **Privacidade/Termos** redigidos como rascunho LGPD em `/privacidade` e
  `/termos`, linkados no rodapé e no checkout, marcados para revisão.
- **Lembretes push + e-mail**; WhatsApp só com template novo aprovado
  pela Meta (o texto do `lembrete_leitura` não está no projeto — conferir
  se cita o nome antigo antes de usar).
- **Cron único na Cloudflare** (lembretes + reconciliação, 9h Recife);
  cron removido do `vercel.json`.
- **Fluxo de deploy**: Cloudflare testa cada commit (preview), Vercel só
  branch `release` aprovada — `vercel.json` com
  `git.deploymentEnabled {"*": false, "release": true}` e guia completo
  em `FLUXO-DEPLOY.md` dentro do app.

## Auditoria aplicada nesta rodada

- **A5** Páginas de Privacidade e Termos (LGPD: dados coletados, uso,
  retenção, direitos, contato; produto, Pix 5%, acesso pessoal,
  arrependimento CDC, direitos autorais).
- **A6** Compare_at fora da interface e do chatbot.
- **M1** Rate limit + limite de tamanho no cliente (`insertRow`/`track`:
  leads/quiz 5/10min, chat 40/min, cliques 120/min, payload ≤ 8 KB,
  strings truncadas), rate limit no `POST /api/infinitepay/create`
  (10/10min por e-mail+IP → 429) e policies RLS com checks de tamanho no
  `schema.sql` + SQL proposto para o banco vivo.
- **M3** Leitura de preços do Supabase falhando não cai mais no preço do
  código em silêncio: log no servidor e checkout responde 503 honesto
  ("Preços em atualização"). Sem service role, catálogo do código segue
  sendo a fonte declarada.
- **M4** Canonical e og:url/og:image absolutos no domínio oficial novo,
  robots/sitemap só com domínio novo (+ páginas legais), JSON-LD
  OnlineStore sem avaliação inventada.
- **M5** CSP compatível (Supabase, InfinitePay, imagens, worker) + HSTS
  no `public/_headers` e nos headers da Vercel.
- **M6** Alt padrão nas capas, foco visível, alvos de toque ≥ 44px nos
  botões principais. Divs clicáveis restantes são fundos de modal
  (fechar ao clicar fora), com botões reais de fechar dentro.
- **M2** Sessão do admin só em `sessionStorage` (fecha a aba, encerra;
  sessão antiga em localStorage é apagada e pede login de novo).
- **B3** Webhook com segredo opcional `WEBHOOK_SECRET`: se cadastrado, só
  aceita aviso com o segredo (URL montada no create); sem ele, funciona
  como hoje, sempre confirmando via `payment_check` paid === true.
- **B4** E-mail de admin fixo removido do SQL público (placeholder
  `SEU-EMAIL-DE-ADMIN@exemplo.com` em schema/admin-automatico; migration
  histórica 04 mantida como registro — não rodar de novo).
- **B5** Admin.jsx **não** foi refatorado (2.271 linhas): risco de quebrar
  o painel antes de publicar; fica como pendência documentada.
- **Fase 3 viável**: `POST /api/orders/reconcile` protegido por
  `CRON_SECRET` (Vercel + Pages Function), chamado pelo cron único da
  Cloudflare junto dos lembretes; leitor já tinha fonte/tema
  claro/sépia/escuro; busca agora tolera erro de digitação
  ("whatsap", "instagran") com teste.
- **Domínio novo no código**: `SITE_URL` padrão, allowlist de origem com
  domínios novos + antigos, `wrangler.toml`/`wrangler.cron.toml` com
  nomes novos, `package.json` name `loja-de-livros-digitais`, guias
  Cloudflare/Vercel atualizados.

## Testes

- `npm test`: 4 suítes passando (discovery com tolerância a erro,
  chatbot, reminders, cloudflare com origem dos domínios novos e Pix
  2990→2841 / carrinho somando o total Pix).
- `npm run build`: produção passando (46 módulos).
- Não testado: compra real, login/banco vivos, celular/PC no ar,
  CSP em produção (conferir console após publicar: Supabase/InfinitePay).

## Pacotes entregues

- ZIP final atualizado (privado, capítulos renomeados, sem
  node_modules/dist/.git/segredos): `loja-de-livros-digitais-fase2-2026-12-18.zip`
- Pasta **git-ready** separada em `publicacao-git/loja-de-livros-digitais/`
  — conferida por listagem: **sem `supabase/private-chapters/`**, sem
  segredos, sem node_modules/dist. É essa pasta que vai para o repo novo.
- `FLUXO-DEPLOY.md` dentro do app (commit → preview Cloudflare → aprovação
  → release Vercel, rollback e proibições).

## O que falta para publicar (agente principal + Eliwelton)

1. Criar repo `Eliwelton95/loja-de-livros-digitais` e subir a pasta
   git-ready (conferir `git status`: nada de private-chapters/segredo).
2. Cloudflare Pages projeto novo `loja-de-livros-digitais` conectado ao
   repo: production branch `main`, **preview deployments ligados**,
   build `npm run build`, saída `dist`, variáveis `VITE_*` em
   Production+Preview e segredos como Secret — incluindo
   **`SUPABASE_SERVICE_ROLE_KEY` colada pelo próprio Eliwelton** como
   Secret de produção (nunca no chat), `CRON_SECRET`, VAPID,
   `WEBHOOK_SECRET` (recomendado, mesmo valor nos dois deploys).
3. Publicar o Worker `loja-de-livros-digitais-cron` com o mesmo
   `CRON_SECRET` e `SITE_URL` novo.
4. Vercel projeto novo `loja-de-livros-digitais`: **Production Branch =
   `release`**, auto-deploy de commits comuns desligado (vercel.json já
   limita; conferir no painel), variáveis de Production cadastradas.
   Primeira publicação da versão aprovada vai pela branch `release`.
5. Supabase Auth: adicionar Redirect URLs dos domínios novos
   (`/minha-biblioteca` e `/admin` nos dois) sem remover as antigas ainda.
6. Rodar o SQL proposto (`SQL-PROPOSTO-RENOMEAR-BANCO.sql`) só com
   aprovação, conferindo contagens e com backup (renomeação + policies
   M1 + limpar compare_at).
7. Conferir celular e PC nos domínios novos e fazer a **compra real de
   teste** aprovada (Pix e cartão): pedido, retorno, webhook, /admin e
   liberação na Minha Biblioteca.
8. Pendências honestas: revisão jurídica de privacidade/termos,
   template WhatsApp novo se citar nome antigo, refatorar Admin.jsx,
   migrations 08/10 divergentes do banco e campanha de lembrete ausente.
   **Não declarar pronto para vender** antes da compra real.

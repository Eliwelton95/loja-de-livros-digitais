# LOJA DE LIVROS DIGITAIS — pacote Fase 2 (para aprovação, NÃO publicado)

Data: 2026-12-18. Decisão do dono: nome novo em TUDO, inclusive nos livros
("Série LOJA DE LIVROS DIGITAIS"). Fase 2 aplicada nesta cópia: renomeação
total, C1 (.gitignore), C2 (/admin e biblioteca fechados sem Supabase),
C3 (docs: sem service_role o checkout devolve 503), A1 (dedupe de lembrete
antes do envio), A2 (origin por domínio permitido), A3 (prévia reduzida;
previas.json removido, virou previas-resumo.json só sumário/destaques),
B1/B2. Logo nova e capas refeitas são PROPOSTA separada, aguardando
logo nova 3 (app azul/laranja) aplicada, ícones PWA regenerados, 51 capas refeitas e paleta do site combinando com a logo (azul-marinho #071A4D, azul #0B4FD6, laranja #FF6A00, âmbar #FFA51F, fundo #FFF9F2).
SQL para renomear o banco vivo: SQL-PROPOSTO-RENOMEAR-BANCO.sql (não executado).
Relatório completo: RELATORIO-FASE2.md (fora do ZIP, na pasta da entrega).

---

# LOJA DE LIVROS DIGITAIS — pacote total para melhorar a nível fullstack

Data do pacote: 2026-12-18 (America/Recife)
Dono: Eliwelton Severino dos Santos
Objetivo: subir este ZIP no Claude e melhorar o aplicativo a nível fullstack, ponta a ponta.

## ⚠️ Aviso importante sobre este ZIP
- Este ZIP contém `supabase/private-chapters/` com o conteúdo completo dos 51 livros
  (SQLs privados, 1.118 capítulos). **Não compartilhe este ZIP publicamente** e
  **nunca suba `private-chapters/` para o GitHub público**.
- Nenhuma senha, token ou chave secreta vai neste ZIP. Só existem arquivos
  `.env.example` / `.dev.vars.example` com nomes de variáveis e placeholders.
  Os valores reais ficam no painel da Vercel/Cloudflare/Supabase.

## O que é o app
Loja especialista em livros (Série LOJA DE LIVROS DIGITAIS): 51 livros em 5 coleções, venda com
checkout brasileiro InfinitePay (Pix ou cartão em até 12x), área do cliente
"Minha Biblioteca" com leitura dentro do site (estilo Kindle, sem entregar PDF),
chatbot vendedor, PWA instalável (celular, iOS e PC) e painel `/admin` com BI
executivo de dados reais. Meta do dono: "superar a Amazon" — visual claro,
premium, limpo e objetivo, só de livros, responsivo no celular e no PC.

## Onde está no ar
- Cloudflare Pages: https://appfacil-livros.pages.dev (projeto `appfacil-livros`,
  build `npm run build`, saída `dist`, conectado ao GitHub)
- Vercel: https://serie-appfacil-funil.vercel.app
- GitHub: Eliwelton95/serie-appfacil-funil (público), branch `main`,
  commit deste pacote: `108fc4a` ("Chatbot sobreposicao linda mobile PC")
- Banco/Auth: Supabase projeto `serie-appfacil` (São Paulo)
- Pagamento: InfinitePay, handle `pagamentos_sa-wuw` (Pix/cartão até 12x).
  **PayPal é proibido** — só mecanismo brasileiro.

## Stack
- Front: React 18 + Vite 5 (`src/`: App, Admin, Library, Chatbot, BookCover,
  catalogo.json, previas.json, primeiras-paginas.json, pwa, protect, reminders)
- API Vercel: `api/` (InfinitePay create/check/webhook, lembretes)
- API Cloudflare Pages Functions: `functions/` (adapter reaproveitando as rotas)
- Cron Cloudflare: `worker/cron.js` + `wrangler.cron.toml` (lembrete de leitura)
- Banco: `supabase/schema.sql`, `seed.sql`, `migrations/` 01–10,
  `admin-automatico.sql` e `private-chapters/` (conteúdo completo, privado)
- Testes: `src/*.test.mjs` + `cloudflare.test.mjs` (`npm test`)

## Rotas principais
- `/` loja/funil (catálogo, quiz, carrinho, chatbot)
- `/livro/:id` página do livro (sinopse, prévia gratuita, abas)
- `/minha-biblioteca` login do cliente (magic link) + livros liberados
- `/ler/:id` leitor web (progresso salvo, marca d'água, bloqueio de cópia —
  barreira, não DRM; print de tela não dá pra bloquear 100% na web)
- `/admin` painel do autor (BI, livros, ofertas/preços, pedidos,
  clientes/acessos, leads/quiz, chatbot, lembretes, configurações)
- `/pagamento-concluido` retorno do checkout

## Regras que NÃO podem quebrar
1. **Nunca entregar o PDF final ao cliente.** A entrega é leitura dentro do site.
2. Pagamento só brasileiro (InfinitePay). Nada de PayPal.
3. Preço nunca vem do navegador: servidor valida oferta e preço em centavos.
   Liberação automática só depois que a InfinitePay confirma `paid: true`,
   de forma idempotente; divergência de valor = pago sem liberar + revisão manual.
4. Visual claro premium estilo Amazon só de livros; logo integrada (não colada
   por cima); nada de tela preta; conferir celular E PC antes de anunciar pronto.
5. Capas como livro físico de verdade, sem laterais abauladas; imagens travadas
   contra cópia fácil (sem prometer bloqueio de print).
6. Chatbot como cartão flutuante bonito no celular/iOS/PC, sem cobrir a tela toda.
7. Segredos só no servidor (nunca `VITE_` em segredo, nunca no GitHub/chat).
8. RLS no Supabase: capítulo completo só para quem tem acesso liberado ao livro.

## Pendências conhecidas (estado em 2026-12-18)
1. **Arquivos Cloudflare só locais:** `functions/`, `worker/`,
   `public/_headers`, `public/_redirects`, `public/_routes.json`,
   `api/reminders/_core.js`, `cloudflare.test.mjs` e `.dev.vars.example`
   existiam só na máquina local e **não estavam na `main` 108fc4a** que o
   Cloudflare compila. Neste ZIP eles foram incluídos. Reconciliar: subir para
   o repo e confirmar que as rotas `/api/*` funcionam no Cloudflare Pages.
2. **Cloudflare "Modo local":** o site no Cloudflare ainda mostrava modo local;
   faltava cadastrar `SUPABASE_SERVICE_ROLE_KEY` como Secret de produção no
   Cloudflare (Settings > Variables and secrets) e redeployar. Sem isso, a
   liberação automática pós-pagamento não funciona no Cloudflare.
   `CRON_SECRET` e chaves VAPID também não estavam no Cloudflare
   (só lembretes/push). Na Vercel, service_role + VAPID + CRON_SECRET já estão.
3. **Teste de compra real pendente:** nenhuma compra real de ponta a ponta ainda
   (Pix e cartão), conferindo retorno, webhook, pedido no `/admin` e liberação
   na Minha Biblioteca. Não declarar "pronto para vender" antes disso.
4. **Migration 08 divergente:** o arquivo da migration 08 no repo diverge do
   banco vivo — corrigir/reconciliar antes de reutilizar.
5. **Tabelas `reading_*` divergentes:** o banco vivo diverge do arquivo da
   migration 10; a campanha padrão de lembrete não foi criada e nenhuma
   migration foi reexecutada. Reconciliar schema antes de mexer.
6. **Fase 5 pendente** do plano de upgrade do painel (escala/polimento).
7. **Desconto Pix no carrinho** (R$ 29,90 → R$ 28,41) apareceu num teste no
   Cloudflare e o dono ainda não confirmou se é preço aprovado.
8. Preços no código: livro avulso R$ 29,90; coleções R$ 119,90–299,90;
   catálogo completo R$ 697,00. Preços editáveis no `/admin` valem no checkout
   quando a service_role está configurada; senão valem os do código.
9. Falta: domínio próprio (+ URL de Auth no Supabase), links Amazon,
   provedor de e-mail/WhatsApp para lembretes, confirmação visual do dono
   (celular, Minha Biblioteca/leitor, abas Leads/Chat/Lembretes do admin).

## Variáveis de ambiente (só nomes — valores ficam nos painéis)
`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_URL`,
`SUPABASE_SERVICE_ROLE_KEY` (segredo, só servidor), `INFINITEPAY_HANDLE`,
`INFINITEPAY_API_KEY` (segredo, opcional), `SITE_URL`, `CRON_SECRET`,
`VITE_VAPID_PUBLIC_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`,
`VAPID_SUBJECT`, `RESEND_API_KEY`, `REMINDER_FROM_EMAIL`,
`WHATSAPP_CLOUD_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_REMINDER_TEMPLATE`.

## Como rodar local
`npm install` → copiar `.env.example` para `.env` e preencher →
`npm run dev` (Vite) ou `npm run build` + `npm run cf:dev` (Cloudflare local).
Testes: `npm test`. Sem Supabase configurado, /admin e Minha Biblioteca ficam fechados com aviso (Fase 2, C2).

## O que NÃO vai neste ZIP (de propósito)
`node_modules/`, `dist/` (build), `.git/`, `.wrangler/`, `.env` real,
`.dev.vars` real e qualquer senha/chave. Tudo isso se regenera ou fica nos painéis.

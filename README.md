# LOJA DE LIVROS DIGITAIS — Loja especialista em livros (Série LOJA DE LIVROS DIGITAIS) + Minha Biblioteca (leitura sem PDF)

Site de vendas dos 51 livros com área do cliente: o cliente compra, o admin libera o
acesso e ele lê dentro do site (`/minha-biblioteca` → `/ler/:id`). **Nenhum PDF é
enviado ao cliente.** O conteúdo completo fica no banco, por capítulos, protegido por RLS.

## Rotas
- `/` funil de vendas (catálogo, quiz, pedidos, WhatsApp)
- `/minha-biblioteca` login do cliente por link no e-mail (magic link) + livros liberados
- `/ler/:id` leitor web com progresso salvo, marca d'água com o e-mail e bloqueio de cópia
- `/admin` painel do autor: leads, quiz, pedidos, clientes, acessos (liberar/revogar), livros, CSV

Sem Supabase configurado (VITE_SUPABASE_URL/VITE_SUPABASE_ANON_KEY), a loja
mostra o catálogo, mas **/admin e Minha Biblioteca ficam fechados** com aviso
de configuração — nenhum painel abre sem login e nenhum livro é liberado.
Para valer de verdade, conecte o Supabase (abaixo).

## Conectar o Supabase (uma vez)
1. Crie um projeto em supabase.com (plano gratuito serve para começar).
2. SQL Editor → rode `supabase/schema.sql`, `supabase/seed.sql` e as migrations `supabase/migrations/01` a `08` em ordem (51 livros + ofertas).
3. Authentication → Providers → Email: deixe ativado (magic link). Em
   Authentication → URL Configuration, cadastre a URL do site e
   `https://SEU-SITE.vercel.app/minha-biblioteca` como Redirect URL.
4. Authentication → Users → Add user: crie seu e-mail de admin com senha.
   Depois, no SQL Editor, torne-se admin (troque o e-mail):
   `insert into public.app_admins(user_id,email) select id,email from auth.users where email='SEU-EMAIL';`
5. Project Settings → API: copie **Project URL** e a chave **anon public**
   (nunca a service_role no site).

## Variáveis na Vercel
Settings → Environment Variables (Production e Preview), depois Redeploy:
- `VITE_SUPABASE_URL` = Project URL
- `VITE_SUPABASE_ANON_KEY` = chave anon public

Local: copie `.env.example` para `.env` e preencha. Rodar: `npm install && npm run dev`.
Publicar: commit no GitHub → a Vercel republica sozinha.

## Como entregar um livro vendido
1. Cliente paga no **checkout da loja via Asaas** (Pix, cartão em até 12x sem juros ou boleto) → pedido fica **pago** pelo webhook ou marque como **pago** no `/admin`.
2. Aba **Acessos** → e-mail do cliente + livro, coleção ou catálogo completo → **Liberar acesso**.
3. Avise o cliente: entrar em `/minha-biblioteca` com aquele e-mail e tocar no link que chega.
4. Revogar: aba Acessos → **Revogar** (o livro some da biblioteca dele na hora).

## Conteúdo completo dos livros (importante)
Os 838 capítulos antigos + 280 novos (1.118 no total, após rodar os SQL privados) dos 51 livros foram carregados na tabela `book_chapters`; sem acesso
liberado o leitor usa demonstração. Para atualizar o texto, altere `book_chapters` —
pelo SQL Editor, importação CSV no Table Editor ou script com a chave service_role
**fora do site**. O RLS só entrega capítulo para quem tem acesso liberado àquele livro.
Não coloque PDF em pasta pública nem no GitHub: PDF público = link compartilhável.
Se um dia usar arquivos, use bucket **privado** do Supabase Storage com URL assinada curta.

Limites honestos: bloqueio de cópia e marca d'água dificultam, não impedem foto da tela.
A proteção real é: sem arquivo, acesso por e-mail, revogação imediata e conteúdo no banco.

## Checklist de lançamento
Ver seção final de `LEIA-ME-VERCEL.txt`: criar admin, rodar os SQL privados
de capítulos (fora do GitHub), liberar catálogo de teste para
eliweltonoliver1995@gmail.com, testar magic link, fluxo
pedido → pago → liberar acesso, domínio, Asaas e links Amazon.


## Pagamentos: Asaas (Pix com 5% off, cartão em até 12x sem juros ou boleto)

Checkout próprio da loja (`/checkout`), pagamento 100% Asaas por trás —
o cliente nunca sai do site. No checkout ele escolhe Pix (5% de desconto
calculado no servidor: livro de R$ 29,90 sai por R$ 28,41; proporcional
nos demais), cartão (parcelado sem juros para o cliente, até 12x com
parcela mínima de R$ 5,00) ou boleto. Preço riscado ("de") foi removido
da exibição até haver comprovação de preço anterior praticado. Páginas
legais: `/privacidade` e `/termos` (versão aprovada pelo dono e
publicada em 29/12/2026). Domínio oficial: https://loja-de-livros-digitais.pages.dev
(Cloudflare) e https://loja-de-livros-digitais.vercel.app (Vercel);
endereços antigos ficam como reserva na transição. Cron único na
Cloudflare (lembretes + reconciliação de pedidos Asaas em
`POST /api/orders/reconcile`, Bearer CRON_SECRET).
- Front: **Comprar** → `/checkout?plan=<oferta>` (livro, coleção,
  catálogo ou carrinho) → `POST /api/asaas/create`.
- Servidor (`api/asaas/`, lógica da loja em `api/_loja-lib.js`): valida
  oferta/livro e preço em centavos a partir do catálogo (livro avulso
  2990, coleções 13990–29990, catálogo completo 69700) — o navegador
  nunca manda preço. Cria cliente e cobrança no Asaas
  (`POST /payments`; parcelado com `installmentCount` + `totalValue`).
  Chave `ASAAS_API_KEY` só no servidor, nunca no navegador.
- Webhook `POST /api/public/asaas-webhook` (token `ASAAS_WEBHOOK_TOKEN`)
  é quem libera: só `PAYMENT_CONFIRMED`/`PAYMENT_RECEIVED` marca o
  pedido como pago e libera o acesso automaticamente (livro, coleção,
  catálogo ou um acesso por livro do carrinho), de forma idempotente
  (`payment_events`). Estorno/chargeback cancela e desativa acessos.
  Se o valor confirmado divergir do pedido, marca pago, **não** libera
  e sinaliza revisão manual no `/admin`; o botão manual continua reserva.
- Pedido no Supabase: `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` são
  **obrigatórias** para vender. Sem a service_role no servidor, o checkout
  **não cria o pedido e devolve erro 503 — ninguém compra**. Com as duas
  variáveis, o servidor grava o pedido como `aguardando_pagamento`,
  marca `pago` e cria os acessos na confirmação. O botão manual do
  `/admin` é reserva para pedido já registrado, não substitui a
  service_role. Migration do checkout:
  `supabase/migrations/20261224_asaas_checkout.sql`.

### O que falta para vender de verdade
1. Conta Asaas com chave de API (`ASAAS_API_KEY`) e token de webhook
   (`ASAAS_WEBHOOK_TOKEN`) nas variáveis do servidor (Vercel e
   Cloudflare Pages), mais `ASAAS_ENV=production` — só no servidor,
   nunca com prefixo `VITE_`, nunca no GitHub/chat.
2. Webhook no painel do Asaas apontando para
   `https://<domínio>/api/public/asaas-webhook` com o mesmo token.
3. Aplicar a migration `20261224_asaas_checkout.sql` no Supabase da loja.
4. Redeploy e teste de compra real de R$ 29,90 (Pix, cartão parcelado e
   boleto), conferindo webhook, pedido no `/admin` e liberação na
   Minha Biblioteca.
Sem as chaves do Asaas, o checkout mostra aviso honesto (503) e oferece WhatsApp.

## Painel de gestão (/admin)
Dashboard, BI Executivo (período 7/30/90/tudo, KPIs, receita por dia/semana em barras/linha, vendas por coleção/oferta/livro, funil, top clientes, status, insights, CSV e imprimir/PDF) e abas
Livros (criar/editar), Ofertas/Preços, Pedidos (status/pago/liberar acesso),
Clientes/Acessos (liberar/revogar), Leads/Quiz, Relatórios/CSV e Configurações
(WhatsApp, aviso e texto do topo).
Com Supabase conectado e usuário em `app_admins`, salva no banco e a loja lê
livros/ofertas/configurações de lá. Sem Supabase configurado, o /admin não abre (aviso de configuração).
Para livro novo acima do Vol. 31 e para as configurações valerem para todos,
rode o `supabase/schema.sql` atualizado no SQL Editor (libera id > 0 e cria
`store_settings`). Preço do checkout Asaas lê o Supabase quando
`SUPABASE_SERVICE_ROLE_KEY` está na Vercel; sem ela vale o catálogo do código.

# Fluxo de publicação — Cloudflare testa, Vercel só recebe aprovado

Regra do Eliwelton (18/12/2026): a Vercel tem limite diário de deploys e a
Cloudflare não. Então **testar é na Cloudflare** e a **Vercel só recebe
versão aprovada**. A versão atual (nome/logo/cores novos) já está aprovada;
daqui em diante, Vercel só com aprovação explícita de release.

## Como fica cada lugar

| Lugar | Para quê | Quando atualiza |
| --- | --- | --- |
| GitHub `Eliwelton95/loja-de-livros-digitais` | código oficial (sem capítulos privados) | a cada commit |
| Cloudflare Pages `loja-de-livros-digitais.pages.dev` | **visualizar/testar** cada commit e branch (preview) + produção da branch principal aprovada | automático a cada commit |
| Vercel `loja-de-livros-digitais.vercel.app` | **produção aprovada** | só branch `release` ou deploy manual aprovado |

No código, o `vercel.json` já está com
`git.deploymentEnabled: { "*": false, "release": true }` — ou seja, commit
comum **não** gasta deploy da Vercel; só a branch `release` publica lá.

## Passo a passo de cada mudança

1. **Commit** na branch de trabalho (ou `main`): `git add . && git commit -m "..." && git push`
2. **Cloudflare gera o preview** automaticamente (link de preview por
   branch/commit no painel Workers & Pages → loja-de-livros-digitais →
   Deployments). Abra no **celular e no PC**: home, página do livro,
   carrinho, Minha Biblioteca, admin.
3. **Eliwelton aprova** (ou pede ajuste e volta ao passo 1 — preview novo
   na Cloudflare, sem gastar Vercel).
4. **Release aprovada**: atualizar a branch `release` com a versão aprovada
   e enviar: `git checkout release && git merge main && git push origin release`
   (ou criar tag `vX.Y.Z` marcando a versão). Só aí a **Vercel publica** e a
   produção da Cloudflare acompanha a branch principal aprovada.
5. **Conferir depois de publicar**: abrir os dois domínios novos no celular
   e no PC, testar busca, carrinho, checkout Asaas até gerar Pix/cartão/boleto
   (sem pagar, salvo compra de teste aprovada) e login da biblioteca.

## Como voltar atrás (rollback)

- **Cloudflare:** Workers & Pages → loja-de-livros-digitais → Deployments →
  escolher o deploy anterior bom → **Rollback** (ou "Promote to production").
- **Vercel:** projeto loja-de-livros-digitais → Deployments → deploy
  anterior bom → **⋯ → Promote to Production** (instantâneo, sem novo build).
- **Código:** `git revert <commit>` na branch e push — nunca apagar
  histórico com `push --force` na `main`/`release`.

## O que NUNCA fazer

- ❌ **Nunca subir `supabase/private-chapters/`** (conteúdo completo dos
  livros) para o GitHub — o `.gitignore` já bloqueia; confira com
  `git status` antes de commitar.
- ❌ Não gastar deploy da Vercel com teste: nada de commit direto na
  `release` sem aprovação do Eliwelton.
- ❌ Não colar senha/chave/token em commit, chat ou arquivo do repo.
  Segredo só no painel (Cloudflare Secrets / Vercel Environment Variables).
- ❌ Não rodar SQL no banco vivo sem backup e aprovação.

## Ajustes nas contas (configurar uma vez, via navegador)

**Vercel (projeto novo loja-de-livros-digitais):**
- Production Branch = `release` (Settings → Git).
- Auto-deploy de commits comuns desligado (o `vercel.json` já faz; conferir
  em Settings → Git → Ignored Build Step / deploymentEnabled).
- Variáveis de ambiente de Production iguais às do projeto antigo
  (só nomes no relatório; valores colados pelo dono nos painéis).

**Cloudflare Pages (projeto novo loja-de-livros-digitais):**
- Production branch = `main`; **Preview deployments ligados** para as
  outras branches/commits (Settings → Builds & deployments).
- Variáveis `VITE_*` em Production e Preview; segredos como Secret.
- Worker de cron `loja-de-livros-digitais-cron` publicado com o mesmo
  `CRON_SECRET` (lembretes + reconciliação, 9h Recife).

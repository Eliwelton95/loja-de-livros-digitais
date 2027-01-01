# Versionamento — LOJA DE LIVROS DIGITAIS

A versão da loja vive numa fonte única: `src/version.js` (`APP_VERSION`),
sincronizada com o campo `version` do `package.json`. O teste
`src/version.test.mjs` falha se os dois divergirem ou se faltar a entrada
da versão atual no histórico (`CHANGELOG`, no mesmo arquivo).

## Como subir a versão

Toda publicação sobe a versão:

- **Correção** (bug, texto, ajuste visual): sobe o último número.
  Ex.: 2.1.0 → 2.1.1.
- **Recurso novo** (tela, função ou melhoria que o cliente percebe):
  sobe o número do meio e zera o último. Ex.: 2.1.1 → 2.2.0.
- **Mudança grande** (quebra de comportamento, troca de fluxo principal):
  sobe o primeiro número e zera os outros. Ex.: 2.2.0 → 3.0.0.

## Regras

1. Entrada no histórico é obrigatória: versão, data, tipo e itens em
   português simples dizendo o que mudou para o cliente.
2. Nunca republicar código diferente com a mesma versão. Mudou o código
   publicado, mudou a versão.
3. Atualizar `src/version.js` e `package.json` juntos, no mesmo commit.
4. O cache do service worker é versionado a cada build
   (`vite.config.js` troca `__BUILD_VERSION__` em `public/sw.js`):
   deploy novo instala o service worker novo, apaga os caches da versão
   anterior e nunca serve a loja velha presa no aparelho.
5. O aviso "Atualizado para a versão X" aparece uma única vez por
   aparelho (confirmação gravada em `localStorage`, chave
   `loja-versao-vista`). Primeira visita não mostra aviso. Ele nunca
   aparece dentro do leitor nem no meio do pagamento.
6. Cada pedido novo registra a versão da loja no campo `notes` do
   pedido (`loja vX.Y.Z`), junto do método de pagamento. A versão da
   loja é separada da edição de cada livro.
7. `GET /api/public/health` expõe `{ ok, version, version_date }` sem
   nenhum segredo, para conferir qual versão está no ar em cada endereço.

## Primeira versão controlada

A loja já estava no ar e vendendo com `package.json` em 2.0.0 escondida.
O controle completo entrou como recurso novo sobre essa base, por isso a
primeira versão controlada é **2.1.0** (01/01/2027). Entregas anteriores
estão no histórico como "Antes do controle", resumidas a partir do Git,
sem número inventado.

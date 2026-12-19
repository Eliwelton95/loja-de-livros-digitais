-- =====================================================================
-- PROPOSTO — NÃO EXECUTADO. Aguardando aprovação do Eliwelton.
-- Renomeia textos no banco vivo: AppFácil -> LOJA DE LIVROS DIGITAIS
-- (decisão dele em 2026-12-18: mudar em tudo, inclusive nos livros).
-- Só UPDATEs com replace encadeado, dentro de transação, com backup
-- das tabelas afetadas antes. Rode primeiro os SELECTs de contagem,
-- confira, e só então rode a transação. Para reverter, restaure das
-- tabelas *_backup_20261218 ou rode os UPDATEs inversos comentados
-- no fim (atenção: o inverso de "AppFácil" solto é ambíguo).
-- =====================================================================

-- 1) Conferência ANTES (somente leitura)
select 'books' as tabela, count(*) from public.books
  where title || coalesce(description,'') || collection_name like '%AppFácil%'
union all
select 'offers', count(*) from public.offers where title like '%AppFácil%'
union all
select 'book_chapters', count(*) from public.book_chapters
  where title like '%AppFácil%' or body like '%AppFácil%'
union all
select 'store_settings', count(*) from public.store_settings
  where value::text like '%AppFácil%';

-- 2) Transação de renomeação (rodar só após aprovação)
begin;

create table if not exists public.books_backup_20261218 as table public.books;
create table if not exists public.offers_backup_20261218 as table public.offers;
create table if not exists public.book_chapters_backup_20261218 as table public.book_chapters;
create table if not exists public.store_settings_backup_20261218 as table public.store_settings;

-- Ordem importa: nome completo, depois série, depois solto.
update public.books set
  title = replace(replace(replace(title,
    'AppFácil Livros','LOJA DE LIVROS DIGITAIS'),
    'Série AppFácil','Série LOJA DE LIVROS DIGITAIS'),
    'AppFácil','LOJA DE LIVROS DIGITAIS'),
  collection_name = replace(replace(replace(collection_name,
    'AppFácil Livros','LOJA DE LIVROS DIGITAIS'),
    'Série AppFácil','Série LOJA DE LIVROS DIGITAIS'),
    'AppFácil','LOJA DE LIVROS DIGITAIS'),
  description = replace(replace(replace(coalesce(description,''),
    'AppFácil Livros','LOJA DE LIVROS DIGITAIS'),
    'Série AppFácil','Série LOJA DE LIVROS DIGITAIS'),
    'AppFácil','LOJA DE LIVROS DIGITAIS')
where title like '%AppFácil%' or collection_name like '%AppFácil%'
   or coalesce(description,'') like '%AppFácil%';

update public.offers set
  title = replace(replace(replace(title,
    'AppFácil Livros','LOJA DE LIVROS DIGITAIS'),
    'Série AppFácil','Série LOJA DE LIVROS DIGITAIS'),
    'AppFácil','LOJA DE LIVROS DIGITAIS')
where title like '%AppFácil%';

update public.book_chapters set
  title = replace(replace(replace(title,
    'AppFácil Livros','LOJA DE LIVROS DIGITAIS'),
    'Série AppFácil','Série LOJA DE LIVROS DIGITAIS'),
    'AppFácil','LOJA DE LIVROS DIGITAIS'),
  body = replace(replace(replace(replace(body,
    'AppFácil Livros','LOJA DE LIVROS DIGITAIS'),
    'SÉRIE APPFÁCIL','SÉRIE LOJA DE LIVROS DIGITAIS'),
    'Série AppFácil','Série LOJA DE LIVROS DIGITAIS'),
    'AppFácil','LOJA DE LIVROS DIGITAIS')
where title like '%AppFácil%' or body like '%AppFácil%';

update public.store_settings set
  value = replace(replace(replace(value::text,
    'AppFácil Livros','LOJA DE LIVROS DIGITAIS'),
    'Série AppFácil','Série LOJA DE LIVROS DIGITAIS'),
    'AppFácil','LOJA DE LIVROS DIGITAIS')::jsonb
where value::text like '%AppFácil%';

-- Conferência DEPOIS (deve voltar 0 em tudo)
select 'books' as tabela, count(*) from public.books
  where title || coalesce(description,'') || collection_name like '%AppFácil%'
union all
select 'offers', count(*) from public.offers where title like '%AppFácil%'
union all
select 'book_chapters', count(*) from public.book_chapters
  where title like '%AppFácil%' or body like '%AppFácil%'
union all
select 'store_settings', count(*) from public.store_settings
  where value::text like '%AppFácil%';

commit;
-- Se algo parecer errado ANTES do commit, rode: rollback;

-- 3) Reversão (se necessário, depois do commit): restaurar dos backups
-- begin;
-- delete from public.books; insert into public.books select * from public.books_backup_20261218;
-- delete from public.offers; insert into public.offers select * from public.offers_backup_20261218;
-- delete from public.book_chapters; insert into public.book_chapters select * from public.book_chapters_backup_20261218;
-- delete from public.store_settings; insert into public.store_settings select * from public.store_settings_backup_20261218;
-- commit;

-- =====================================================================
-- 4) Ajustes da auditoria (M1/A6) — PROPOSTO, rodar só após aprovação.
--    Sem DROP de tabela; só recria policies públicas com limite de
--    tamanho e limpa preço riscado até haver comprovação (A6).
-- =====================================================================
begin;
drop policy if exists leads_public_insert on public.leads;
create policy leads_public_insert on public.leads for insert with check(
  consent=true and length(name)<=120 and coalesce(length(email),0)<=160
  and coalesce(length(whatsapp),0)<=30 and coalesce(length(collection),0)<=60
  and coalesce(length(source),0)<=60);
drop policy if exists quiz_public_insert on public.quiz_responses;
create policy quiz_public_insert on public.quiz_responses for insert with check(
  length(answers::text)<=4000 and length(trail::text)<=4000
  and coalesce(length(recommended_collection),0)<=60);
drop policy if exists clicks_public_insert on public.clicks;
create policy clicks_public_insert on public.clicks for insert with check(
  length(event)<=60 and coalesce(length(source),0)<=60
  and coalesce(length(collection),0)<=60);
drop policy if exists chat_messages_public_insert on public.chat_messages;
create policy chat_messages_public_insert on public.chat_messages for insert with check(
  role in('user','bot','system') and source='chatbot'
  and length(message)<=1200 and length(metadata::text)<=2000);
-- A6: sem comprovação de preço anterior, compare_at não é exibido.
-- (O backup offers_backup_20261218 acima guarda os valores antigos.)
update public.offers set compare_at = null where compare_at is not null;
commit;

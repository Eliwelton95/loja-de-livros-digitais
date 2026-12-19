-- Avaliações REAIS de leitores (rodar no Supabase quando for ativar).
create table if not exists public.book_reviews(
  id uuid primary key default gen_random_uuid(),
  book_id int not null, name text not null check(length(trim(name))>=2),
  stars int not null check(stars between 1 and 5),
  comment text check(coalesce(length(comment),0)<=600),
  approved boolean not null default false,
  created_at timestamptz not null default now());
alter table public.book_reviews enable row level security;
drop policy if exists reviews_public_read on public.book_reviews;
create policy reviews_public_read on public.book_reviews for select using(approved=true);
drop policy if exists reviews_public_insert on public.book_reviews;
create policy reviews_public_insert on public.book_reviews for insert
  with check(approved=false and length(name)<=80 and coalesce(length(comment),0)<=600);

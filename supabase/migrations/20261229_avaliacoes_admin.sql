-- Auditoria 2026-12-29: admin precisa enxergar/aprovar avaliações pendentes.
-- Aplicar no Supabase de produção (não executado automaticamente).
drop policy if exists book_reviews_admin_all on public.book_reviews;
create policy book_reviews_admin_all on public.book_reviews
  for all using (public.is_admin()) with check (public.is_admin());

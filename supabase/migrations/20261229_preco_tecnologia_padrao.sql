-- Padrão de preço do dono (2026-12-29): todas as coleções seguem o mesmo
-- padrão por livro e o mesmo Pix com 5% off. Tecnologia (7 livros) sai de
-- R$ 119,90 para R$ 139,90 (R$ 19,99/livro; Pix R$ 132,91), igual a
-- Gestão e Desenvolvimento. Fé (20) e catálogo (51) mantêm desconto por
-- volume já aprovado. O código já cobra o valor novo mesmo sem esta
-- migration; ela só alinha a tabela offers para o painel não divergir.
update public.offers
   set price = 139.90, compare_at = 209.30, active = true
 where id = 'colecao-tecnologia';

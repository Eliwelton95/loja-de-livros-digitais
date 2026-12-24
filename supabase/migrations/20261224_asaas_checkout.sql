-- Checkout próprio via Asaas (2026-12-24). Não executar sem revisão:
-- aplicar no Supabase do projeto da loja antes de ligar o checkout.
alter table public.orders add column if not exists provider text;
alter table public.orders add column if not exists provider_customer_id text;
alter table public.orders add column if not exists provider_payment_id text;
alter table public.orders add column if not exists cpf_cnpj text;
alter table public.orders add column if not exists book_ids int[];
alter table public.profiles add column if not exists cpf_cnpj text;

create table if not exists public.payment_events(
  id text primary key, -- asaas:<evento>:<payment_id> (idempotência)
  provider text not null default 'asaas',
  event text not null,
  payment_id text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now());
alter table public.payment_events enable row level security;
-- Sem policies públicas: só service_role (servidor) acessa.
create index if not exists orders_provider_payment_idx on public.orders(provider_payment_id);

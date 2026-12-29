create table if not exists fichas_pedido (
  lead_id bigint primary key references leads(id) on delete cascade,
  user_id uuid not null default auth.uid(),
  dados jsonb not null,
  updated_at timestamptz not null default now()
);
alter table fichas_pedido enable row level security;
create policy fichas_pedido_dono on fichas_pedido for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

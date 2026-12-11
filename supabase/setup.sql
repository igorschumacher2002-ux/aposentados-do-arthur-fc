-- Banco do Aposentados do Arthur F.C
-- Rode este arquivo inteiro no Supabase: SQL Editor → New query → colar → Run.
-- ANTES de rodar, troque a senha do clube na linha marcada abaixo.

create schema if not exists privado;
revoke all on schema privado from public, anon, authenticated;

create table if not exists privado.config (senha text not null);
delete from privado.config;
insert into privado.config (senha) values ('TROQUE-ESTA-SENHA');  -- ← senha do clube (troque só no SQL Editor, não aqui)

-- Confere a senha enviada pelo app no cabeçalho x-clube.
create or replace function public.clube_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from privado.config
    where senha = coalesce(current_setting('request.headers', true)::json ->> 'x-clube', '')
  );
$$;
revoke all on function public.clube_ok() from public;
grant execute on function public.clube_ok() to anon, authenticated;

-- Cada jogador, lançamento, pagamento, sorteio etc. é uma linha.
create sequence if not exists public.itens_rev_seq;
create table if not exists public.itens (
  chave text primary key,
  dados jsonb,
  apagado boolean not null default false,
  rev bigint not null default nextval('public.itens_rev_seq'),
  atualizado_em timestamptz not null default now()
);
create index if not exists itens_rev_idx on public.itens (rev);

create or replace function public.itens_rev() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.rev := nextval('public.itens_rev_seq');
  new.atualizado_em := now();
  return new;
end $$;
drop trigger if exists itens_rev on public.itens;
create trigger itens_rev before insert or update on public.itens
  for each row execute function public.itens_rev();

-- Só quem manda a senha certa lê ou grava.
alter table public.itens enable row level security;
drop policy if exists clube_le on public.itens;
drop policy if exists clube_insere on public.itens;
drop policy if exists clube_altera on public.itens;
create policy clube_le on public.itens for select to anon, authenticated using (public.clube_ok());
create policy clube_insere on public.itens for insert to anon, authenticated with check (public.clube_ok());
create policy clube_altera on public.itens for update to anon, authenticated using (public.clube_ok()) with check (public.clube_ok());

revoke all on public.itens from anon, authenticated;
grant select, insert, update on public.itens to anon, authenticated;
grant usage on sequence public.itens_rev_seq to anon, authenticated;

-- Para trocar a senha do clube depois:
--   update privado.config set senha = 'NOVA-SENHA';

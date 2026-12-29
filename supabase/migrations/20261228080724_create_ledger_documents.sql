create schema ledger_private;
revoke all on schema ledger_private from public, anon, authenticated;
grant usage on schema ledger_private to authenticated;

create table ledger_private.ledger_owners (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table ledger_private.ledger_owners enable row level security;
revoke all on ledger_private.ledger_owners from public, anon, authenticated;
grant select on ledger_private.ledger_owners to authenticated;

create policy "Users can check their own membership"
  on ledger_private.ledger_owners for select to authenticated
  using (user_id = (select auth.uid()));

create function public.ledger_has_access()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1 from ledger_private.ledger_owners
    where user_id = (select auth.uid())
  );
$$;
revoke all on function public.ledger_has_access() from public, anon, authenticated;
grant execute on function public.ledger_has_access() to authenticated;

create table public.ledger_documents (
  owner_id uuid primary key references auth.users (id) on delete cascade default auth.uid(),
  revision integer not null default 1 check (revision > 0),
  document jsonb not null,
  constraint valid_ledger_document check (
    (jsonb_typeof(document) = 'object'
      and jsonb_typeof(document -> 'projects') = 'array'
      and octet_length(document::text) <= 4194304) is true
  )
);

alter table public.ledger_documents enable row level security;
revoke all on public.ledger_documents from public, anon, authenticated;
grant select, insert on public.ledger_documents to authenticated;
grant update (revision, document) on public.ledger_documents to authenticated;

create policy "Ledger owners can read their document"
  on public.ledger_documents for select to authenticated
  using (owner_id = (select auth.uid()) and (select public.ledger_has_access()));

create policy "Ledger owners can insert their document"
  on public.ledger_documents for insert to authenticated
  with check (owner_id = (select auth.uid()) and (select public.ledger_has_access()));

create policy "Ledger owners can update their document"
  on public.ledger_documents for update to authenticated
  using (owner_id = (select auth.uid()) and (select public.ledger_has_access()))
  with check (owner_id = (select auth.uid()) and (select public.ledger_has_access()));

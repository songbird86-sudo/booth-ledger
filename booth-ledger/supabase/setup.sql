-- Booth ledger: Supabase setup
-- Paste the whole file into Supabase > SQL Editor > New query, then Run.
-- Safe to run again later (it skips or replaces what already exists).

-- 1. Tester allowlist ---------------------------------------------------
-- Only emails in this table can create an account. Add testers in
-- Table Editor > allowed_emails, or with the insert at the bottom of this file.
create table if not exists public.allowed_emails (
  email     text primary key,
  note      text,
  added_at  timestamptz not null default now()
);
alter table public.allowed_emails enable row level security;
-- No policies on purpose: the app can't read or change this list. Only you, from the dashboard.
revoke all on public.allowed_emails from anon, authenticated;

-- True when the signed-in user's email is still on the list.
-- Taking someone off the list cuts off their access to data right away.
create or replace function public.is_tester()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.allowed_emails a
    where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke all on function public.is_tester() from public, anon;
grant execute on function public.is_tester() to authenticated;

-- Blocks signups from emails that aren't on the list.
create or replace function public.check_tester_signup()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.allowed_emails a where lower(a.email) = lower(new.email)
  ) then
    raise exception 'not_on_tester_list';
  end if;
  return new;
end;
$$;
drop trigger if exists check_tester_signup on auth.users;
create trigger check_tester_signup
  before insert on auth.users
  for each row execute function public.check_tester_signup();

-- 2. Stores ---------------------------------------------------------------
create table if not exists public.stores (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 80),
  short_name   text not null default '',
  booth        text not null default '',
  prefix       text not null default '',
  rent         numeric(10,2) not null default 0 check (rent >= 0),
  commission   numeric(5,2)  not null default 0 check (commission between 0 and 100),
  prints_tags  boolean not null default true,
  created_at   timestamptz not null default now()
);
create index if not exists stores_user_idx on public.stores(user_id);

-- 3. Items ----------------------------------------------------------------
create table if not exists public.items (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  store_id     uuid not null references public.stores(id) on delete restrict,
  item_no      integer not null,
  item_code    text not null,
  description  text not null default '',
  category     text not null default 'Vintage',
  qty          integer not null default 1 check (qty >= 1),
  tag_type     text not null default 'sticker' check (tag_type in ('sticker','hang')),
  cost         numeric(10,2),
  floor        numeric(10,2),
  price        numeric(10,2) not null default 0,
  spot         text not null default '',
  notes        text not null default '',
  needs_tag    boolean not null default true,
  status       text not null default 'stock' check (status in ('stock','sold','missing','pulled')),
  sold_price   numeric(10,2),
  sold_date    date,
  sales        jsonb not null default '[]'::jsonb,
  last_seen    bigint not null default 0,
  photo_path   text,
  added        date not null default current_date,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (user_id, item_no)
);
create index if not exists items_user_idx  on public.items(user_id);
create index if not exists items_store_idx on public.items(store_id);

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = ''
as $$ begin new.updated_at = now(); return new; end; $$;
drop trigger if exists items_touch on public.items;
create trigger items_touch before update on public.items
  for each row execute function public.touch_updated_at();

-- 4. Expenses -------------------------------------------------------------
create table if not exists public.expenses (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date         date not null default current_date,
  description  text not null check (char_length(description) between 1 and 120),
  category     text not null default 'Other',
  amount       numeric(10,2) not null check (amount >= 0),
  created_at   timestamptz not null default now()
);
create index if not exists expenses_user_idx on public.expenses(user_id);

-- 5. Per-vendor settings: item number counter and booth check -------------
create table if not exists public.vendor_state (
  user_id           uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  next_item_no      integer not null default 1,
  audit_active      boolean not null default false,
  audit_started_at  bigint  not null default 0
);

-- Hands out the next item number for the signed-in vendor.
-- Never reuses a number, even after deletes or imports.
create or replace function public.next_item_no()
returns integer
language plpgsql security invoker set search_path = ''
as $$
declare m integer; n integer;
begin
  select coalesce(max(item_no), 0) + 1 into m
    from public.items where user_id = auth.uid();
  insert into public.vendor_state (user_id, next_item_no)
    values (auth.uid(), m + 1)
  on conflict (user_id) do update
    set next_item_no = greatest(public.vendor_state.next_item_no, m) + 1
  returning next_item_no - 1 into n;
  return n;
end;
$$;
revoke all on function public.next_item_no() from public, anon;
grant execute on function public.next_item_no() to authenticated;

-- 6. Row level security: every vendor sees only their own rows -------------
alter table public.stores       enable row level security;
alter table public.items        enable row level security;
alter table public.expenses     enable row level security;
alter table public.vendor_state enable row level security;

drop policy if exists "own stores" on public.stores;
create policy "own stores" on public.stores for all to authenticated
  using      (user_id = (select auth.uid()) and (select public.is_tester()))
  with check (user_id = (select auth.uid()) and (select public.is_tester()));

drop policy if exists "own items" on public.items;
create policy "own items" on public.items for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_tester()))
  with check (
    user_id = (select auth.uid()) and (select public.is_tester())
    and exists (select 1 from public.stores s where s.id = store_id and s.user_id = (select auth.uid()))
  );

drop policy if exists "own expenses" on public.expenses;
create policy "own expenses" on public.expenses for all to authenticated
  using      (user_id = (select auth.uid()) and (select public.is_tester()))
  with check (user_id = (select auth.uid()) and (select public.is_tester()));

drop policy if exists "own state" on public.vendor_state;
create policy "own state" on public.vendor_state for all to authenticated
  using      (user_id = (select auth.uid()) and (select public.is_tester()))
  with check (user_id = (select auth.uid()) and (select public.is_tester()));

-- Signed-in users get table access (RLS above still limits them to their rows).
-- Logged-out visitors get nothing.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.stores, public.items, public.expenses, public.vendor_state to authenticated;
revoke all on public.stores, public.items, public.expenses, public.vendor_state from anon;

-- 7. Photo storage ---------------------------------------------------------
-- Private bucket. Each vendor's photos live in a folder named with their user id.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "photos read own"   on storage.objects;
drop policy if exists "photos add own"    on storage.objects;
drop policy if exists "photos change own" on storage.objects;
drop policy if exists "photos remove own" on storage.objects;

create policy "photos read own" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.is_tester()));
create policy "photos add own" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.is_tester()));
create policy "photos change own" on storage.objects for update to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.is_tester()));
create policy "photos remove own" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.is_tester()));

-- 8. Your first tester: you -------------------------------------------------
-- Change the email, then run just these lines (or add rows in Table Editor).
-- insert into public.allowed_emails (email, note) values
--   ('you@example.com', 'Melissa'),
--   ('tester1@example.com', 'Booth 12 at Rusty Bucket')
-- on conflict (email) do nothing;

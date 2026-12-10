-- OPSIONAL. Arsitektur saat ini: Supabase = Auth login saja; data = Excel via GAS.
-- File ini hanya relevan jika nanti Anda ingin menyimpan transaksi di Postgres juga.
-- Untuk login Google + whitelist email di App.vue, tabel transaksi TIDAK wajib.

create extension if not exists "pgcrypto";

create table if not exists public.transaksi (
  id uuid primary key default gen_random_uuid(),
  tanggal timestamptz not null default now(),
  nama text not null,
  harga numeric not null check (harga >= 0),
  kategori text not null,
  user_email text not null,
  created_at timestamptz not null default now()
);

create index if not exists transaksi_tanggal_idx on public.transaksi (tanggal desc);
create index if not exists transaksi_user_email_idx on public.transaksi (user_email);

alter table public.transaksi enable row level security;

-- Whitelist keluarga (samakan dengan VITE_ALLOWED_EMAILS)
create or replace function public.is_family_member()
returns boolean
language sql
stable
as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) in (
    'afdhalluthfibinsarbaini@gmail.com'
    -- ,'email.istri@gmail.com'
  );
$$;

drop policy if exists "family_select" on public.transaksi;
drop policy if exists "family_insert" on public.transaksi;
drop policy if exists "family_update" on public.transaksi;
drop policy if exists "family_delete" on public.transaksi;

create policy "family_select" on public.transaksi
  for select to authenticated
  using (public.is_family_member());

create policy "family_insert" on public.transaksi
  for insert to authenticated
  with check (
    public.is_family_member()
    and lower(user_email) = lower(auth.jwt() ->> 'email')
  );

create policy "family_update" on public.transaksi
  for update to authenticated
  using (public.is_family_member())
  with check (public.is_family_member());

create policy "family_delete" on public.transaksi
  for delete to authenticated
  using (public.is_family_member());

-- Realtime: Dashboard → Database → Publications → supabase_realtime → centang tabel transaksi
-- atau jalankan:
-- alter publication supabase_realtime add table public.transaksi;

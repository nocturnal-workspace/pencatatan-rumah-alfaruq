-- Penasehat Anggaran Keluarga + Sinking Fund.
-- Jalankan di Supabase SQL Editor SETELAH supabase/schema.sql
-- (fungsi public.is_family_member harus sudah ada).

create extension if not exists "pgcrypto";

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

create table if not exists public.target_tahunan (
  id uuid primary key default gen_random_uuid(),
  nama_pos text not null,
  estimasi_biaya numeric not null check (estimasi_biaya >= 0),
  bulan_jatuh_tempo text not null check (bulan_jatuh_tempo ~ '^\d{4}-\d{2}$'),
  status text not null default 'berjalan' check (status in ('berjalan', 'lunas')),
  user_email text not null,
  created_at timestamptz not null default now()
);

create index if not exists target_tahunan_status_idx
  on public.target_tahunan (status, bulan_jatuh_tempo);

create table if not exists public.riwayat_analisis (
  id uuid primary key default gen_random_uuid(),
  periode text not null check (periode ~ '^\d{4}-\d{2}$'),
  pendapatan numeric not null default 0,
  target_fokus text not null,
  target_nominal numeric not null default 0,
  target_tenggat_bulan int not null check (target_tenggat_bulan >= 1),
  catatan_khusus text,
  payload_agregat jsonb not null default '{}'::jsonb,
  laporan_lengkap jsonb not null default '{}'::jsonb,
  memori_ringkas text not null default '',
  user_email text,
  created_at timestamptz not null default now()
);

create index if not exists riwayat_analisis_periode_idx
  on public.riwayat_analisis (periode desc, created_at desc);

alter table public.target_tahunan enable row level security;
alter table public.riwayat_analisis enable row level security;

drop policy if exists "family_target_select" on public.target_tahunan;
drop policy if exists "family_target_insert" on public.target_tahunan;
drop policy if exists "family_target_update" on public.target_tahunan;
drop policy if exists "family_target_delete" on public.target_tahunan;

create policy "family_target_select" on public.target_tahunan
  for select to authenticated
  using (public.is_family_member());

create policy "family_target_insert" on public.target_tahunan
  for insert to authenticated
  with check (
    public.is_family_member()
    and lower(user_email) = lower(auth.jwt() ->> 'email')
  );

create policy "family_target_update" on public.target_tahunan
  for update to authenticated
  using (public.is_family_member())
  with check (public.is_family_member());

create policy "family_target_delete" on public.target_tahunan
  for delete to authenticated
  using (public.is_family_member());

drop policy if exists "family_analisis_select" on public.riwayat_analisis;
drop policy if exists "family_analisis_insert" on public.riwayat_analisis;

create policy "family_analisis_select" on public.riwayat_analisis
  for select to authenticated
  using (public.is_family_member());

create policy "family_analisis_insert" on public.riwayat_analisis
  for insert to authenticated
  with check (public.is_family_member());

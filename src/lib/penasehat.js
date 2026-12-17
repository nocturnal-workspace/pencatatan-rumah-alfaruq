import { supabase } from './supabase';

export async function ambilTargetTahunan() {
  const { data, error } = await supabase
    .from('target_tahunan')
    .select('*')
    .order('bulan_jatuh_tempo', { ascending: true })
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  return data || [];
}

export async function simpanTargetTahunan(row, userEmail) {
  const payload = {
    nama_pos: String(row.nama_pos || '').trim(),
    estimasi_biaya: Math.round(Number(row.estimasi_biaya) || 0),
    bulan_jatuh_tempo: String(row.bulan_jatuh_tempo || '').slice(0, 7),
    status: row.status === 'lunas' ? 'lunas' : 'berjalan',
  };

  if (!payload.nama_pos || payload.estimasi_biaya < 0 || !/^\d{4}-\d{2}$/.test(payload.bulan_jatuh_tempo)) {
    throw new Error('Nama pos, estimasi biaya, dan bulan jatuh tempo wajib diisi.');
  }

  if (row.id) {
    const { data, error } = await supabase
      .from('target_tahunan')
      .update(payload)
      .eq('id', row.id)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  const { data, error } = await supabase
    .from('target_tahunan')
    .insert({ ...payload, user_email: userEmail })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function tandaiTargetLunas(id) {
  const { data, error } = await supabase
    .from('target_tahunan')
    .update({ status: 'lunas' })
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function hapusTargetTahunan(id) {
  const { error } = await supabase.from('target_tahunan').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function ambilMemoriTerbaru() {
  const { data, error } = await supabase
    .from('riwayat_analisis')
    .select('memori_ringkas, periode, created_at')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data?.memori_ringkas || '';
}

export async function ambilRiwayatAnalisis() {
  const { data, error } = await supabase
    .from('riwayat_analisis')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(24);
  if (error) throw new Error(error.message);
  return data || [];
}

export async function simpanRiwayatAnalisis(row) {
  const { data, error } = await supabase
    .from('riwayat_analisis')
    .insert(row)
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data;
}

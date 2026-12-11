import { supabase } from './supabase';
import { gasNotifyPasangan } from './gas';
import { bacaPengaturan, labelBulanId } from './pengaturan';

export async function mintaIzinNotifikasiBrowser() {
  if (!('Notification' in window)) {
    throw new Error('Browser tidak mendukung notifikasi.');
  }
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') {
    throw new Error('Izin notifikasi ditolak. Aktifkan di pengaturan browser/HP.');
  }
  return Notification.requestPermission();
}

export async function tampilkanNotifikasiLokal({ title, body, tag }) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return false;

  const reg = await navigator.serviceWorker?.getRegistration?.();
  if (reg?.active) {
    reg.active.postMessage({
      type: 'SHOW_NOTIFICATION',
      title,
      body,
      tag: tag || 'catat-partner',
    });
    return true;
  }

  // Fallback tanpa SW
  // eslint-disable-next-line no-new
  new Notification(title, { body, tag: tag || 'catat-partner' });
  return true;
}

/**
 * Setelah pencatatan berhasil: email pasangan via GAS + event Realtime Supabase.
 */
export async function beritahuPasanganSetelahCatat({
  userEmail,
  bulanYm,
  jumlahItem,
  totalNominal,
  contohNama,
}) {
  const set = bacaPengaturan();
  if (!set.notifikasiPasangan) return { skipped: true };

  const toEmail = set.emailPasangan;
  if (!toEmail) {
    return { skipped: true, reason: 'email pasangan belum diisi di Pengaturan' };
  }

  const bulanLabel = labelBulanId(bulanYm);
  const dari = set.labelSaya || 'Pasangan';
  const judul = `${dari} telah memasukkan catatan pengeluaran`;
  const isi =
    `${dari} baru saja mencatat ${jumlahItem} pengeluaran di bulan ${bulanLabel}` +
    (totalNominal != null ? ` (total ± Rp ${Number(totalNominal).toLocaleString('id-ID')})` : '') +
    (contohNama ? `. Contoh: ${contohNama}` : '') +
    '.';

  const hasil = { email: null, realtime: null };

  try {
    hasil.email = await gasNotifyPasangan({
      toEmail,
      fromEmail: userEmail,
      fromLabel: dari,
      subject: judul,
      body: isi,
      bulan: bulanLabel,
      jumlah: jumlahItem,
      total: totalNominal,
    });
  } catch (err) {
    hasil.email = { error: err.message };
  }

  try {
    const { error } = await supabase.from('partner_notifications').insert({
      from_email: (userEmail || '').toLowerCase(),
      to_email: toEmail.toLowerCase(),
      title: judul,
      body: isi,
      bulan: bulanYm || null,
    });
    if (error) throw error;
    hasil.realtime = { ok: true };
  } catch (err) {
    // Tabel belum dibuat / RLS — jangan gagalkan simpan Excel
    hasil.realtime = { error: err.message || String(err) };
  }

  return hasil;
}

export function dengarkanNotifikasiPasangan(emailSaya, onEvent) {
  if (!emailSaya) return () => {};

  const channel = supabase
    .channel(`partner-notif-${emailSaya}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'partner_notifications',
        filter: `to_email=eq.${emailSaya.toLowerCase()}`,
      },
      (payload) => {
        onEvent?.(payload.new);
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

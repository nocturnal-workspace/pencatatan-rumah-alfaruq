<script setup>
import { ref, onMounted, onUnmounted, watch, nextTick } from 'vue';
import { supabase } from './lib/supabase';
import { gasTersedia, gasAmbilLaporan, gasHapusBaris } from './lib/gas';
import {
  ambilFileDariBagikan,
  urlPunyaShareTarget,
  shareTargetMetaDariUrl,
  bersihkanQueryShareTarget,
} from './lib/shareTarget';
import { bacaPengaturan } from './lib/pengaturan';
import {
  dengarkanNotifikasiPasangan,
  tampilkanNotifikasiLokal,
} from './lib/partnerNotify';
import InputTransaksi from './components/InputTransaksi.vue';
import LaporanBulanan from './components/LaporanBulanan.vue';
import Pengaturan from './components/Pengaturan.vue';

const user = ref(null);
const sedangCekSesi = ref(true);
const daftarTransaksi = ref([]);
const sedangMuatData = ref(false);
const pesanError = ref('');
const pesanInfo = ref('');
const namaSheet = ref('');
const bulanDipilih = ref(new Date().toISOString().slice(0, 7)); // YYYY-MM

const modalHapus = ref(null); // { id, nama } | null
const sedangHapus = ref(false);
const modalAksesDitolak = ref(false);
const emailDitolak = ref('');
const modalPengaturan = ref(false);
const inputRef = ref(null);
const toastPasangan = ref(null);
const overlayBagikan = ref(false);
const overlayBagikanTeks = ref('Memproses bukti dari Bagikan…');
let sedangProsesShare = false;

const EMAIL_DIIZINKAN = (import.meta.env.VITE_ALLOWED_EMAILS || '')
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

const FALLBACK_EMAILS = ['email.suami@gmail.com', 'email.istri@gmail.com'];
const whitelist = EMAIL_DIIZINKAN.length ? EMAIL_DIIZINKAN : FALLBACK_EMAILS;

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabaseSiap = Boolean(
  supabaseUrl
  && /^https:\/\//i.test(supabaseUrl)
  && !/invalid\.supabase\.co|localhost|127\.0\.0\.1/i.test(supabaseUrl)
);

let authSubscription = null;
let stopDengarNotif = null;
let toastTimer = null;

onMounted(async () => {
  // Langsung tampilkan overlay jika dibuka dari gestur Bagikan
  if (urlPunyaShareTarget()) {
    overlayBagikan.value = true;
    overlayBagikanTeks.value = 'Menerima bukti dari Bagikan…';
  }

  if (!supabaseSiap) {
    pesanError.value =
      'Konfigurasi Supabase belum masuk build Pages. Isi GitHub Actions secret VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY, lalu Re-run workflow Deploy.';
    sedangCekSesi.value = false;
    overlayBagikan.value = false;
    return;
  }

  const { data } = await supabase.auth.getSession();
  await cekUser(data.session?.user);
  sedangCekSesi.value = false;

  const { data: authData } = supabase.auth.onAuthStateChange((_event, session) => {
    cekUser(session?.user);
  });
  authSubscription = authData.subscription;
});

onUnmounted(() => {
  authSubscription?.unsubscribe();
  stopDengarNotif?.();
  if (toastTimer) clearTimeout(toastTimer);
});

watch(bulanDipilih, () => {
  if (user.value) ambilData();
});

async function cekUser(currentUser) {
  stopDengarNotif?.();
  stopDengarNotif = null;

  if (!currentUser) {
    user.value = null;
    daftarTransaksi.value = [];
    namaSheet.value = '';
    return;
  }

  const email = (currentUser.email || '').toLowerCase();
  if (!whitelist.includes(email)) {
    emailDitolak.value = currentUser.email || email;
    modalAksesDitolak.value = true;
    await supabase.auth.signOut();
    user.value = null;
    daftarTransaksi.value = [];
    namaSheet.value = '';
    return;
  }

  modalAksesDitolak.value = false;
  emailDitolak.value = '';
  user.value = currentUser;
  await ambilData();
  pasangPendengarNotif(email);
  await nextTick();
  await prosesShareTargetJikaAda();
}

function pasangPendengarNotif(email) {
  stopDengarNotif = dengarkanNotifikasiPasangan(email, async (row) => {
    const set = bacaPengaturan();
    toastPasangan.value = {
      title: row.title || 'Catatan dari pasangan',
      body: row.body || '',
    };
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastPasangan.value = null;
    }, 8000);

    if (set.notifikasiBrowser) {
      await tampilkanNotifikasiLokal({
        title: row.title || 'Catatan dari pasangan',
        body: row.body || '',
        tag: `partner-${row.id || Date.now()}`,
      });
    }
  });
}

async function tungguInputRef(maxMs = 4000) {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    if (inputRef.value?.prosesFileDariBagikan) return inputRef.value;
    await nextTick();
    await new Promise((r) => setTimeout(r, 100));
  }
  return inputRef.value;
}

async function prosesShareTargetJikaAda() {
  if (sedangProsesShare) return;
  const meta = shareTargetMetaDariUrl();
  const dariQuery = meta.aktif;

  if (!user.value) {
    if (dariQuery) {
      overlayBagikan.value = false;
      pesanInfo.value =
        'Login dulu — bukti dari Bagikan masih menunggu dan akan diproses otomatis setelah masuk.';
    }
    return;
  }

  // Selalu cek IndexedDB (bisa tanpa query jika launch_handler focus-existing)
  sedangProsesShare = true;
  overlayBagikan.value = true;
  overlayBagikanTeks.value = 'Menerima bukti dari Bagikan…';

  let paket = null;
  try {
    paket = await ambilFileDariBagikan({ retries: dariQuery ? 16 : 3, delayMs: 200 });
  } catch (err) {
    paket = null;
    pesanError.value = 'Gagal membaca bukti Bagikan: ' + (err.message || err);
  }

  bersihkanQueryShareTarget();

  if (!paket) {
    overlayBagikan.value = false;
    sedangProsesShare = false;
    if (dariQuery) {
      pesanError.value =
        'Bukti Bagikan tidak tertangkap. Tutup app Catat sepenuhnya, buka sekali dari ikon (agar service worker update), lalu Bagikan ulang sebagai gambar/file (bukan tautan).';
    }
    return;
  }

  if (paket.error && !paket.files?.length) {
    overlayBagikan.value = false;
    sedangProsesShare = false;
    pesanError.value =
      paket.error ||
      'Bagikan tidak berisi gambar/PDF. Pilih “Gambar” / file struk, bukan hanya tautan.';
    return;
  }

  if (!paket.files?.length) {
    overlayBagikan.value = false;
    sedangProsesShare = false;
    if (dariQuery || meta.adaErrorHint) {
      pesanError.value =
        'Tidak ada file dari Bagikan. Pastikan membagikan foto/PDF struk (bukan teks saja).';
    }
    return;
  }

  overlayBagikanTeks.value = `Memproses ${paket.files.length} bukti…`;
  try {
    const input = await tungguInputRef();
    if (!input?.prosesFileDariBagikan) {
      throw new Error('Form input belum siap. Coba Bagikan ulang.');
    }
    await input.prosesFileDariBagikan(paket.files);
    overlayBagikanTeks.value = 'Selesai — cek antrian di bawah.';
    pesanInfo.value = `${paket.files.length} bukti dari Bagikan sudah diproses.`;
    setTimeout(() => {
      overlayBagikan.value = false;
      if (pesanInfo.value.includes('Bagikan sudah diproses')) pesanInfo.value = '';
    }, 900);
  } catch (err) {
    overlayBagikan.value = false;
    pesanError.value = err.message || 'Gagal memproses Bagikan.';
  } finally {
    sedangProsesShare = false;
  }
}

async function loginGoogle() {
  pesanError.value = '';
  modalAksesDitolak.value = false;
  if (!supabaseSiap) {
    pesanError.value =
      'VITE_SUPABASE_URL kosong di build. Set secret di repo → Actions secrets, lalu deploy ulang.';
    return;
  }

  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin + window.location.pathname,
    },
  });
  if (error) pesanError.value = error.message;
}

async function logout() {
  stopDengarNotif?.();
  stopDengarNotif = null;
  await supabase.auth.signOut();
  user.value = null;
  daftarTransaksi.value = [];
  namaSheet.value = '';
}

async function ambilData() {
  if (!user.value) return;

  if (!gasTersedia()) {
    pesanError.value =
      'VITE_GAS_API_URL belum diisi. Data pengeluaran ada di Excel — GAS bridge wajib.';
    daftarTransaksi.value = [];
    return;
  }

  sedangMuatData.value = true;
  pesanError.value = '';

  try {
    const data = await gasAmbilLaporan(bulanDipilih.value);
    namaSheet.value = data.bulan || '';
    daftarTransaksi.value = data.items || [];
  } catch (err) {
    pesanError.value = 'Gagal memuat Excel: ' + err.message;
    daftarTransaksi.value = [];
  } finally {
    sedangMuatData.value = false;
  }
}

function mintaHapusTransaksi(row) {
  if (!row?.id) return;
  modalHapus.value = { id: row.id, nama: row.nama || 'transaksi ini' };
}

function tutupModalHapus() {
  if (sedangHapus.value) return;
  modalHapus.value = null;
}

async function konfirmasiHapus() {
  if (!modalHapus.value?.id) return;
  sedangHapus.value = true;
  pesanError.value = '';
  try {
    await gasHapusBaris(bulanDipilih.value, modalHapus.value.id);
    modalHapus.value = null;
    await ambilData();
  } catch (err) {
    pesanError.value = 'Gagal menghapus: ' + err.message;
  } finally {
    sedangHapus.value = false;
  }
}

function tutupModalAkses() {
  modalAksesDitolak.value = false;
}
</script>

<template>
  <main class="container">
    <div v-if="overlayBagikan" class="share-overlay" role="status" aria-live="polite">
      <div class="share-overlay-card">
        <span class="scan-spinner" aria-hidden="true"></span>
        <strong>{{ overlayBagikanTeks }}</strong>
        <p>Tidak perlu upload ulang — bukti sedang dikirim ke Catat.</p>
      </div>
    </div>

    <div v-if="sedangCekSesi" class="login-box">
      <p>Memeriksa sesi…</p>
    </div>

    <div v-else-if="!user" class="login-box">
      <h2>Catatan Keuangan Keluarga</h2>
      <p class="hint">Login Google hanya untuk Anda & pasangan (Supabase Auth). Data tetap di Excel.</p>
      <button @click="loginGoogle">Masuk dengan Google</button>
      <p v-if="pesanError" class="error-text">{{ pesanError }}</p>
      <p v-if="pesanInfo" class="ok-text">{{ pesanInfo }}</p>
    </div>

    <div v-else>
      <header class="app-header">
        <div class="app-header-user">
          <span class="app-header-label">Halo</span>
          <strong class="app-header-email" :title="user.email">{{ user.email }}</strong>
          <span v-if="namaSheet" class="app-header-sheet">{{ namaSheet }}</span>
        </div>
        <div class="app-header-tools">
          <input type="month" v-model="bulanDipilih" aria-label="Pilih bulan" />
          <button type="button" class="btn-ghost" @click="modalPengaturan = true">
            Pengaturan
          </button>
          <button type="button" class="btn-ghost" @click="logout">Keluar</button>
        </div>
      </header>
      <p v-if="pesanError" class="error-text banner">{{ pesanError }}</p>
      <p v-if="pesanInfo" class="ok-text banner">{{ pesanInfo }}</p>

      <div v-if="toastPasangan" class="partner-toast" role="status">
        <strong>{{ toastPasangan.title }}</strong>
        <p>{{ toastPasangan.body }}</p>
      </div>

      <InputTransaksi
        ref="inputRef"
        :userEmail="user.email"
        :bulanDipilih="bulanDipilih"
        @tersimpan="ambilData"
      />
      <LaporanBulanan
        :transaksi="daftarTransaksi"
        :loading="sedangMuatData"
        @hapus="mintaHapusTransaksi"
      />
    </div>

    <Pengaturan
      :open="modalPengaturan"
      :userEmail="user?.email || ''"
      :whitelist="whitelist"
      @close="modalPengaturan = false"
    />

    <!-- Modal: akses ditolak -->
    <div
      v-if="modalAksesDitolak"
      class="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-akses-title"
      @click.self="tutupModalAkses"
    >
      <div class="modal-card">
        <h3 id="modal-akses-title">Akses ditolak</h3>
        <p class="modal-body">
          Aplikasi ini hanya untuk pemilik aplikasi ini.
        </p>
        <p v-if="emailDitolak" class="modal-meta">Akun: {{ emailDitolak }}</p>
        <div class="modal-actions">
          <button type="button" class="btn-confirm" @click="tutupModalAkses">Mengerti</button>
        </div>
      </div>
    </div>

    <!-- Modal: konfirmasi hapus -->
    <div
      v-if="modalHapus"
      class="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-hapus-title"
      @click.self="tutupModalHapus"
    >
      <div class="modal-card">
        <h3 id="modal-hapus-title">Hapus transaksi?</h3>
        <p class="modal-body">
          Hapus <strong>“{{ modalHapus.nama }}”</strong> dari Excel?
        </p>
        <div class="modal-actions">
          <button type="button" class="btn-ghost" :disabled="sedangHapus" @click="tutupModalHapus">
            Batal
          </button>
          <button type="button" class="btn-danger" :disabled="sedangHapus" @click="konfirmasiHapus">
            {{ sedangHapus ? 'Menghapus…' : 'Ya, hapus' }}
          </button>
        </div>
      </div>
    </div>
  </main>
</template>

<script setup>
import { ref, onMounted, onUnmounted, watch } from 'vue';
import { supabase } from './lib/supabase';
import { gasTersedia, gasAmbilLaporan, gasHapusBaris, gasUbahBaris } from './lib/gas';
import { tangkapModeKilat, lepaskanModeKilat, bersihkanQueryBagikan } from './lib/shareTarget';
import { bacaPengaturan } from './lib/pengaturan';
import {
  dengarkanNotifikasiPasangan,
  tampilkanNotifikasiLokal,
} from './lib/partnerNotify';
import InputTransaksi from './components/InputTransaksi.vue';
import LaporanBulanan from './components/LaporanBulanan.vue';
import TargetTahunan from './components/TargetTahunan.vue';
import PenasehatAnggaran from './components/PenasehatAnggaran.vue';
import EstimasiGajian from './components/EstimasiGajian.vue';
import Pengaturan from './components/Pengaturan.vue';
import { KATEGORI } from './utils/parser';

const user = ref(null);
const sedangCekSesi = ref(true);
const daftarTransaksi = ref([]);
const daftarTargetTahunan = ref([]);
const sedangMuatData = ref(false);
const pesanError = ref('');
const pesanInfo = ref('');
const namaSheet = ref('');
const bulanDipilih = ref(new Date().toISOString().slice(0, 7)); // YYYY-MM

const modalHapus = ref(null); // { id, nama } | null
const sedangHapus = ref(false);
const modalUbah = ref(null); // { id, nama, harga, kategori } | null
const sedangUbah = ref(false);
const barisSedangSimpan = ref(new Set());
const barisBaruDiubah = ref(null);
let timerHighlight = null;
const modalAksesDitolak = ref(false);
const emailDitolak = ref('');
const modalPengaturan = ref(false);
const toastPasangan = ref(null);

const modeKilat = tangkapModeKilat();
const quickClose = ref(modeKilat.aktif);
const quickCloseGagal = ref(false);
const quickCloseTeks = modeKilat.error
  ? 'Bukti tidak tertangkap — kembali ke aplikasi sebelumnya...'
  : '✅ Struk Masuk Antrian — Kembali ke aplikasi sebelumnya...';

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

function tutupModeKilat() {
  lepaskanModeKilat();
  window.close();
  window.setTimeout(() => {
    window.history.back();
  }, 200);
  window.setTimeout(() => {
    if (quickClose.value && document.visibilityState === 'visible') {
      quickCloseGagal.value = true;
    }
  }, 1200);
}

function lanjutkanKeAplikasi() {
  lepaskanModeKilat();
  const url = new URL(window.location.href);
  url.searchParams.delete('quick_close');
  url.searchParams.delete('share-error');
  window.location.replace(url.pathname + url.search + url.hash);
}

onMounted(async () => {
  if (quickClose.value) {
    window.setTimeout(tutupModeKilat, 800);
    return;
  }

  bersihkanQueryBagikan();

  if (!supabaseSiap) {
    pesanError.value =
      'Konfigurasi Supabase belum masuk build Pages. Isi GitHub Actions secret VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY, lalu Re-run workflow Deploy.';
    sedangCekSesi.value = false;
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
  if (timerHighlight) clearTimeout(timerHighlight);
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

function mintaUbahTransaksi(row) {
  if (!row?.id) return;
  modalUbah.value = {
    id: row.id,
    nama: row.nama || '',
    harga: Number(row.harga) || 0,
    kategori: row.kategori && KATEGORI[row.kategori] ? row.kategori : '',
  };
}

function tutupModalUbah() {
  if (sedangUbah.value) return;
  modalUbah.value = null;
}

function simpanUbah() {
  const form = modalUbah.value;
  if (!form?.id) return;
  const nama = String(form.nama || '').trim();
  const harga = Math.round(Number(form.harga));
  if (!nama || !(harga > 0) || !form.kategori) {
    pesanError.value = 'Nama, nominal, dan kategori wajib diisi.';
    return;
  }

  const rowId = form.id;
  const bulanSaatSimpan = bulanDipilih.value;
  const idx = daftarTransaksi.value.findIndex((r) => r.id === rowId);
  const lama = idx !== -1 ? { ...daftarTransaksi.value[idx] } : null;

  // Tidak ada perubahan — langsung tutup tanpa panggil GAS
  if (
    lama &&
    lama.nama === nama &&
    Number(lama.harga) === harga &&
    lama.kategori === form.kategori
  ) {
    modalUbah.value = null;
    return;
  }

  // Optimistic update: langsung tutup modal & ubah baris di layar
  modalUbah.value = null;
  pesanError.value = '';
  if (idx !== -1) {
    daftarTransaksi.value[idx] = {
      ...daftarTransaksi.value[idx],
      nama,
      harga,
      kategori: form.kategori,
    };
  }

  const nextSet = new Set(barisSedangSimpan.value);
  nextSet.add(rowId);
  barisSedangSimpan.value = nextSet;

  gasUbahBaris(bulanSaatSimpan, rowId, {
    nama,
    harga,
    kategori: form.kategori,
  })
    .then(() => {
      if (bulanDipilih.value === bulanSaatSimpan) {
        barisBaruDiubah.value = rowId;
        clearTimeout(timerHighlight);
        timerHighlight = setTimeout(() => {
          barisBaruDiubah.value = null;
        }, 1500);
      }
    })
    .catch((err) => {
      // Rollback baris jika gagal simpan ke Excel
      if (lama && bulanDipilih.value === bulanSaatSimpan) {
        const curIdx = daftarTransaksi.value.findIndex((r) => r.id === rowId);
        if (curIdx !== -1) {
          daftarTransaksi.value[curIdx] = lama;
        }
      }
      pesanError.value = 'Gagal mengubah: ' + err.message;
    })
    .finally(() => {
      const done = new Set(barisSedangSimpan.value);
      done.delete(rowId);
      barisSedangSimpan.value = done;
    });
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
  const deletedId = modalHapus.value.id;
  sedangHapus.value = true;
  pesanError.value = '';
  try {
    await gasHapusBaris(bulanDipilih.value, deletedId);
    daftarTransaksi.value = daftarTransaksi.value
      .filter((r) => r.id !== deletedId)
      .map((r) => (r.id && r.id > deletedId ? { ...r, id: r.id - 1 } : r));
    modalHapus.value = null;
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
  <main v-if="quickClose" class="quick-close" role="status" aria-live="polite">
    <div class="quick-close-card">
      <strong>{{ quickCloseTeks }}</strong>
      <p v-if="quickCloseGagal">
        Layar ini tidak tertutup otomatis. Tutup jendela ini untuk kembali ke aplikasi sebelumnya.
      </p>
      <button v-if="quickCloseGagal" type="button" class="quick-close-btn" @click="lanjutkanKeAplikasi">
        Buka Catat
      </button>
    </div>
  </main>

  <main v-else class="container">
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
        :userEmail="user.email"
        :bulanDipilih="bulanDipilih"
        @tersimpan="ambilData"
      />
      <LaporanBulanan
        :transaksi="daftarTransaksi"
        :loading="sedangMuatData"
        :bulan="bulanDipilih"
        :highlightId="barisBaruDiubah"
        :savingIds="barisSedangSimpan"
        @ubah="mintaUbahTransaksi"
        @hapus="mintaHapusTransaksi"
      />
      <TargetTahunan
        :userEmail="user.email"
        :bulan="bulanDipilih"
        @berubah="daftarTargetTahunan = $event"
      />
      <PenasehatAnggaran
        :transaksi="daftarTransaksi"
        :bulan="bulanDipilih"
        :userEmail="user.email"
        :targetTahunan="daftarTargetTahunan"
      />
      <EstimasiGajian :bulan="bulanDipilih" />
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

    <!-- Modal: ubah transaksi -->
    <div
      v-if="modalUbah"
      class="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-ubah-title"
      @click.self="tutupModalUbah"
    >
      <div class="modal-card">
        <h3 id="modal-ubah-title">Ubah transaksi</h3>
        <div class="modal-fields">
          <label>
            <span>Nama</span>
            <input v-model="modalUbah.nama" type="text" :disabled="sedangUbah" />
          </label>
          <label>
            <span>Nominal</span>
            <input v-model.number="modalUbah.harga" type="number" min="1" :disabled="sedangUbah" />
          </label>
          <label>
            <span>Kategori</span>
            <select v-model="modalUbah.kategori" :disabled="sedangUbah">
              <option disabled value="">Pilih kategori</option>
              <option v-for="kat in Object.keys(KATEGORI)" :key="kat" :value="kat">
                {{ kat }}
              </option>
            </select>
          </label>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn-ghost" :disabled="sedangUbah" @click="tutupModalUbah">
            Batal
          </button>
          <button type="button" class="btn-confirm" :disabled="sedangUbah" @click="simpanUbah">
            {{ sedangUbah ? 'Menyimpan…' : 'Simpan' }}
          </button>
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

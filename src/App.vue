<script setup>
import { ref, onMounted, onUnmounted, watch } from 'vue';
import { supabase } from './lib/supabase';
import { gasTersedia, gasAmbilLaporan, gasHapusBaris } from './lib/gas';
import InputTransaksi from './components/InputTransaksi.vue';
import LaporanBulanan from './components/LaporanBulanan.vue';

const user = ref(null);
const sedangCekSesi = ref(true);
const daftarTransaksi = ref([]);
const sedangMuatData = ref(false);
const pesanError = ref('');
const namaSheet = ref('');
const bulanDipilih = ref(new Date().toISOString().slice(0, 7)); // YYYY-MM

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

onMounted(async () => {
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
});

watch(bulanDipilih, () => {
  if (user.value) ambilData();
});

async function cekUser(currentUser) {
  if (!currentUser) {
    user.value = null;
    daftarTransaksi.value = [];
    namaSheet.value = '';
    return;
  }

  const email = (currentUser.email || '').toLowerCase();
  if (!whitelist.includes(email)) {
    alert('Maaf, aplikasi ini khusus pribadi.');
    await supabase.auth.signOut();
    user.value = null;
    return;
  }

  user.value = currentUser;
  await ambilData();
}

async function loginGoogle() {
  pesanError.value = '';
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

async function hapusTransaksi(row) {
  if (!row?.id) return;
  if (!confirm(`Hapus "${row.nama}" dari Excel?`)) return;

  try {
    await gasHapusBaris(bulanDipilih.value, row.id);
    await ambilData();
  } catch (err) {
    pesanError.value = 'Gagal menghapus: ' + err.message;
  }
}
</script>

<template>
  <main class="container">
    <div v-if="sedangCekSesi" class="login-box">
      <p>Memeriksa sesi…</p>
    </div>

    <div v-else-if="!user" class="login-box">
      <h2>Catatan Keuangan Keluarga</h2>
      <p class="hint">Login Google hanya untuk Anda & pasangan (Supabase Auth). Data tetap di Excel.</p>
      <button @click="loginGoogle">Masuk dengan Google</button>
      <p v-if="pesanError" class="error-text">{{ pesanError }}</p>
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
          <button type="button" class="btn-ghost" @click="logout">Keluar</button>
        </div>
      </header>
      <p v-if="pesanError" class="error-text banner">{{ pesanError }}</p>

      <InputTransaksi :userEmail="user.email" @tersimpan="ambilData" />
      <LaporanBulanan
        :transaksi="daftarTransaksi"
        :loading="sedangMuatData"
        @hapus="hapusTransaksi"
      />
    </div>
  </main>
</template>

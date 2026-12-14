<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import {
  bacaPengaturan,
  simpanPengaturan,
  tebakPeranDariEmail,
  emailPasanganDariWhitelist,
} from '../lib/pengaturan';
import { mintaIzinNotifikasiBrowser } from '../lib/partnerNotify';

const props = defineProps({
  open: { type: Boolean, default: false },
  userEmail: { type: String, default: '' },
  whitelist: { type: Array, default: () => [] },
});

const emit = defineEmits(['close', 'saved']);

const form = ref(bacaPengaturan());
const pesan = ref('');
const error = ref('');
const bisaInstall = ref(false);
const sudahTerpasang = ref(false);
let deferredPrompt = null;

const labelPeran = computed(() => {
  if (form.value.peran === 'suami') return 'Suami';
  if (form.value.peran === 'istri') return 'Istri';
  return form.value.labelSaya || '—';
});

function syncDariEmail() {
  const tebak = tebakPeranDariEmail(props.userEmail, props.whitelist);
  const pasangan = emailPasanganDariWhitelist(props.userEmail, props.whitelist);
  const cur = bacaPengaturan();
  form.value = {
    ...cur,
    peran: cur.peran || tebak.peran,
    labelSaya: cur.labelSaya || tebak.labelSaya,
    labelPasangan: cur.labelPasangan || tebak.labelPasangan,
    emailPasangan: cur.emailPasangan || pasangan,
  };
}

function cekInstallStatus() {
  const standalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;
  sudahTerpasang.value = Boolean(standalone);
}

function onBeforeInstall(e) {
  e.preventDefault();
  deferredPrompt = e;
  bisaInstall.value = true;
}

onMounted(() => {
  syncDariEmail();
  cekInstallStatus();
  window.addEventListener('beforeinstallprompt', onBeforeInstall);
  window.addEventListener('appinstalled', () => {
    sudahTerpasang.value = true;
    bisaInstall.value = false;
    deferredPrompt = null;
    pesan.value = 'Aplikasi terpasang. Gestur Bagikan dari bank bisa pakai Catat.';
  });
});

onUnmounted(() => {
  window.removeEventListener('beforeinstallprompt', onBeforeInstall);
});

watch(
  () => props.open,
  (v) => {
    if (v) {
      syncDariEmail();
      pesan.value = '';
      error.value = '';
      cekInstallStatus();
    }
  }
);

watch(
  () => form.value.peran,
  (peran) => {
    if (peran === 'suami') {
      form.value.labelSaya = 'Suami';
      form.value.labelPasangan = 'Istri';
    } else if (peran === 'istri') {
      form.value.labelSaya = 'Istri';
      form.value.labelPasangan = 'Suami';
    }
  }
);

function simpan() {
  error.value = '';
  if (form.value.notifikasiPasangan && !form.value.emailPasangan) {
    error.value = 'Isi email pasangan untuk notifikasi, atau matikan notifikasi.';
    return;
  }
  const next = simpanPengaturan({
    peran: form.value.peran,
    labelSaya: form.value.labelSaya,
    labelPasangan: form.value.labelPasangan,
    emailPasangan: (form.value.emailPasangan || '').trim().toLowerCase(),
    notifikasiPasangan: Boolean(form.value.notifikasiPasangan),
    notifikasiBrowser: Boolean(form.value.notifikasiBrowser),
    autoSimpanBagikan: Boolean(form.value.autoSimpanBagikan),
  });
  form.value = next;
  pesan.value = 'Pengaturan disimpan.';
  emit('saved', next);
}

async function aktifkanNotifikasiBrowser() {
  error.value = '';
  try {
    const status = await mintaIzinNotifikasiBrowser();
    if (status !== 'granted') {
      error.value = 'Izin notifikasi belum diberikan.';
      form.value.notifikasiBrowser = false;
      return;
    }
    form.value.notifikasiBrowser = true;
    simpanPengaturan({ notifikasiBrowser: true });
    pesan.value = 'Notifikasi browser aktif. Jika pasangan mencatat, akan muncul di sini.';
  } catch (err) {
    error.value = err.message;
    form.value.notifikasiBrowser = false;
  }
}

async function installPwa() {
  error.value = '';
  if (sudahTerpasang.value) {
    pesan.value = 'Sudah terpasang sebagai aplikasi.';
    return;
  }
  if (!deferredPrompt) {
    error.value =
      'Tombol instal belum tersedia. Di Chrome Android: menu ⋮ → Install app / Add to Home screen. Buka situs lewat HTTPS (GitHub Pages).';
    return;
  }
  deferredPrompt.prompt();
  const choice = await deferredPrompt.userChoice;
  deferredPrompt = null;
  bisaInstall.value = false;
  if (choice.outcome === 'accepted') {
    pesan.value = 'Instalasi dimulai…';
  }
}

function tutup() {
  emit('close');
}
</script>

<template>
  <div
    v-if="open"
    class="modal-overlay"
    role="dialog"
    aria-modal="true"
    aria-labelledby="pengaturan-title"
    @click.self="tutup"
  >
    <div class="modal-card settings-card">
      <h3 id="pengaturan-title">Pengaturan</h3>
      <p class="hint settings-intro">
        Instal PWA untuk gestur <strong>Bagikan</strong> dari app bank, dan atur notifikasi ke pasangan.
      </p>

      <section class="settings-section">
        <h4>Instal aplikasi (PWA)</h4>
        <p class="hint">
          Setelah terpasang, dari bukti transfer di bank pilih
          <em>Bagikan → Catat</em> — langsung masuk antrian scan tanpa download dulu.
        </p>
        <p v-if="sudahTerpasang" class="ok-text">✅ Sudah terpasang di perangkat ini.</p>
        <button
          v-else
          type="button"
          class="btn-confirm"
          @click="installPwa"
        >
          {{ bisaInstall ? 'Instal Catat ke HP' : 'Cara / coba instal PWA' }}
        </button>
      </section>

      <section class="settings-section">
        <h4>Peran & pasangan</h4>
        <label class="settings-field">
          <span>Saya adalah</span>
          <select v-model="form.peran">
            <option value="">Pilih…</option>
            <option value="suami">Suami</option>
            <option value="istri">Istri</option>
          </select>
        </label>
        <label class="settings-field">
          <span>Email pasangan (penerima notifikasi)</span>
          <input
            v-model="form.emailPasangan"
            type="email"
            placeholder="email.pasangan@gmail.com"
            autocomplete="email"
          />
        </label>
        <p class="hint">
          Contoh pesan: “{{ labelPeran || 'Suami' }} telah memasukkan catatan pengeluaran bulan ini”.
        </p>
      </section>

      <section class="settings-section">
        <h4>Notifikasi</h4>
        <label class="settings-check">
          <input v-model="form.notifikasiPasangan" type="checkbox" />
          <span>Kirim email ke pasangan setelah saya mencatat</span>
        </label>
        <label class="settings-check">
          <input
            v-model="form.notifikasiBrowser"
            type="checkbox"
            @change="(e) => e.target.checked && aktifkanNotifikasiBrowser()"
          />
          <span>Tampilkan notifikasi di HP/browser saat pasangan mencatat (app terbuka / terpasang)</span>
        </label>
        <label class="settings-check">
          <input v-model="form.autoSimpanBagikan" type="checkbox" />
          <span>Simpan otomatis bukti yang kategorinya terbaca saat Proses Semua</span>
        </label>
        <p class="hint">
          Email lewat akun Gmail pemilik GAS. Opsional Telegram: set Script Property
          <code>TELEGRAM_CHAT_ID_PASANGAN</code>.
        </p>
      </section>

      <p v-if="pesan" class="ok-text">{{ pesan }}</p>
      <p v-if="error" class="error-text">{{ error }}</p>

      <div class="modal-actions">
        <button type="button" class="btn-ghost" @click="tutup">Tutup</button>
        <button type="button" class="btn-confirm" @click="simpan">Simpan</button>
      </div>
    </div>
  </div>
</template>

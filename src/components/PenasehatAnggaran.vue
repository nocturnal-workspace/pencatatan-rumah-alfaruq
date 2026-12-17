<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { formatRupiah } from '../utils/parser';
import {
  FOKUS_GOAL,
  batasiMemori,
  buatPayloadAnalisis,
} from '../utils/aggregator';
import { gasTersedia, gasAnalisisAnggaran } from '../lib/gas';
import {
  ambilMemoriTerbaru,
  ambilRiwayatAnalisis,
  ambilTargetTahunan,
  simpanRiwayatAnalisis,
} from '../lib/penasehat';

const props = defineProps({
  transaksi: { type: Array, default: () => [] },
  bulan: { type: String, default: '' },
  userEmail: { type: String, required: true },
  targetTahunan: { type: Array, default: () => [] },
});

const pendapatan = ref('');
const fokus = ref('');
const nominal = ref('');
const tenggat = ref('');
const catatan = ref('');
const sedangAnalisis = ref(false);
const sedangSimpan = ref(false);
const pesanError = ref('');
const pesanSukses = ref('');
const payloadTerakhir = ref(null);
const hasil = ref(null);
const riwayat = ref([]);
const riwayatDibuka = ref(null);
const memoriLalu = ref('');

const formLengkap = computed(() =>
  Number(pendapatan.value) > 0
  && Boolean(fokus.value)
  && Number(nominal.value) > 0
  && Number(tenggat.value) >= 1
);

const hasilTampil = computed(() => riwayatDibuka.value?.laporan_lengkap || hasil.value);

function normalisasiHasil(raw) {
  const data = raw && typeof raw === 'object' ? raw : {};
  return {
    skor_kesehatan: Math.max(0, Math.min(100, Math.round(Number(data.skor_kesehatan) || 0))),
    status_rasio: String(data.status_rasio || data.status || '').trim(),
    diagnosa_kebocoran: Array.isArray(data.diagnosa_kebocoran)
      ? data.diagnosa_kebocoran
      : [String(data.diagnosa_kebocoran || '')].filter(Boolean),
    simulasi_pemangkasan: data.simulasi_pemangkasan && typeof data.simulasi_pemangkasan === 'object'
      ? data.simulasi_pemangkasan
      : {},
    rencana_aksi_bulan_depan: Array.isArray(data.rencana_aksi_bulan_depan)
      ? data.rencana_aksi_bulan_depan.slice(0, 3)
      : [],
    memori_ringkas: batasiMemori(data.memori_ringkas || '', 150),
  };
}

async function muatPendukung() {
  try {
    memoriLalu.value = await ambilMemoriTerbaru();
    riwayat.value = await ambilRiwayatAnalisis();
  } catch (err) {
    pesanError.value = err.message;
  }
}

async function generateAnalisis() {
  if (!formLengkap.value) return;
  if (!gasTersedia()) {
    pesanError.value = 'VITE_GAS_API_URL belum diisi. Analisis anggaran memakai GAS/Gemini.';
    return;
  }

  sedangAnalisis.value = true;
  pesanError.value = '';
  pesanSukses.value = '';
  riwayatDibuka.value = null;

  try {
    const target = props.targetTahunan?.length
      ? props.targetTahunan
      : await ambilTargetTahunan();
    const memori = await ambilMemoriTerbaru();
    memoriLalu.value = memori;

    const payload = buatPayloadAnalisis(
      props.transaksi,
      target,
      {
        periode: props.bulan,
        pendapatan: pendapatan.value,
        fokus: fokus.value,
        nominal: nominal.value,
        tenggat_bulan: tenggat.value,
        catatan_khusus: catatan.value,
      },
      memori
    );

    payloadTerakhir.value = payload;
    const respons = await gasAnalisisAnggaran(payload);
    hasil.value = normalisasiHasil(respons.hasil || respons);
  } catch (err) {
    pesanError.value = err.message;
  } finally {
    sedangAnalisis.value = false;
  }
}

async function simpanHasil() {
  if (!hasil.value || !payloadTerakhir.value) return;
  sedangSimpan.value = true;
  pesanError.value = '';
  pesanSukses.value = '';
  try {
    await simpanRiwayatAnalisis({
      periode: props.bulan,
      pendapatan: Number(pendapatan.value) || 0,
      target_fokus: fokus.value,
      target_nominal: Number(nominal.value) || 0,
      target_tenggat_bulan: Math.max(1, Math.round(Number(tenggat.value) || 1)),
      catatan_khusus: catatan.value.trim() || null,
      payload_agregat: payloadTerakhir.value,
      laporan_lengkap: hasil.value,
      memori_ringkas: batasiMemori(hasil.value.memori_ringkas, 150),
      user_email: props.userEmail,
    });
    pesanSukses.value = 'Hasil evaluasi tersimpan.';
    await muatPendukung();
  } catch (err) {
    pesanError.value = err.message;
  } finally {
    sedangSimpan.value = false;
  }
}

function bukaRiwayat(row) {
  riwayatDibuka.value = row;
}

function tutupRiwayat() {
  riwayatDibuka.value = null;
}

function formatWaktu(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}

onMounted(muatPendukung);
watch(() => props.bulan, () => {
  hasil.value = null;
  payloadTerakhir.value = null;
  riwayatDibuka.value = null;
});
</script>

<template>
  <div class="card">
    <h3>Penasehat Anggaran Keluarga</h3>
    <p class="hint">
      Angka dihitung dulu di aplikasi. Gemini hanya menerima ringkasan, target, dan 1 memori bulan sebelumnya.
    </p>

    <div class="penasehat-form">
      <label>
        <span>Pendapatan Bersih Bulan Ini (Rp)</span>
        <input v-model.number="pendapatan" type="number" min="1" />
      </label>
      <label>
        <span>Fokus Goal</span>
        <select v-model="fokus">
          <option disabled value="">Pilih fokus</option>
          <option v-for="item in FOKUS_GOAL" :key="item" :value="item">{{ item }}</option>
        </select>
      </label>
      <label>
        <span>Nominal Target (Rp)</span>
        <input v-model.number="nominal" type="number" min="1" />
      </label>
      <label>
        <span>Tenggat Waktu (bulan)</span>
        <input v-model.number="tenggat" type="number" min="1" />
      </label>
      <label class="penasehat-catatan">
        <span>Catatan Khusus Bulan Ini (opsional)</span>
        <textarea v-model="catatan" rows="2" placeholder="Contoh: servis besar atau biaya mendadak"></textarea>
      </label>
    </div>

    <div class="actions">
      <button type="button" :disabled="!formLengkap || sedangAnalisis" @click="generateAnalisis">
        {{ sedangAnalisis ? 'Menganalisis…' : 'Generate Analisis' }}
      </button>
      <button
        type="button"
        class="btn-confirm"
        :disabled="!hasil || sedangSimpan || Boolean(riwayatDibuka)"
        @click="simpanHasil"
      >
        {{ sedangSimpan ? 'Menyimpan…' : 'Simpan Hasil Evaluasi' }}
      </button>
    </div>

    <p v-if="memoriLalu" class="hint">Memori rolling yang akan dipakai: {{ memoriLalu }}</p>
    <p v-if="pesanError" class="error-text">{{ pesanError }}</p>
    <p v-if="pesanSukses" class="ok-text">{{ pesanSukses }}</p>

    <div v-if="hasilTampil" class="analisis-hasil">
      <div class="ringkasan">
        <div class="ringkasan-item total">
          <span>Skor kesehatan</span>
          <strong>{{ hasilTampil.skor_kesehatan ?? '-' }}/100</strong>
        </div>
        <div class="ringkasan-item">
          <span>Status rasio</span>
          <strong>{{ hasilTampil.status_rasio || '-' }}</strong>
        </div>
      </div>

      <h4>Diagnosa kebocoran</h4>
      <ul>
        <li v-for="(item, idx) in (hasilTampil.diagnosa_kebocoran || [])" :key="'d-' + idx">{{ item }}</li>
      </ul>

      <h4>Simulasi pemangkasan</h4>
      <ul>
        <li v-for="(nilai, kat) in (hasilTampil.simulasi_pemangkasan || {})" :key="kat">
          {{ kat }}: {{ formatRupiah(nilai) }}
        </li>
      </ul>

      <h4>Rencana aksi bulan depan</h4>
      <ol>
        <li v-for="(item, idx) in (hasilTampil.rencana_aksi_bulan_depan || [])" :key="'a-' + idx">{{ item }}</li>
      </ol>

      <h4>Memori ringkas</h4>
      <p>{{ hasilTampil.memori_ringkas || '-' }}</p>

      <button v-if="riwayatDibuka" type="button" class="btn-ghost" @click="tutupRiwayat">
        Kembali ke hasil terbaru
      </button>
    </div>

    <div class="riwayat-analisis">
      <h4>Riwayat evaluasi</h4>
      <div v-if="!riwayat.length" class="empty">Belum ada evaluasi tersimpan.</div>
      <button
        v-for="row in riwayat"
        :key="row.id"
        type="button"
        class="riwayat-item"
        @click="bukaRiwayat(row)"
      >
        <strong>{{ row.periode }} · {{ row.target_fokus }}</strong>
        <span>{{ formatWaktu(row.created_at) }}</span>
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { formatRupiah } from '../utils/parser';
import {
  FOKUS_GOAL,
  batasiMemori,
  buatPayloadAnalisis,
  hitungRingkasanUangAman,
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
const sudahTersimpan = ref(false);
const pesanError = ref('');
const pesanSukses = ref('');
const payloadTerakhir = ref(null);
const hasil = ref(null);
const riwayat = ref([]);
const riwayatDibuka = ref(null);
const memoriLalu = ref('');

function formatRibuan(val) {
  const n = Math.round(Number(val) || 0);
  return n > 0 ? n.toLocaleString('id-ID') : '';
}

function parseRibuan(str) {
  const digits = String(str || '').replace(/\D+/g, '');
  return digits ? Number(digits) : '';
}

function onInputPendapatan(e) {
  const n = parseRibuan(e.target.value);
  pendapatan.value = n;
  e.target.value = formatRibuan(n);
}

function onInputNominal(e) {
  const n = parseRibuan(e.target.value);
  nominal.value = n;
  e.target.value = formatRibuan(n);
}

const formLengkap = computed(() =>
  Number(pendapatan.value) > 0
  && Boolean(fokus.value)
  && Number(nominal.value) > 0
  && Number(tenggat.value) >= 1
);

const hasilTampil = computed(() => riwayatDibuka.value?.laporan_lengkap || hasil.value);

const bolehSimpan = computed(() =>
  Boolean(hasil.value)
  && !sedangSimpan.value
  && !sudahTersimpan.value
  && !riwayatDibuka.value
);

const teksTombolSimpan = computed(() => {
  if (sedangSimpan.value) return 'Menyimpan…';
  if (sudahTersimpan.value && !riwayatDibuka.value) return '✅ Tersimpan';
  return 'Simpan Hasil Evaluasi';
});

const ringkasanUangAman = computed(() => {
  const sumberRiwayat = riwayatDibuka.value?.payload_agregat;
  if (sumberRiwayat && Number(sumberRiwayat.pendapatan) > 0) {
    const pend = Number(sumberRiwayat.pendapatan) || 0;
    const keluar = Number(sumberRiwayat.ringkasan_aktual?.total_keluar) || 0;
    const sisaCashflow = sumberRiwayat.ringkasan_aktual?.sisa_cashflow != null
      ? Number(sumberRiwayat.ringkasan_aktual.sisa_cashflow)
      : (pend - keluar);
    const targetBln = Number(
      sumberRiwayat.kewajiban_bulanan?.target_utama_per_bulan
      ?? sumberRiwayat.target_utama?.kebutuhan_nabung_per_bulan
      ?? 0
    );
    const sinkingBln = Number(
      sumberRiwayat.kewajiban_bulanan?.sinking_fund_per_bulan
      ?? sumberRiwayat.kewajiban_sinking_fund_bulanan
      ?? 0
    );
    const totalKewajiban = targetBln + sinkingBln;
    return {
      pendapatan: pend,
      total_keluar: keluar,
      sisa_cashflow: sisaCashflow,
      target_utama_per_bulan: targetBln,
      sinking_fund_per_bulan: sinkingBln,
      total_kewajiban_bulanan: totalKewajiban,
      sisa_uang_aman: sisaCashflow - totalKewajiban,
    };
  }

  if (!(Number(pendapatan.value) > 0)) return null;
  return hitungRingkasanUangAman(props.transaksi, props.targetTahunan, {
    periode: props.bulan,
    pendapatan: pendapatan.value,
    nominal: nominal.value,
    tenggat_bulan: tenggat.value,
  });
});

const proporsiBar = computed(() => {
  const r = ringkasanUangAman.value;
  if (!r || !(r.pendapatan > 0)) return null;
  const totalBasis = Math.max(
    r.pendapatan,
    r.total_keluar + r.total_kewajiban_bulanan + Math.max(0, r.sisa_uang_aman)
  );
  const pct = (n) => Math.max(0, Math.min(100, Math.round((n / totalBasis) * 1000) / 10));
  return {
    belanja: pct(r.total_keluar),
    kewajiban: pct(r.total_kewajiban_bulanan),
    aman: pct(Math.max(0, r.sisa_uang_aman)),
  };
});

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
  sudahTersimpan.value = false;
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
  if (!bolehSimpan.value || !payloadTerakhir.value) return;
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
    sudahTersimpan.value = true;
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
  sudahTersimpan.value = false;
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
        <input
          :value="formatRibuan(pendapatan)"
          type="text"
          inputmode="numeric"
          placeholder="Contoh: 6.000.000"
          @input="onInputPendapatan"
        />
        <small v-if="Number(pendapatan) > 0" class="input-helper">
          {{ formatRupiah(pendapatan) }}
        </small>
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
        <input
          :value="formatRibuan(nominal)"
          type="text"
          inputmode="numeric"
          placeholder="Contoh: 3.000.000"
          @input="onInputNominal"
        />
        <small v-if="Number(nominal) > 0" class="input-helper">
          {{ formatRupiah(nominal) }}
        </small>
      </label>
      <label>
        <span>Tenggat Waktu (bulan)</span>
        <input v-model.number="tenggat" type="number" min="1" placeholder="Contoh: 6" />
      </label>
      <label class="penasehat-catatan">
        <span>Catatan Khusus Bulan Ini (opsional)</span>
        <textarea v-model="catatan" rows="2" placeholder="Contoh: servis besar atau biaya mendadak"></textarea>
      </label>
    </div>

    <div v-if="ringkasanUangAman" class="uang-aman-box">
      <div class="uang-aman-head">
        <strong>Alokasi Cashflow vs Kewajiban Bulanan</strong>
        <span
          class="uang-aman-badge"
          :class="ringkasanUangAman.sisa_uang_aman >= 0 ? 'positif' : 'negatif'"
        >
          {{
            ringkasanUangAman.sisa_uang_aman >= 0
              ? `Uang aman: ${formatRupiah(ringkasanUangAman.sisa_uang_aman)}`
              : `Defisit kewajiban: ${formatRupiah(Math.abs(ringkasanUangAman.sisa_uang_aman))}`
          }}
        </span>
      </div>

      <div v-if="proporsiBar" class="cashflow-bar" aria-label="Proporsi alokasi pendapatan">
        <div
          v-if="proporsiBar.belanja > 0"
          class="cashflow-seg belanja"
          :style="{ width: proporsiBar.belanja + '%' }"
          :title="`Belanja: ${formatRupiah(ringkasanUangAman.total_keluar)}`"
        ></div>
        <div
          v-if="proporsiBar.kewajiban > 0"
          class="cashflow-seg kewajiban"
          :style="{ width: proporsiBar.kewajiban + '%' }"
          :title="`Kewajiban bulanan: ${formatRupiah(ringkasanUangAman.total_kewajiban_bulanan)}`"
        ></div>
        <div
          v-if="proporsiBar.aman > 0"
          class="cashflow-seg aman"
          :style="{ width: proporsiBar.aman + '%' }"
          :title="`Uang aman: ${formatRupiah(ringkasanUangAman.sisa_uang_aman)}`"
        ></div>
      </div>

      <div class="uang-aman-grid">
        <div class="uang-aman-item">
          <span class="dot belanja"></span>
          <div>
            <small>Belanja · Sisa cashflow</small>
            <strong>
              {{ formatRupiah(ringkasanUangAman.total_keluar) }}
              <span>(surplus {{ formatRupiah(ringkasanUangAman.sisa_cashflow) }})</span>
            </strong>
          </div>
        </div>
        <div class="uang-aman-item">
          <span class="dot kewajiban"></span>
          <div>
            <small>Kewajiban bulanan</small>
            <strong>
              {{ formatRupiah(ringkasanUangAman.total_kewajiban_bulanan) }}
              <span>
                (target {{ formatRupiah(ringkasanUangAman.target_utama_per_bulan) }} + sinking fund {{ formatRupiah(ringkasanUangAman.sinking_fund_per_bulan) }})
              </span>
            </strong>
          </div>
        </div>
        <div class="uang-aman-item">
          <span class="dot aman"></span>
          <div>
            <small>Sisa “uang aman” bebas pakai / tabung</small>
            <strong :class="{ 'text-danger': ringkasanUangAman.sisa_uang_aman < 0 }">
              {{ formatRupiah(ringkasanUangAman.sisa_uang_aman) }}
            </strong>
          </div>
        </div>
      </div>
    </div>

    <div class="actions">
      <button type="button" :disabled="!formLengkap || sedangAnalisis" @click="generateAnalisis">
        {{ sedangAnalisis ? 'Menganalisis…' : 'Generate Analisis' }}
      </button>
      <button
        type="button"
        class="btn-confirm btn-save-eval"
        :class="{ 'is-saved': sudahTersimpan && !riwayatDibuka }"
        :disabled="!bolehSimpan"
        @click="simpanHasil"
      >
        {{ teksTombolSimpan }}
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

<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { formatRupiah } from '../utils/parser';
import { hitungKewajibanSinkingFund } from '../utils/aggregator';
import {
  ambilTargetTahunan,
  hapusTargetTahunan,
  simpanTargetTahunan,
  tandaiTargetLunas,
} from '../lib/penasehat';

const props = defineProps({
  userEmail: { type: String, required: true },
  bulan: { type: String, default: '' },
});

const emit = defineEmits(['berubah']);

const daftar = ref([]);
const loading = ref(false);
const menyimpan = ref(false);
const pesanError = ref('');
const form = ref(kosongForm());

function formatRibuan(val) {
  const n = Math.round(Number(val) || 0);
  return n > 0 ? n.toLocaleString('id-ID') : '';
}

function onInputEstimasi(e) {
  const digits = String(e.target.value || '').replace(/\D+/g, '');
  const n = digits ? Number(digits) : '';
  form.value.estimasi_biaya = n;
  e.target.value = formatRibuan(n);
}

function kosongForm() {
  return {
    id: null,
    nama_pos: '',
    estimasi_biaya: '',
    bulan_jatuh_tempo: props.bulan || new Date().toISOString().slice(0, 7),
    status: 'berjalan',
  };
}

const ringkas = computed(() => hitungKewajibanSinkingFund(daftar.value, props.bulan));

const bebanById = computed(() => {
  const map = {};
  for (const row of ringkas.value.pos) map[row.id] = row;
  return map;
});

async function muat() {
  loading.value = true;
  pesanError.value = '';
  try {
    daftar.value = await ambilTargetTahunan();
    emit('berubah', daftar.value);
  } catch (err) {
    pesanError.value = err.message;
    daftar.value = [];
    emit('berubah', []);
  } finally {
    loading.value = false;
  }
}

function isiForm(row) {
  form.value = {
    id: row.id,
    nama_pos: row.nama_pos,
    estimasi_biaya: Number(row.estimasi_biaya) || 0,
    bulan_jatuh_tempo: String(row.bulan_jatuh_tempo || '').slice(0, 7),
    status: row.status || 'berjalan',
  };
}

function batalUbah() {
  form.value = kosongForm();
}

async function simpan() {
  menyimpan.value = true;
  pesanError.value = '';
  try {
    await simpanTargetTahunan(form.value, props.userEmail);
    form.value = kosongForm();
    await muat();
  } catch (err) {
    pesanError.value = err.message;
  } finally {
    menyimpan.value = false;
  }
}

async function tandaiLunas(row) {
  pesanError.value = '';
  try {
    await tandaiTargetLunas(row.id);
    await muat();
  } catch (err) {
    pesanError.value = err.message;
  }
}

async function hapus(row) {
  if (!window.confirm(`Hapus pos "${row.nama_pos}"?`)) return;
  pesanError.value = '';
  try {
    await hapusTargetTahunan(row.id);
    if (form.value.id === row.id) form.value = kosongForm();
    await muat();
  } catch (err) {
    pesanError.value = err.message;
  }
}

onMounted(muat);
watch(() => props.bulan, () => {
  if (!form.value.id) form.value.bulan_jatuh_tempo = props.bulan;
});

defineExpose({ muat, daftar });
</script>

<template>
  <div class="card">
    <h3>Pengeluaran Tahunan (Sinking Fund)</h3>
    <p class="hint">
      Pos tahunan seperti pajak motor, servis besar, atau hari raya. Beban sisihan dihitung dari estimasi dibagi sisa bulan sampai jatuh tempo.
    </p>

    <div class="ringkasan">
      <div class="ringkasan-item total">
        <span>Kewajiban sinking fund bulan ini</span>
        <strong>{{ formatRupiah(ringkas.kewajiban_sinking_fund_bulanan) }}</strong>
      </div>
    </div>

    <div class="penasehat-form">
      <label>
        <span>Nama pos</span>
        <input v-model="form.nama_pos" type="text" placeholder="Contoh: Pajak motor" :disabled="menyimpan" />
      </label>
      <label>
        <span>Estimasi biaya (Rp)</span>
        <input
          :value="formatRibuan(form.estimasi_biaya)"
          type="text"
          inputmode="numeric"
          placeholder="Contoh: 220.000"
          :disabled="menyimpan"
          @input="onInputEstimasi"
        />
        <small v-if="Number(form.estimasi_biaya) > 0" class="input-helper">
          {{ formatRupiah(form.estimasi_biaya) }}
        </small>
      </label>
      <label>
        <span>Bulan jatuh tempo</span>
        <input v-model="form.bulan_jatuh_tempo" type="month" :disabled="menyimpan" />
      </label>
    </div>
    <div class="actions">
      <button type="button" :disabled="menyimpan" @click="simpan">
        {{ menyimpan ? 'Menyimpan…' : (form.id ? 'Simpan perubahan' : 'Tambah pos') }}
      </button>
      <button v-if="form.id" type="button" class="btn-ghost" :disabled="menyimpan" @click="batalUbah">
        Batal
      </button>
    </div>

    <p v-if="pesanError" class="error-text">{{ pesanError }}</p>
    <div v-if="loading" class="empty">Memuat pos tahunan…</div>
    <div v-else-if="!daftar.length" class="empty">Belum ada pengeluaran tahunan.</div>

    <div v-else class="sinking-list">
      <article v-for="row in daftar" :key="row.id" class="sinking-item" :class="{ lunas: row.status === 'lunas' }">
        <div>
          <strong>{{ row.nama_pos }}</strong>
          <p class="hint">
            {{ formatRupiah(row.estimasi_biaya) }} · jatuh tempo {{ row.bulan_jatuh_tempo }} · {{ row.status }}
          </p>
          <p v-if="row.status === 'berjalan'" class="sinking-beban">
            Sisihan {{ formatRupiah(bebanById[row.id]?.sisihan_per_bulan || 0) }}
            / bulan
            <span>({{ bebanById[row.id]?.sisa_bulan || 1 }} bln)</span>
          </p>
        </div>
        <div class="trx-actions">
          <button type="button" class="btn-ghost btn-sm" @click="isiForm(row)">Ubah</button>
          <button
            v-if="row.status === 'berjalan'"
            type="button"
            class="btn-ghost btn-sm"
            @click="tandaiLunas(row)"
          >
            Tandai lunas
          </button>
          <button type="button" class="btn-ghost btn-sm" @click="hapus(row)">Hapus</button>
        </div>
      </article>
    </div>
  </div>
</template>

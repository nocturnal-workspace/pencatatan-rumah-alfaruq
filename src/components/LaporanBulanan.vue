<script setup>
import { computed, ref, watch } from 'vue';
import { formatRupiah, KATEGORI } from '../utils/parser';

const props = defineProps({
  transaksi: {
    type: Array,
    default: () => [],
  },
  loading: {
    type: Boolean,
    default: false,
  },
  bulan: {
    type: String,
    default: '',
  },
  highlightId: {
    type: Number,
    default: null,
  },
  savingIds: {
    type: Object,
    default: () => new Set(),
  },
});

function sedangDisimpan(row) {
  return Boolean(row?.id && props.savingIds?.has?.(row.id));
}

const adaBarisSimpan = computed(() => Boolean(props.savingIds?.size > 0));

defineEmits(['ubah', 'hapus']);

const OPSI_PER_HALAMAN = [10, 25, 50, 100];
const kataKunci = ref('');
const filterKategori = ref('');
const perHalaman = ref(10);
const halaman = ref(1);

const totalSemua = computed(() =>
  props.transaksi.reduce((sum, row) => sum + Number(row.harga || 0), 0)
);

const ringkasanKategori = computed(() => {
  const map = Object.keys(KATEGORI).reduce((acc, kat) => {
    acc[kat] = 0;
    return acc;
  }, {});

  for (const row of props.transaksi) {
    const kat = row.kategori || 'Lainnya';
    if (!(kat in map)) map[kat] = 0;
    map[kat] += Number(row.harga || 0);
  }

  return Object.entries(map)
    .filter(([, total]) => total > 0)
    .sort((a, b) => b[1] - a[1]);
});

const transaksiTersaring = computed(() => {
  const q = kataKunci.value.trim().toLowerCase();
  const kat = filterKategori.value;
  if (!q && !kat) return props.transaksi;

  return props.transaksi.filter((row) => {
    if (kat && row.kategori !== kat) return false;
    if (!q) return true;
    const nama = String(row.nama || '').toLowerCase();
    const kategori = String(row.kategori || '').toLowerCase();
    return nama.includes(q) || kategori.includes(q);
  });
});

const totalHalaman = computed(() =>
  Math.max(1, Math.ceil(transaksiTersaring.value.length / perHalaman.value))
);

const halamanAktif = computed(() => Math.min(halaman.value, totalHalaman.value));

const transaksiTampil = computed(() => {
  const mulai = (halamanAktif.value - 1) * perHalaman.value;
  return transaksiTersaring.value.slice(mulai, mulai + perHalaman.value);
});

const infoRentang = computed(() => {
  const total = transaksiTersaring.value.length;
  if (!total) return '0 data';
  const awal = (halamanAktif.value - 1) * perHalaman.value + 1;
  const akhir = Math.min(awal + transaksiTampil.value.length - 1, total);
  return `${awal}–${akhir} dari ${total}`;
});

const nomorHalaman = computed(() => {
  const total = totalHalaman.value;
  const cur = halamanAktif.value;
  if (total <= 5) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const list = [1];
  const start = Math.max(2, cur - 1);
  const end = Math.min(total - 1, cur + 1);
  if (start > 2) list.push('…');
  for (let p = start; p <= end; p++) list.push(p);
  if (end < total - 1) list.push('…');
  list.push(total);
  return list;
});

watch([kataKunci, filterKategori, perHalaman, () => props.bulan], () => {
  halaman.value = 1;
});

watch(totalHalaman, (maks) => {
  if (halaman.value > maks) halaman.value = maks;
});

function pindahHalaman(p) {
  if (typeof p !== 'number') return;
  halaman.value = Math.min(Math.max(1, p), totalHalaman.value);
}

function formatTanggal(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}
</script>

<template>
  <div class="card">
    <h3>Laporan Bulanan</h3>

    <div class="ringkasan">
      <div class="ringkasan-item total">
        <span>Total</span>
        <strong>{{ formatRupiah(totalSemua) }}</strong>
      </div>
      <div
        v-for="([kat, total]) in ringkasanKategori"
        :key="kat"
        class="ringkasan-item"
      >
        <span>{{ kat }}</span>
        <strong>{{ formatRupiah(total) }}</strong>
      </div>
    </div>

    <div v-if="loading" class="empty">Memuat transaksi…</div>
    <div v-else-if="!transaksi.length" class="empty">Belum ada transaksi bulan ini.</div>

    <template v-else>
      <div class="dt-toolbar">
        <input
          v-model="kataKunci"
          type="search"
          class="dt-search"
          placeholder="Cari nama transaksi…"
          aria-label="Cari nama transaksi"
        />
        <select
          v-model="filterKategori"
          class="dt-select"
          aria-label="Filter kategori"
        >
          <option value="">Semua kategori</option>
          <option v-for="kat in Object.keys(KATEGORI)" :key="kat" :value="kat">
            {{ kat }}
          </option>
        </select>
        <label class="dt-perpage">
          <span>Tampil</span>
          <select v-model.number="perHalaman" aria-label="Jumlah baris per halaman">
            <option v-for="n in OPSI_PER_HALAMAN" :key="n" :value="n">
              {{ n }}
            </option>
          </select>
        </label>
      </div>

      <div v-if="!transaksiTersaring.length" class="empty">
        Tidak ada transaksi yang cocok.
      </div>

      <template v-else>
        <!-- Desktop / tablet: tabel -->
        <div class="table-wrap laporan-desktop">
          <table class="tabel-transaksi">
            <thead>
              <tr>
                <th>Tanggal</th>
                <th>Nama</th>
                <th>Kategori</th>
                <th>Harga</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in transaksiTampil"
                :key="row.id || `${row.tanggal}-${row.nama}-${row.harga}`"
                :class="{
                  'row-updated': highlightId && row.id === highlightId,
                  'row-saving': sedangDisimpan(row),
                }"
              >
                <td>{{ formatTanggal(row.tanggal) }}</td>
                <td>
                  {{ row.nama }}
                  <span v-if="sedangDisimpan(row)" class="row-saving-tag">Menyimpan…</span>
                </td>
                <td>{{ row.kategori }}</td>
                <td class="harga">{{ formatRupiah(row.harga) }}</td>
                <td class="row-actions">
                  <button
                    v-if="row.id"
                    type="button"
                    class="btn-ghost btn-sm"
                    :disabled="sedangDisimpan(row)"
                    @click="$emit('ubah', row)"
                  >
                    Ubah
                  </button>
                  <button
                    v-if="row.id"
                    type="button"
                    class="btn-ghost btn-sm"
                    title="Hapus dari Excel"
                    :disabled="sedangDisimpan(row) || adaBarisSimpan"
                    @click="$emit('hapus', row)"
                  >
                    Hapus
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Mobile: kartu per transaksi -->
        <div class="laporan-mobile">
          <article
            v-for="row in transaksiTampil"
            :key="`m-${row.id || `${row.tanggal}-${row.nama}-${row.harga}`}`"
            class="trx-card"
            :class="{
              'row-updated': highlightId && row.id === highlightId,
              'row-saving': sedangDisimpan(row),
            }"
          >
            <div class="trx-card-top">
              <span class="trx-date">{{ formatTanggal(row.tanggal) }}</span>
              <span class="trx-kat">{{ row.kategori }}</span>
            </div>
            <strong class="trx-nama">
              {{ row.nama }}
              <span v-if="sedangDisimpan(row)" class="row-saving-tag">Menyimpan…</span>
            </strong>
            <div class="trx-card-bottom">
              <span class="trx-harga">{{ formatRupiah(row.harga) }}</span>
              <div v-if="row.id" class="trx-actions">
                <button
                  type="button"
                  class="btn-ghost btn-sm"
                  :disabled="sedangDisimpan(row)"
                  @click="$emit('ubah', row)"
                >
                  Ubah
                </button>
                <button
                  type="button"
                  class="btn-ghost btn-sm"
                  :disabled="sedangDisimpan(row) || adaBarisSimpan"
                  @click="$emit('hapus', row)"
                >
                  Hapus
                </button>
              </div>
            </div>
          </article>
        </div>

        <div class="dt-footer">
          <span class="dt-info">Menampilkan {{ infoRentang }}</span>
          <div v-if="totalHalaman > 1" class="dt-pager">
            <button
              type="button"
              class="btn-ghost btn-sm"
              :disabled="halamanAktif <= 1"
              aria-label="Halaman sebelumnya"
              @click="pindahHalaman(halamanAktif - 1)"
            >
              ‹
            </button>
            <template v-for="(p, idx) in nomorHalaman" :key="`${p}-${idx}`">
              <span v-if="p === '…'" class="dt-ellipsis">…</span>
              <button
                v-else
                type="button"
                class="btn-sm"
                :class="p === halamanAktif ? 'dt-page-active' : 'btn-ghost'"
                @click="pindahHalaman(p)"
              >
                {{ p }}
              </button>
            </template>
            <button
              type="button"
              class="btn-ghost btn-sm"
              :disabled="halamanAktif >= totalHalaman"
              aria-label="Halaman berikutnya"
              @click="pindahHalaman(halamanAktif + 1)"
            >
              ›
            </button>
          </div>
        </div>
      </template>
    </template>
  </div>
</template>

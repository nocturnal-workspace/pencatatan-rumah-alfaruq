<script setup>
import { computed } from 'vue';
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
});

defineEmits(['ubah', 'hapus']);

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
            <tr v-for="row in transaksi" :key="row.id || `${row.tanggal}-${row.nama}-${row.harga}`">
              <td>{{ formatTanggal(row.tanggal) }}</td>
              <td>{{ row.nama }}</td>
              <td>{{ row.kategori }}</td>
              <td class="harga">{{ formatRupiah(row.harga) }}</td>
              <td class="row-actions">
                <button
                  v-if="row.id"
                  type="button"
                  class="btn-ghost btn-sm"
                  @click="$emit('ubah', row)"
                >
                  Ubah
                </button>
                <button
                  v-if="row.id"
                  type="button"
                  class="btn-ghost btn-sm"
                  title="Hapus dari Excel"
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
          v-for="row in transaksi"
          :key="`m-${row.id || `${row.tanggal}-${row.nama}-${row.harga}`}`"
          class="trx-card"
        >
          <div class="trx-card-top">
            <span class="trx-date">{{ formatTanggal(row.tanggal) }}</span>
            <span class="trx-kat">{{ row.kategori }}</span>
          </div>
          <strong class="trx-nama">{{ row.nama }}</strong>
          <div class="trx-card-bottom">
            <span class="trx-harga">{{ formatRupiah(row.harga) }}</span>
            <div v-if="row.id" class="trx-actions">
              <button type="button" class="btn-ghost btn-sm" @click="$emit('ubah', row)">
                Ubah
              </button>
              <button type="button" class="btn-ghost btn-sm" @click="$emit('hapus', row)">
                Hapus
              </button>
            </div>
          </div>
        </article>
      </div>
    </template>
  </div>
</template>

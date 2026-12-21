<script setup>
import { computed, ref, watch } from 'vue';
import { daftarLiburPreset, punyaPresetTahun } from '../utils/liburIndonesia';
import {
  bacaAturanGajian,
  hitungJadwalGajianSetahun,
  keIsoTanggal,
  selisihHariKalender,
  simpanAturanGajian,
} from '../utils/estimasiGajian';

const props = defineProps({
  bulan: { type: String, default: '' },
});

const aturan = ref(bacaAturanGajian());
const bukaPengaturan = ref(false);
const bukaKelolaLibur = ref(false);
const bukaDaftar = ref(true);

const inputLiburTanggal = ref('');
const inputLiburNama = ref('');

watch(
  aturan,
  (val) => {
    simpanAturanGajian(val);
  },
  { deep: true }
);

const hariIniIso = keIsoTanggal(new Date());

const hasil = computed(() => hitungJadwalGajianSetahun(aturan.value, hariIniIso));

/** Selalu cari gajian berikutnya (jika semua gajian tahun ini sudah lewat, cek Jan tahun depan). */
const gajianBerikutnyaInfo = computed(() => {
  if (hasil.value.ringkasan.berikutnya) {
    return {
      item: hasil.value.ringkasan.berikutnya,
      sisaHari: hasil.value.ringkasan.hitungMundurBerikutnya,
    };
  }
  const tahunSekarang = new Date().getFullYear();
  if (hasil.value.tahun === tahunSekarang) {
    const tahunDepan = hitungJadwalGajianSetahun(
      { ...aturan.value, tahun: tahunSekarang + 1 },
      hariIniIso
    );
    const jan = tahunDepan.jadwal[0];
    if (jan) {
      return {
        item: jan,
        sisaHari: selisihHariKalender(hariIniIso, jan.tanggalEstimasi),
      };
    }
  }
  return null;
});

const deskripsiAturan = computed(() => {
  const a = aturan.value;
  const polaTeks = a.mode === 'tanggal_tetap'
    ? `Tanggal ${a.tanggalTetap >= 31 ? 'akhir bulan' : a.tanggalTetap} (${a.arahGeser === 'maju' ? 'maju' : 'mundur'} jika libur)`
    : `H+${a.hariKerjaKe} hari kerja (gajian HK ke-${Number(a.hariKerjaKe || 0) + 1})`;
  const kerjaTeks = a.polaHariKerja === 'senin_sabtu' ? 'Senin–Sabtu' : 'Senin–Jumat';
  const cutiTeks = a.ikutCutiBersama ? 'ikut cuti bersama' : 'tanpa cuti bersama';
  return `${polaTeks} · ${kerjaTeks} · ${cutiTeks}`;
});

const daftarLiburTahunIni = computed(() => {
  const tahun = hasil.value.tahun;
  const kecualikan = new Set(aturan.value.liburDikecualikan || []);
  const ikutCuti = aturan.value.ikutCutiBersama !== false;

  const preset = daftarLiburPreset(tahun)
    .filter((item) => !item.cutiBersama || ikutCuti)
    .map((item) => ({
      ...item,
      aktif: !kecualikan.has(item.tanggal),
    }));

  const tambahan = (aturan.value.liburTambahan || [])
    .filter((item) => item?.tanggal?.startsWith(`${tahun}-`))
    .map((item) => ({
      tanggal: item.tanggal,
      nama: item.nama || 'Libur khusus',
      cutiBersama: false,
      sumber: 'manual',
      aktif: !kecualikan.has(item.tanggal),
    }));

  return [...preset, ...tambahan].sort((a, b) => a.tanggal.localeCompare(b.tanggal));
});

const punyaPreset = computed(() => punyaPresetTahun(hasil.value.tahun));

function ubahTahun(delta) {
  const next = Math.min(2099, Math.max(2020, (Number(aturan.value.tahun) || 2026) + delta));
  aturan.value.tahun = next;
}

function toggleLiburAktif(tanggal) {
  const set = new Set(aturan.value.liburDikecualikan || []);
  if (set.has(tanggal)) set.delete(tanggal);
  else set.add(tanggal);
  aturan.value.liburDikecualikan = [...set];
}

function tambahLiburManual() {
  const tgl = String(inputLiburTanggal.value || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tgl)) return;
  const nama = String(inputLiburNama.value || '').trim() || 'Libur kantor';
  const sisa = (aturan.value.liburTambahan || []).filter((x) => x.tanggal !== tgl);
  aturan.value.liburTambahan = [...sisa, { tanggal: tgl, nama }];
  // Pastikan tidak masuk daftar dikecualikan
  aturan.value.liburDikecualikan = (aturan.value.liburDikecualikan || []).filter((x) => x !== tgl);
  inputLiburTanggal.value = '';
  inputLiburNama.value = '';
}

function hapusLiburManual(tanggal) {
  aturan.value.liburTambahan = (aturan.value.liburTambahan || []).filter((x) => x.tanggal !== tanggal);
}

function setAktual(periode, nilai) {
  const next = { ...(aturan.value.aktualPerBulan || {}) };
  if (nilai) next[periode] = nilai;
  else delete next[periode];
  aturan.value.aktualPerBulan = next;
}

function formatTanggalPendek(iso) {
  if (!iso) return '-';
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.toLocaleDateString('id-ID', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatTanggalBulan(iso) {
  if (!iso) return '-';
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
}

function teksStatusMundur(row) {
  if (row.selisihDariPatokan === 0) return 'Tepat';
  if (row.selisihDariPatokan > 0) return `Mundur +${row.selisihDariPatokan} HK`;
  return `Maju ${Math.abs(row.selisihDariPatokan)} HK`;
}

function kelasStatusMundur(row) {
  if (row.mundurKarenaTanggalMerah > 0) return 'badge-merah';
  if (row.selisihDariPatokan > 0) return 'badge-kuning';
  return 'badge-hijau';
}

function teksSelisihAktual(selisih) {
  if (selisih == null) return '';
  if (selisih === 0) return 'Sesuai estimasi';
  if (selisih > 0) return `Telat +${selisih} hr`;
  return `Cepat ${Math.abs(selisih)} hr`;
}

function teksHitungMundur(sisa) {
  if (sisa == null) return '';
  if (sisa === 0) return 'Hari ini!';
  if (sisa === 1) return 'Besok';
  return `${sisa} hari lagi`;
}
</script>

<template>
  <div class="card">
    <div class="gajian-head">
      <div>
        <h3>Estimasi Waktu Gajian ({{ hasil.tahun }})</h3>
        <p class="hint gajian-sub">{{ deskripsiAturan }}</p>
      </div>
      <div class="gajian-head-tools">
        <div class="gajian-year-nav" aria-label="Pilih tahun estimasi">
          <button type="button" class="btn-ghost btn-sm" @click="ubahTahun(-1)">‹</button>
          <strong>{{ hasil.tahun }}</strong>
          <button type="button" class="btn-ghost btn-sm" @click="ubahTahun(1)">›</button>
        </div>
        <button
          type="button"
          class="btn-ghost btn-sm"
          @click="bukaPengaturan = !bukaPengaturan"
        >
          {{ bukaPengaturan ? 'Tutup Aturan' : 'Atur Aturan' }}
        </button>
        <button
          type="button"
          class="btn-ghost btn-sm"
          @click="bukaDaftar = !bukaDaftar"
        >
          {{ bukaDaftar ? 'Lipat' : 'Lihat 12 Bln' }}
        </button>
      </div>
    </div>

    <div class="ringkasan">
      <div v-if="gajianBerikutnyaInfo" class="ringkasan-item total">
        <span>Gajian berikutnya ({{ teksHitungMundur(gajianBerikutnyaInfo.sisaHari) }})</span>
        <strong>{{ formatTanggalPendek(gajianBerikutnyaInfo.item.tanggalEstimasi) }}</strong>
      </div>
      <div class="ringkasan-item">
        <span>Mundur karena tgl merah</span>
        <strong>{{ hasil.ringkasan.bulanTerdampakTanggalMerah }} dari 12 bulan</strong>
      </div>
      <div v-if="hasil.ringkasan.jedaTerpanjang" class="ringkasan-item">
        <span>Jeda siklus terpanjang</span>
        <strong>
          {{ hasil.ringkasan.jedaTerpanjang.jarakHari }} hari
          ({{ hasil.ringkasan.jedaTerpanjang.namaBulan }})
        </strong>
      </div>
      <div v-if="hasil.ringkasan.jumlahAktualTercatat > 0" class="ringkasan-item">
        <span>Rata-rata aktual ({{ hasil.ringkasan.jumlahAktualTercatat }} bln)</span>
        <strong>
          {{
            hasil.ringkasan.rataTelatAktual === 0
              ? 'Tepat'
              : (hasil.ringkasan.rataTelatAktual > 0
                  ? `Telat +${hasil.ringkasan.rataTelatAktual} hr`
                  : `Cepat ${Math.abs(hasil.ringkasan.rataTelatAktual)} hr`)
          }}
        </strong>
      </div>
    </div>

    <!-- Panel pengaturan aturan & tanggal merah -->
    <div v-if="bukaPengaturan" class="gajian-settings">
      <div class="penasehat-form">
        <label>
          <span>Tahun estimasi</span>
          <input v-model.number="aturan.tahun" type="number" min="2020" max="2099" />
        </label>
        <label>
          <span>Pola gajian</span>
          <select v-model="aturan.mode">
            <option value="hari_kerja_awal">H+N hari kerja di awal bulan</option>
            <option value="tanggal_tetap">Tanggal tetap (geser jika libur)</option>
          </select>
        </label>

        <template v-if="aturan.mode === 'hari_kerja_awal'">
          <label>
            <span>Jeda hari kerja (H+)</span>
            <input v-model.number="aturan.hariKerjaKe" type="number" min="0" max="22" />
            <small class="hint">
              H+{{ aturan.hariKerjaKe || 0 }} = melewati {{ aturan.hariKerjaKe || 0 }} hari kerja dulu, gajian jatuh di hari kerja ke-{{ Number(aturan.hariKerjaKe || 0) + 1 }} (lewat akhir pekan &amp; tanggal merah)
            </small>
          </label>
        </template>
        <template v-else>
          <label>
            <span>Tanggal patokan (1–31)</span>
            <input v-model.number="aturan.tanggalTetap" type="number" min="1" max="31" />
            <small class="hint">Isi 31 untuk selalu mengikuti akhir bulan</small>
          </label>
          <label>
            <span>Jika jatuh di akhir pekan / tanggal merah</span>
            <select v-model="aturan.arahGeser">
              <option value="mundur">Mundur ke hari kerja berikutnya</option>
              <option value="maju">Maju ke hari kerja sebelumnya</option>
            </select>
          </label>
        </template>

        <label>
          <span>Hari kerja kantor</span>
          <select v-model="aturan.polaHariKerja">
            <option value="senin_jumat">Senin–Jumat (5 hari kerja)</option>
            <option value="senin_sabtu">Senin–Sabtu (6 hari kerja)</option>
          </select>
        </label>
      </div>

      <label class="gajian-checkbox">
        <input v-model="aturan.ikutCutiBersama" type="checkbox" />
        <span>Hitung Cuti Bersama SKB 3 Menteri sebagai tanggal merah</span>
      </label>

      <div class="gajian-libur-section">
        <button
          type="button"
          class="btn-ghost btn-sm"
          @click="bukaKelolaLibur = !bukaKelolaLibur"
        >
          {{
            bukaKelolaLibur
              ? `Sembunyikan Daftar Tanggal Merah (${daftarLiburTahunIni.length})`
              : `Kelola Tanggal Merah ${hasil.tahun} (${daftarLiburTahunIni.length})`
          }}
        </button>

        <div v-if="bukaKelolaLibur" class="gajian-libur-panel">
          <p v-if="!punyaPreset" class="hint">
            Preset penuh baru tersedia untuk 2025–2027. Tahun {{ hasil.tahun }} otomatis memuat libur tetap nasional; tambahkan libur keagamaan/SKB secara manual di bawah.
          </p>

          <div class="gajian-libur-add">
            <input
              v-model="inputLiburTanggal"
              type="date"
              :min="`${hasil.tahun}-01-01`"
              :max="`${hasil.tahun}-12-31`"
              aria-label="Tanggal merah tambahan"
            />
            <input
              v-model="inputLiburNama"
              type="text"
              placeholder="Keterangan (mis. Libur kantor)"
              aria-label="Keterangan tanggal merah"
            />
            <button type="button" class="btn-sm" @click="tambahLiburManual">Tambah</button>
          </div>

          <div class="gajian-libur-list">
            <div v-for="lib in daftarLiburTahunIni" :key="`${lib.tanggal}-${lib.sumber}`" class="gajian-libur-row">
              <label>
                <input
                  type="checkbox"
                  :checked="lib.aktif"
                  @change="toggleLiburAktif(lib.tanggal)"
                />
                <span>
                  <strong>{{ formatTanggalBulan(lib.tanggal) }}</strong> · {{ lib.nama }}
                  <em v-if="lib.cutiBersama">(Cuti bersama)</em>
                </span>
              </label>
              <button
                v-if="lib.sumber === 'manual'"
                type="button"
                class="btn-ghost btn-sm"
                @click="hapusLiburManual(lib.tanggal)"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Jadwal 12 bulan -->
    <template v-if="bukaDaftar">
      <!-- Desktop / tablet -->
      <div class="table-wrap laporan-desktop">
        <table class="tabel-transaksi">
          <thead>
            <tr>
              <th>Bulan</th>
              <th>Estimasi Gajian</th>
              <th>Status &amp; Penyebab</th>
              <th>Jeda Siklus</th>
              <th>Aktual Masuk</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in hasil.jadwal"
              :key="row.periode"
              :class="{ 'row-bulan-aktif': row.periode === bulan }"
            >
              <td>
                <strong>{{ row.namaBulan }}</strong>
                <span v-if="row.periode === bulan" class="gajian-tag-aktif">Bulan ini</span>
              </td>
              <td class="gajian-tgl">{{ formatTanggalPendek(row.tanggalEstimasi) }}</td>
              <td>
                <span class="gajian-badge" :class="kelasStatusMundur(row)">
                  {{ teksStatusMundur(row) }}
                </span>
                <div v-if="row.tanggalMerahDilewati.length" class="gajian-sebab">
                  Tgl merah: {{ row.tanggalMerahDilewati.map((x) => `${formatTanggalBulan(x.tanggal)} ${x.alasan}`).join(', ') }}
                </div>
              </td>
              <td>
                <span class="gajian-jeda" :class="{ 'jeda-panjang': row.periodePanjang }">
                  {{ row.jarakHari }} hari
                </span>
                <div v-if="row.periodePanjang" class="gajian-sebab-warn">
                  Periode panjang — siapkan cadangan
                </div>
              </td>
              <td>
                <div class="gajian-aktual-wrap">
                  <input
                    :value="row.tanggalAktual"
                    type="date"
                    class="gajian-aktual-input"
                    :aria-label="`Tanggal aktual gajian ${row.namaBulan}`"
                    @change="setAktual(row.periode, $event.target.value)"
                  />
                  <button
                    v-if="row.tanggalAktual"
                    type="button"
                    class="btn-ghost btn-sm"
                    title="Kosongkan aktual"
                    @click="setAktual(row.periode, '')"
                  >
                    ×
                  </button>
                </div>
                <div
                  v-if="row.selisihAktual != null"
                  class="gajian-aktual-status"
                  :class="row.selisihAktual > 0 ? 'text-danger' : 'text-ok'"
                >
                  {{ teksSelisihAktual(row.selisihAktual) }}
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Mobile -->
      <div class="laporan-mobile">
        <article
          v-for="row in hasil.jadwal"
          :key="`gm-${row.periode}`"
          class="trx-card"
          :class="{ 'row-bulan-aktif': row.periode === bulan }"
        >
          <div class="trx-card-top">
            <span>
              <strong>{{ row.namaBulan }}</strong>
              <span v-if="row.periode === bulan" class="gajian-tag-aktif">Bulan ini</span>
            </span>
            <span class="gajian-badge" :class="kelasStatusMundur(row)">
              {{ teksStatusMundur(row) }}
            </span>
          </div>

          <strong class="trx-nama">{{ formatTanggalPendek(row.tanggalEstimasi) }}</strong>

          <div class="gajian-mobile-meta">
            <span class="gajian-jeda" :class="{ 'jeda-panjang': row.periodePanjang }">
              Jeda {{ row.jarakHari }} hari
              <template v-if="row.periodePanjang"> · Periode panjang</template>
            </span>
            <p v-if="row.tanggalMerahDilewati.length" class="gajian-sebab">
              Tgl merah: {{ row.tanggalMerahDilewati.map((x) => `${formatTanggalBulan(x.tanggal)} ${x.alasan}`).join(', ') }}
            </p>
          </div>

          <div class="gajian-mobile-aktual">
            <label>
              <span>Aktual masuk</span>
              <div class="gajian-aktual-wrap">
                <input
                  :value="row.tanggalAktual"
                  type="date"
                  class="gajian-aktual-input"
                  @change="setAktual(row.periode, $event.target.value)"
                />
                <button
                  v-if="row.tanggalAktual"
                  type="button"
                  class="btn-ghost btn-sm"
                  @click="setAktual(row.periode, '')"
                >
                  ×
                </button>
              </div>
            </label>
            <span
              v-if="row.selisihAktual != null"
              class="gajian-aktual-status"
              :class="row.selisihAktual > 0 ? 'text-danger' : 'text-ok'"
            >
              {{ teksSelisihAktual(row.selisihAktual) }}
            </span>
          </div>
        </article>
      </div>
    </template>
  </div>
</template>

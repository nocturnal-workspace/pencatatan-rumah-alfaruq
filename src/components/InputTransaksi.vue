<script setup>
import { ref, computed, onUnmounted } from 'vue';
import { parseMultiBaris, formatRupiah, KATEGORI, cariKategori, tebakKategori } from '../utils/parser';
import { gasTersedia, gasScanStruk, gasSimpanKeExcel, tanggalDariGemini } from '../lib/gas';
import { bacaPengaturan } from '../lib/pengaturan';
import { beritahuPasanganSetelahCatat } from '../lib/partnerNotify';

const props = defineProps({
  userEmail: { type: String, required: true },
  bulanDipilih: { type: String, default: '' },
});
const emit = defineEmits(['tersimpan', 'share-selesai']);

const teksInput = ref('');
const antrianStruk = ref([]);
const sedangLoading = ref(false);
const sedangScan = ref(false);
const sedangSimpan = ref(false);
const progresScan = ref(0);
const progresSimpan = ref(0);
const tahapScan = ref('');
const tahapSimpan = ref('');
const detailSimpan = ref('');
const namaFileScan = ref('');
const indeksScan = ref(0);
const totalScan = ref(0);
const pesanError = ref('');
const pesanSukses = ref('');

const excelSiap = gasTersedia();
let timerProgres = null;
let timerSimpan = null;

const labelProgresScan = computed(() => {
  if (!sedangScan.value) return '';
  if (totalScan.value > 1) {
    return `Struk ${indeksScan.value} dari ${totalScan.value}`;
  }
  return '1 struk';
});

const hasilParse = computed(() => parseMultiBaris(teksInput.value));
const semuaValid = computed(() =>
  hasilParse.value.length > 0 && hasilParse.value.every((item) => item.valid)
);

onUnmounted(() => {
  if (timerProgres) clearInterval(timerProgres);
  if (timerSimpan) clearInterval(timerSimpan);
});

function mulaiProgresSimpan(jumlah, labelItem) {
  sedangSimpan.value = true;
  progresSimpan.value = 8;
  tahapSimpan.value = 'Menyiapkan data…';
  detailSimpan.value = labelItem || `${jumlah} catatan`;

  if (timerSimpan) clearInterval(timerSimpan);
  timerSimpan = setInterval(() => {
    if (progresSimpan.value >= 90) return;
    progresSimpan.value += progresSimpan.value < 40 ? 4 : progresSimpan.value < 70 ? 3 : 1;
    if (progresSimpan.value >= 25 && progresSimpan.value < 60) {
      tahapSimpan.value = 'Mengirim ke Google Sheet…';
    } else if (progresSimpan.value >= 60) {
      tahapSimpan.value = 'Menulis baris & ringkasan bulanan…';
    }
  }, 350);
}

function tutupProgresSimpan(pesanAkhir, sukses = true) {
  if (timerSimpan) {
    clearInterval(timerSimpan);
    timerSimpan = null;
  }
  progresSimpan.value = 100;
  tahapSimpan.value = pesanAkhir;
  setTimeout(() => {
    sedangSimpan.value = false;
    progresSimpan.value = 0;
    tahapSimpan.value = '';
    detailSimpan.value = '';
  }, sukses ? 700 : 1100);
}

function mulaiProgresScan(namaFile, indeks, total) {
  sedangScan.value = true;
  indeksScan.value = indeks;
  totalScan.value = total;
  progresScan.value = 6;
  tahapScan.value = 'Mengunggah gambar…';
  namaFileScan.value = namaFile || 'struk';

  if (timerProgres) clearInterval(timerProgres);
  timerProgres = setInterval(() => {
    if (progresScan.value >= 88) return;
    progresScan.value += progresScan.value < 40 ? 3 : progresScan.value < 70 ? 2 : 1;
    if (progresScan.value >= 25 && progresScan.value < 55) {
      tahapScan.value = 'Gemini membaca isi struk…';
    } else if (progresScan.value >= 55) {
      tahapScan.value = 'Menerjemahkan nominal & kategori…';
    }
  }, 450);
}

function resetTimerProgres() {
  if (timerProgres) {
    clearInterval(timerProgres);
    timerProgres = null;
  }
}

function tutupProgresScan(pesanAkhir) {
  resetTimerProgres();
  progresScan.value = 100;
  tahapScan.value = pesanAkhir;
  setTimeout(() => {
    sedangScan.value = false;
    progresScan.value = 0;
    tahapScan.value = '';
    namaFileScan.value = '';
    indeksScan.value = 0;
    totalScan.value = 0;
  }, 800);
}

function normalisasiKategori(nilai, nama) {
  if (!nilai) return tebakKategori(nama || '') || null;
  return cariKategori(String(nilai)) || (KATEGORI[nilai] ? nilai : null) || tebakKategori(nama || '') || null;
}

function buatItemAntrian(raw) {
  const nama = raw.nama || raw.item || raw.name || 'Struk';
  const harga = Number(raw.harga ?? raw.total ?? raw.amount ?? 0);
  const kategori = normalisasiKategori(raw.kategori || raw.category, nama) || 'Kebutuhan';
  const tanggal = tanggalDariGemini(raw.tanggal || raw.date || null);
  return { nama, harga, kategori, tanggal };
}

function masukkanHasilScan(data) {
  if (data?.bukan_struk) {
    throw new Error('Gambar bukan struk/bukti transaksi. Ketik manual atau foto ulang.');
  }

  if (data && (data.total != null || data.nama) && !data.items && !data.teks) {
    const item = buatItemAntrian(data);
    if (!(item.harga > 0)) {
      throw new Error('Nominal tidak terbaca dari foto. Pastikan foto jelas, atau ketik manual.');
    }
    antrianStruk.value.push(item);
    return;
  }

  const teks = data?.teks || data?.text || data?.parsed_text;
  if (typeof teks === 'string' && teks.trim()) {
    const hasil = parseMultiBaris(teks);
    const valid = hasil.filter((h) => h.valid);
    if (!valid.length) {
      throw new Error(hasil[0]?.error || 'Hasil scan tidak bisa diparse. Isi manual saja.');
    }
    for (const item of valid) {
      antrianStruk.value.push({
        nama: item.nama,
        harga: item.harga,
        kategori: item.kategori,
        tanggal: new Date().toISOString(),
      });
    }
    return;
  }

  const list = Array.isArray(data?.items)
    ? data.items
    : Array.isArray(data?.hasil)
      ? data.hasil
      : Array.isArray(data)
        ? data
        : [data];

  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    antrianStruk.value.push(buatItemAntrian(raw));
  }

  if (!antrianStruk.value.length) {
    throw new Error('Scan tidak mengembalikan item. Coba foto lebih jelas atau input manual.');
  }
}

async function simpanKeExcel(items) {
  if (!excelSiap) {
    throw new Error('VITE_GAS_API_URL belum diisi — data hanya bisa ke Excel via GAS.');
  }

  const payload = items.map((item) => ({
    tanggal: item.tanggal || new Date().toISOString(),
    nama: item.nama,
    harga: Number(item.harga) || 0,
    kategori: item.kategori,
  }));

  return gasSimpanKeExcel(payload);
}

async function setelahTersimpan(items) {
  const total = items.reduce((s, i) => s + (Number(i.harga) || 0), 0);
  try {
    await beritahuPasanganSetelahCatat({
      userEmail: props.userEmail,
      bulanYm: props.bulanDipilih || new Date().toISOString().slice(0, 7),
      jumlahItem: items.length,
      totalNominal: total,
      contohNama: items[0]?.nama || '',
    });
  } catch {
    /* notifikasi gagal jangan ganggu simpan */
  }
}

async function scanDaftarFile(files, { dariBagikan = false } = {}) {
  const list = Array.from(files || []).filter(Boolean);
  if (!list.length) return { sukses: 0, gagal: [] };

  if (!excelSiap) {
    throw new Error('Scan butuh GAS bridge (VITE_GAS_API_URL).');
  }

  sedangLoading.value = true;
  pesanError.value = '';
  pesanSukses.value = '';

  let sukses = 0;
  const gagal = [];
  const sebelum = antrianStruk.value.length;

  try {
    for (let i = 0; i < list.length; i++) {
      const file = list[i];
      mulaiProgresScan(file.name, i + 1, list.length);
      if (dariBagikan) {
        tahapScan.value = 'Bukti dari Bagikan — diproses…';
      }

      try {
        const base64 = await fileToBase64(file);
        tahapScan.value = dariBagikan
          ? 'Bagikan: Gemini membaca bukti…'
          : 'Gemini membaca isi struk…';
        const data = await gasScanStruk({
          mimeType: file.type || 'image/jpeg',
          data: base64,
          filename: file.name,
        });
        masukkanHasilScan(data);
        sukses += 1;
        progresScan.value = 100;
        tahapScan.value = dariBagikan
          ? `Bagikan selesai ${i + 1}/${list.length}`
          : `Selesai struk ${i + 1}/${list.length}`;
        resetTimerProgres();
      } catch (err) {
        gagal.push(`${file.name}: ${err.message || 'gagal'}`);
      }
    }

    if (sukses > 0 && !gagal.length) {
      tutupProgresScan(
        dariBagikan
          ? `Bagikan terproses — ${sukses} bukti siap`
          : `Selesai — ${sukses} struk siap dikonfirmasi`
      );
      pesanSukses.value = dariBagikan
        ? `${sukses} bukti dari Bagikan sudah terbaca.`
        : `${sukses} struk terbaca — cek antrian lalu simpan ke Excel.`;
    } else if (sukses > 0 && gagal.length) {
      tutupProgresScan(`Selesai sebagian — ${sukses} ok, ${gagal.length} gagal`);
      pesanSukses.value = `${sukses} file terbaca.`;
      pesanError.value = `Gagal (${gagal.length}): ${gagal.join(' | ')}`;
    } else {
      tutupProgresScan(dariBagikan ? 'Bagikan gagal diproses' : 'Gagal memproses semua file');
      pesanError.value = gagal.join(' | ') || 'Gagal memproses file.';
    }

    const set = bacaPengaturan();
    if (
      dariBagikan &&
      set.autoSimpanBagikan &&
      antrianStruk.value.length > sebelum
    ) {
      await konfirmasiSemua();
    }
  } finally {
    sedangLoading.value = false;
  }

  return { sukses, gagal };
}

/** Dipanggil App saat Share Target mengirim file. */
async function prosesFileDariBagikan(files) {
  const hasil = await scanDaftarFile(files, { dariBagikan: true });
  emit('share-selesai', hasil);
  return hasil;
}

defineExpose({
  prosesFileDariBagikan,
});

async function simpanManual() {
  if (!semuaValid.value) return;
  sedangLoading.value = true;
  pesanError.value = '';
  pesanSukses.value = '';

  const items = hasilParse.value.map((item) => ({
    tanggal: new Date().toISOString(),
    nama: item.nama,
    harga: item.harga,
    kategori: item.kategori,
  }));
  mulaiProgresSimpan(items.length, `${items.length} catatan dari teks`);

  try {
    const excel = await simpanKeExcel(items);
    teksInput.value = '';
    tutupProgresSimpan(`Tersimpan di Excel (${excel.bulan || 'OK'})`);
    pesanSukses.value = `${items.length} catatan masuk Excel (${excel.bulan || 'sheet bulanan'}).`;
    await setelahTersimpan(items);
    emit('tersimpan');
  } catch (err) {
    tutupProgresSimpan('Gagal menyimpan ke Excel', false);
    pesanError.value = err.message;
  } finally {
    sedangLoading.value = false;
  }
}

async function handleFileUpload(event) {
  const files = Array.from(event.target.files || []).filter(Boolean);
  if (!files.length) return;

  try {
    await scanDaftarFile(files);
  } catch (err) {
    pesanError.value = err.message;
  } finally {
    event.target.value = '';
  }
}

async function konfirmasiSemua() {
  if (!antrianStruk.value.length) return;
  const tanpaKategori = antrianStruk.value.findIndex((i) => !i.kategori);
  if (tanpaKategori !== -1) {
    pesanError.value = `Item #${tanpaKategori + 1} belum punya kategori.`;
    return;
  }

  sedangLoading.value = true;
  pesanError.value = '';
  const items = [...antrianStruk.value];
  mulaiProgresSimpan(items.length, `Simpan semua · ${items.length} struk`);

  try {
    const excel = await simpanKeExcel(items);
    antrianStruk.value = [];
    tutupProgresSimpan(`Semua tersimpan (${excel.bulan || 'OK'})`);
    pesanSukses.value = `${items.length} struk tersimpan di Excel (${excel.bulan || 'OK'}).`;
    await setelahTersimpan(items);
    emit('tersimpan');
  } catch (err) {
    tutupProgresSimpan('Gagal menyimpan ke Excel', false);
    pesanError.value = err.message;
  } finally {
    sedangLoading.value = false;
  }
}

async function konfirmasiStruk(index) {
  const item = antrianStruk.value[index];
  if (!item) return;

  if (!item.kategori) {
    pesanError.value = 'Pilih kategori dulu (keb / kei / tab / ibd).';
    return;
  }

  sedangLoading.value = true;
  pesanError.value = '';
  mulaiProgresSimpan(1, item.nama || '1 struk');

  try {
    const excel = await simpanKeExcel([item]);
    antrianStruk.value.splice(index, 1);
    tutupProgresSimpan(`Tersimpan di Excel (${excel.bulan || 'OK'})`);
    pesanSukses.value = `Struk tersimpan di Excel (${excel.bulan || 'OK'}).`;
    await setelahTersimpan([item]);
    emit('tersimpan');
  } catch (err) {
    tutupProgresSimpan('Gagal menyimpan ke Excel', false);
    pesanError.value = err.message;
  } finally {
    sedangLoading.value = false;
  }
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      resolve(result.includes(',') ? result.split(',')[1] : result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
</script>

<template>
  <div class="card">
    <h3>Catat Pengeluaran</h3>
    <p class="hint">
      Ketik cepat, scan struk, atau <strong>Bagikan</strong> bukti dari app bank (setelah instal PWA di Pengaturan).
      Data masuk Excel/Sheet.
    </p>

    <textarea
      v-model="teksInput"
      rows="4"
      placeholder="Contoh:&#10;beras 75000&#10;kopi 25k kei&#10;reksadana 1,5jt tab"
      :disabled="sedangScan || sedangSimpan"
    ></textarea>

    <ul v-if="hasilParse.length" class="preview-list">
      <li v-for="(item, idx) in hasilParse" :key="idx" :class="{ error: !item.valid }">
        <span v-if="item.valid">
          ✅ <strong>{{ item.nama }}</strong> — {{ formatRupiah(item.harga) }}
          <em>({{ item.kategori }})</em>
        </span>
        <span v-else>❌ {{ item.error }}</span>
      </li>
    </ul>

    <div class="actions">
      <button type="button" @click="simpanManual" :disabled="!semuaValid || sedangLoading || !excelSiap || sedangScan || sedangSimpan">
        {{ sedangSimpan ? 'Menyimpan…' : 'Simpan ke Excel' }}
      </button>

      <label class="btn-upload" :class="{ disabled: !excelSiap || sedangLoading || sedangScan || sedangSimpan }">
        📷 / 📄 Scan Struk (bisa banyak)
        <input
          type="file"
          accept="image/*,application/pdf"
          multiple
          :disabled="!excelSiap || sedangLoading || sedangScan || sedangSimpan"
          @change="handleFileUpload"
          hidden
        />
      </label>
    </div>

    <!-- Progress menerjemahkan struk (1 atau banyak) -->
    <div v-if="sedangScan" class="scan-progress" aria-live="polite">
      <div class="scan-progress-head">
        <span class="scan-spinner" aria-hidden="true"></span>
        <div>
          <strong>{{ tahapScan }}</strong>
          <p class="scan-file">{{ labelProgresScan }} · {{ namaFileScan }}</p>
        </div>
        <span class="scan-pct">{{ Math.round(progresScan) }}%</span>
      </div>
      <div class="scan-bar" role="progressbar" :aria-valuenow="Math.round(progresScan)" aria-valuemin="0" aria-valuemax="100">
        <div class="scan-bar-fill" :style="{ width: progresScan + '%' }"></div>
      </div>
      <p class="hint scan-hint">Mohon tunggu — AI sedang membaca & menerjemahkan struk menjadi catatan pengeluaran.</p>
    </div>

    <!-- Progress simpan ke Excel -->
    <div v-if="sedangSimpan" class="scan-progress save-progress" aria-live="polite">
      <div class="scan-progress-head">
        <span class="scan-spinner" aria-hidden="true"></span>
        <div>
          <strong>{{ tahapSimpan }}</strong>
          <p class="scan-file">{{ detailSimpan }}</p>
        </div>
        <span class="scan-pct">{{ Math.round(progresSimpan) }}%</span>
      </div>
      <div class="scan-bar" role="progressbar" :aria-valuenow="Math.round(progresSimpan)" aria-valuemin="0" aria-valuemax="100">
        <div class="scan-bar-fill save-bar-fill" :style="{ width: progresSimpan + '%' }"></div>
      </div>
      <p class="hint scan-hint">Mohon tunggu — sedang menulis ke Google Sheet (sama seperti bot Telegram).</p>
    </div>

    <p v-if="!excelSiap" class="error-text">
      Isi VITE_GAS_API_URL + tempel gas/website-bridge.gs lalu Deploy New version.
    </p>
    <p v-if="pesanError" class="error-text">{{ pesanError }}</p>
    <p v-if="pesanSukses" class="ok-text">{{ pesanSukses }}</p>

    <div v-if="antrianStruk.length" class="antrian-box">
      <div class="antrian-head">
        <h4>Menunggu Konfirmasi Struk ({{ antrianStruk.length }}):</h4>
        <button
          type="button"
          class="btn-confirm"
          @click="konfirmasiSemua"
          :disabled="sedangLoading || sedangScan || sedangSimpan"
        >
          {{ sedangSimpan ? 'Menyimpan…' : '✅ Simpan Semua' }}
        </button>
      </div>
      <div v-for="(struk, idx) in antrianStruk" :key="idx" class="struk-item">
        <div class="struk-fields">
          <label>
            <span>Nama</span>
            <input v-model="struk.nama" placeholder="Nama item" :disabled="sedangSimpan" />
          </label>
          <label>
            <span>Harga</span>
            <input v-model.number="struk.harga" type="number" :disabled="sedangSimpan" />
          </label>
          <label>
            <span>Kategori</span>
            <select v-model="struk.kategori" :disabled="sedangSimpan">
              <option disabled value="">Pilih kategori</option>
              <option v-for="kat in Object.keys(KATEGORI)" :key="kat" :value="kat">
                {{ kat }}
              </option>
            </select>
          </label>
        </div>
        <div class="struk-actions">
          <button type="button" class="btn-confirm" @click="konfirmasiStruk(idx)" :disabled="sedangLoading || sedangScan || sedangSimpan">
            {{ sedangSimpan ? 'Menyimpan…' : '✅ Ya, Simpan' }}
          </button>
          <button type="button" class="btn-ghost" @click="antrianStruk.splice(idx, 1)" :disabled="sedangScan || sedangSimpan">
            🗑️ Batal
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

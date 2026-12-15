import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { susunMutasiJago } from './mutasiJago.js';

let workerSiap = false;

function siapkanWorker() {
  if (workerSiap || typeof window === 'undefined') return;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  workerSiap = true;
}

export async function bacaMutasiJago(file) {
  const nama = String(file?.name || '');
  const tipe = String(file?.type || '').toLowerCase();
  if (tipe !== 'application/pdf' && !/\.pdf$/i.test(nama)) return null;

  siapkanWorker();
  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({
    data,
    disableWorker: typeof window === 'undefined',
    isEvalSupported: false,
  }).promise;

  const items = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    for (const it of content.items) {
      if (!it.str || !String(it.str).trim()) continue;
      items.push(it);
    }
  }

  const hasil = susunMutasiJago(items);
  if (!hasil) return null;
  if (!hasil.length) {
    throw new Error('PDF Jago terbaca, tetapi tidak ada baris uang keluar.');
  }
  return { items: hasil, bukan_struk: false };
}

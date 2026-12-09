// Kompresi lampiran non-foto di browser (dimuat hanya saat dibutuhkan):
//  - PDF   : tiap halaman dirender ulang (±150 dpi, JPEG) lalu disusun jadi PDF baru — dipakai hanya bila jauh lebih kecil
//  - CSV   : diubah menjadi Excel (.xlsx) terkompres, tetap bisa dibuka & difilter
//  - XLSX / DOCX / PPTX : arsip ZIP dikompres ulang tingkat maksimum + gambar JPEG di dalamnya diperkecil
//  - XLS / DOC / TXT : diunggah apa adanya (sudah kecil / format lama)
import { unzipSync, zipSync, strFromU8 } from 'fflate';
import { buildXlsx } from './xlsx.js';
import { EXT_MIME } from './db.js';

const MAX_OUT = 10 * 1024 * 1024;
const extOf = (name) => (String(name || '').toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';

export async function shrinkFile(file) {
  const ext0 = extOf(file.name) || ({ 'application/pdf': 'pdf', 'text/csv': 'csv', 'text/plain': 'txt' })[file.type] || '';
  const before = file.size;
  let bytes = new Uint8Array(await file.arrayBuffer()), ext = ext0, note = '';
  if (ext0 === 'pdf') {
    if (before > 450 * 1024) {
      try {
        const out = await shrinkPdf(bytes);
        if (out && out.length < before * 0.8) { bytes = out; note = 'PDF dikompres'; }
      } catch (e) { note = 'PDF asli — tidak bisa dikompres: ' + String((e && e.message) || e).slice(0, 120); }
    }
  } else if (ext0 === 'csv') {
    const rows = parseCsv(decodeText(bytes));
    if (rows.length) { bytes = buildXlsx([{ name: 'Data', rows }]); ext = 'xlsx'; note = 'CSV → Excel'; }
  } else if (ext0 === 'xlsx' || ext0 === 'docx' || ext0 === 'pptx') {
    try { const out = await shrinkOffice(bytes); if (out && out.length < before * 0.97) { bytes = out; note = 'dikompres'; } } catch (e) { /* file asli */ }
  } else if (['xls', 'doc', 'txt'].indexOf(ext0) < 0) {
    throw new Error('Jenis file "' + (file.name || ext0) + '" tidak didukung. Gunakan foto, PDF, Excel, CSV, Word, PowerPoint atau TXT');
  }
  if (bytes.length > MAX_OUT) throw new Error('"' + file.name + '" masih ' + (bytes.length / 1048576).toFixed(1) + ' MB setelah dikompres (maks 10 MB). Pecah file / kurangi halaman.');
  return { bytes, ext, mime: EXT_MIME[ext], before, after: bytes.length, note };
}

function decodeText(u8) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(u8).replace(/^﻿/, ''); } catch (e) { return new TextDecoder('windows-1252').decode(u8); }
}
function parseCsv(text) {
  const first = text.split(/\r?\n/, 1)[0] || '';
  const cnt = (c) => first.split(c).length - 1, d = [';', ',', '\t'].sort((a, b) => cnt(b) - cnt(a))[0];
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; continue; }
    if (ch === '"') q = true;
    else if (ch === d) { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += ch;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((c) => c !== '')).slice(0, 100000);
}

async function shrinkOffice(u8) {
  const files = unzipSync(u8);
  for (const k of Object.keys(files)) {
    if (/\/media\/[^/]+\.(jpe?g)$/i.test(k) && files[k].length > 150 * 1024) {
      try { const small = await reJpeg(files[k], 1600, 0.72); if (small && small.length < files[k].length * 0.85) files[k] = small; } catch (e) { /* biarkan */ }
    }
  }
  return zipSync(files, { level: 9 });
}
async function reJpeg(u8, max, q) {
  const bmp = await createImageBitmap(new Blob([u8], { type: 'image/jpeg' }));
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * s)); c.height = Math.max(1, Math.round(bmp.height * s));
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
  return canvasJpeg(c, q);
}
function canvasJpeg(c, q) {
  return new Promise((ok, no) => c.toBlob((b) => (b ? b.arrayBuffer().then((a) => ok(new Uint8Array(a)), no) : no(new Error('encode'))), 'image/jpeg', q));
}

// ---------- PDF ----------
let pdfjs = null;
async function loadPdfjs() {
  if (pdfjs) return pdfjs;
  const [lib, worker] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.min.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')]);
  lib.GlobalWorkerOptions.workerSrc = worker.default;
  pdfjs = lib; return lib;
}
async function shrinkPdf(u8) {
  const lib = await loadPdfjs();
  const task = lib.getDocument({ data: u8.slice(), isEvalSupported: false }), doc = await task.promise;
  const done = () => { try { return task.destroy(); } catch (e) { return null; } };
  if (doc.numPages > 60) { await done(); return null; }
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n), vp1 = page.getViewport({ scale: 1 });
    const scale = Math.min(150 / 72, 1500 / Math.max(vp1.width, vp1.height)), vp = page.getViewport({ scale });
    const c = document.createElement('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: x, viewport: vp, canvas: c }).promise;
    pages.push({ jpeg: await canvasJpeg(c, 0.62), w: c.width, h: c.height, pw: vp1.width, ph: vp1.height });
    page.cleanup(); c.width = c.height = 0;
  }
  await done();
  return writePdf(pages);
}
// PDF sederhana: 1 gambar JPEG per halaman, ukuran halaman sama dengan aslinya
export function writePdf(pages) {
  const enc = new TextEncoder(), chunks = [], offs = []; let off = 0;
  const push = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; chunks.push(b); off += b.length; };
  const n = pages.length, total = 2 + n * 3, f = (v) => Math.round(v * 100) / 100;
  push('%PDF-1.4\n%âãÏÓ\n');
  offs[1] = off; push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  offs[2] = off; push('2 0 obj\n<< /Type /Pages /Kids [' + pages.map((p, i) => (3 + i * 3) + ' 0 R').join(' ') + '] /Count ' + n + ' >>\nendobj\n');
  pages.forEach((p, i) => {
    const pid = 3 + i * 3, cid = pid + 1, iid = pid + 2, content = 'q ' + f(p.pw) + ' 0 0 ' + f(p.ph) + ' 0 0 cm /Im0 Do Q';
    offs[pid] = off; push(pid + ' 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + f(p.pw) + ' ' + f(p.ph) + '] /Resources << /XObject << /Im0 ' + iid + ' 0 R >> >> /Contents ' + cid + ' 0 R >>\nendobj\n');
    offs[cid] = off; push(cid + ' 0 obj\n<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream\nendobj\n');
    offs[iid] = off; push(iid + ' 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + p.w + ' /Height ' + p.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + p.jpeg.length + ' >>\nstream\n');
    push(p.jpeg); push('\nendstream\nendobj\n');
  });
  const xref = off;
  push('xref\n0 ' + (total + 1) + '\n0000000000 65535 f \n' + offs.slice(1).map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join(''));
  push('trailer\n<< /Size ' + (total + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
  const out = new Uint8Array(off); let p = 0; chunks.forEach((c) => { out.set(c, p); p += c.length; });
  return out;
}
export { strFromU8 };

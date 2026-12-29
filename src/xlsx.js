// Penulis/pemeriksa file Excel (.xlsx) minimal — semua sel disimpan sebagai teks (setara format "@" backup Apps Script)
import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate';

const xmlEsc = (s) => String(s == null ? '' : s)
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function colName(i) { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
function cellText(v) { const s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); return s.length > 32000 ? s.slice(0, 32000) : s; }

function sheetXml(rows) {
  const out = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0">',
    '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetData>'];
  rows.forEach((row, r) => {
    const cells = row.map((v, c) => {
      const t = cellText(v);
      return '<c r="' + colName(c) + (r + 1) + '" t="inlineStr"' + (r === 0 ? ' s="1"' : '') + '><is><t xml:space="preserve">' + xmlEsc(t) + '</t></is></c>';
    }).join('');
    out.push('<row r="' + (r + 1) + '">' + cells + '</row>');
  });
  out.push('</sheetData></worksheet>');
  return out.join('');
}

// sheets: [{name, rows:[[...],...]}]  -> Uint8Array (.xlsx)
export function buildXlsx(sheets) {
  const files = {};
  files['[Content_Types].xml'] = strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    sheets.map((s, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') + '</Types>');
  files['_rels/.rels'] = strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  files['xl/workbook.xml'] = strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
    sheets.map((s, i) => '<sheet name="' + xmlEsc(String(s.name).slice(0, 31)) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets></workbook>');
  files['xl/_rels/workbook.xml.rels'] = strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    sheets.map((s, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') +
    '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
  files['xl/styles.xml'] = strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8EAED"/><bgColor indexed="64"/></patternFill></fill></fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="2"><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="49" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1"/></cellXfs>' +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
  sheets.forEach((s, i) => { files['xl/worksheets/sheet' + (i + 1) + '.xml'] = strToU8(sheetXml(s.rows)); });
  return zipSync(files, { level: 6 });
}

const unEsc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
// Baca kembali file untuk verifikasi: {namaSheet: {rows, firstId, lastId}}
export function inspectXlsx(u8) {
  const files = unzipSync(u8), wb = strFromU8(files['xl/workbook.xml']), out = {};
  const names = Array.from(wb.matchAll(/<sheet name="([^"]*)" sheetId="(\d+)"/g)).map((m) => unEsc(m[1]));
  names.forEach((n, i) => {
    const x = strFromU8(files['xl/worksheets/sheet' + (i + 1) + '.xml']);
    const rows = Array.from(x.matchAll(/<row r="(\d+)">([\s\S]*?)<\/row>/g));
    const firstCell = (row) => { const m = row && row[2].match(/<t xml:space="preserve">([\s\S]*?)<\/t>/); return m ? unEsc(m[1]) : ''; };
    out[n] = { rows: Math.max(0, rows.length - 1), firstId: rows.length > 1 ? firstCell(rows[1]) : '', lastId: rows.length > 1 ? firstCell(rows[rows.length - 1]) : '' };
  });
  return out;
}
export function u8ToB64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
export function b64ToU8(b64) { const bin = atob(b64); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); return u8; }
export async function sha256Hex(u8) { const h = await crypto.subtle.digest('SHA-256', u8); return Array.from(new Uint8Array(h), (b) => b.toString(16).padStart(2, '0')).join(''); }
export function downloadBytes(u8, name, type) {
  const url = URL.createObjectURL(new Blob([u8], { type: type || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// Seluruh teks lembar kerja (untuk mencari path foto di file backup lama)
export function xlsxText(u8) {
  const files = unzipSync(u8);
  return Object.keys(files).filter((k) => /^xl\/worksheets\/.+\.xml$/.test(k)).map((k) => strFromU8(files[k])).join('\n');
}

// Baca laporan penjualan (.xlsx / .csv) menjadi [[baris],...] per lembar. Angka tetap bertipe number.
export function readTable(u8) {
  if (u8[0] === 0xD0 && u8[1] === 0xCF) throw new Error('File Excel lama (.xls). Simpan ulang sebagai .xlsx');
  if (!(u8[0] === 0x50 && u8[1] === 0x4B)) {
    const t = strFromU8(u8).replace(/^\uFEFF/, ''), awal = t.split(/\r?\n/, 1)[0];
    if (/^\s*</.test(t)) throw new Error('Isi file bukan Excel atau CSV');
    const p = ['\t', ';', ','].sort((a, b) => awal.split(b).length - awal.split(a).length)[0], out = [[]];
    let sel = '', q = false;
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { sel += '"'; i++; } else q = false; } else sel += c; }
      else if (c === '"') q = true;
      else if (c === p || c === '\n') { out[out.length - 1].push(sel.replace(/\r$/, '')); sel = ''; if (c === '\n') out.push([]); }
      else sel += c;
    }
    out[out.length - 1].push(sel); return [out];
  }
  const files = unzipSync(u8, { filter: (f) => /^xl\/(worksheets\/[^/]+\.xml|sharedStrings\.xml|workbook\.xml|_rels\/workbook\.xml\.rels)$/.test(f.name) && f.originalSize < 3e7 });
  const xml = (k) => new DOMParser().parseFromString(strFromU8(files[k]), 'application/xml'), tag = (n, t) => Array.from(n.getElementsByTagNameNS('*', t));
  const teks = (n) => tag(n, 't').filter((x) => x.parentNode.localName !== 'rPh').map((x) => x.textContent).join('');
  const ss = files['xl/sharedStrings.xml'] ? tag(xml('xl/sharedStrings.xml'), 'si').map(teks) : [];
  // nama lembar (v10.18): dipakai import saat satu file berisi satu lembar per tanggal
  const nama = {};
  try {
    const rel = {}; tag(xml('xl/_rels/workbook.xml.rels'), 'Relationship').forEach((r) => { rel[r.getAttribute('Id')] = 'xl/' + r.getAttribute('Target').replace(/^\/?xl\/|^\.\//, ''); });
    tag(xml('xl/workbook.xml'), 'sheet').forEach((s) => { const id = Array.from(s.attributes).find((a) => a.localName === 'id' && a.name !== 'id'); if (id) nama[rel[id.value]] = s.getAttribute('name'); });
  } catch (e) { /* tanpa nama lembar */ }
  const kunci = Object.keys(files).filter((k) => /worksheets\/[^/]+\.xml$/.test(k)).sort((a, b) => parseInt(a.replace(/\D/g, ''), 10) - parseInt(b.replace(/\D/g, ''), 10));
  const hasil = kunci.map((k) => tag(xml(k), 'row').map((r) => {
    const out = []; let kol = -1;
    tag(r, 'c').forEach((c) => {
      const ref = (c.getAttribute('r') || '').replace(/\d/g, ''), t = c.getAttribute('t'), v = tag(c, 'v')[0];
      kol = ref ? ref.split('').reduce((a, x) => a * 26 + x.charCodeAt(0) - 64, 0) - 1 : kol + 1;
      if (kol > 200) return;
      out[kol] = t === 's' ? (v ? ss[+v.textContent] : '') : t === 'inlineStr' ? teks(c) : !v ? '' : t === 'str' || t === 'e' ? v.textContent : Number(v.textContent);
    });
    return out;
  }));
  hasil.nama = kunci.map((k) => nama[k] || ''); return hasil;
}

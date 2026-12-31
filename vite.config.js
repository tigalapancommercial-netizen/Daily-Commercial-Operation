import { defineConfig, transformWithEsbuild } from 'vite';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// Sidik isi aplikasi: berubah hanya bila tampilan/kode/konfigurasi berubah, jadi unggahan yang cuma mengubah SQL atau dokumen
// tidak membuat HP toko memuat ulang. Halaman yang terbuka mencocokkannya dengan versi.json (src/pembaruan.js).
const berkas = (d) => fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap((e) => (e.isDirectory() ? berkas(path.join(d, e.name)) : [path.join(d, e.name)]));
const h = createHash('sha256');
for (const f of ['index.html', 'package.json', 'package-lock.json', ...berkas('src'), ...berkas('public')]) if (fs.existsSync(f)) h.update(f).update(fs.readFileSync(f));
h.update([process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_PUBLISHABLE_KEY, process.env.VITE_GOOGLE_API_KEY, process.env.DCO_BUILD_UJI].join('|'));
const build = h.digest('hex').slice(0, 16), versi = JSON.parse(fs.readFileSync('package.json', 'utf8')).version;

// v10.22: skrip dan gaya di dalam index.html dirapatkan (hanya spasi & komentar, nama fungsi tetap), dan sambungan ke Supabase dibuka lebih awal.
async function rapatkan(html) {
  const asal = /^https:\/\/[\w.-]+/.exec(process.env.VITE_SUPABASE_URL || ''), bagian = [];
  for (const m of html.matchAll(/<(script|style)>([\s\S]*?)<\/\1>/g)) {
    const js = m[1] === 'script', r = await transformWithEsbuild(m[2], js ? 'inline.js' : 'inline.css', { loader: js ? 'js' : 'css', target: js ? 'es2019' : undefined, minifyWhitespace: true, legalComments: 'none', charset: 'utf8', sourcemap: false });
    bagian.push([m.index, m[0].length, '<' + m[1] + '>' + r.code.trim() + '</' + m[1] + '>']);
  }
  for (const [i, n, t] of bagian.reverse()) html = html.slice(0, i) + t + html.slice(i + n);
  return asal ? html.replace('<link rel="preconnect"', () => '<link rel="preconnect" href="' + asal[0] + '" crossorigin>\n<link rel="preconnect"') : html;
}

// Base path harus sama dengan sub-path GitHub Pages (diisi workflow: /Daily-Commercial-Operation/).
// Saat lokal tetap '/'.
export default defineConfig(({ command }) => ({
  base: process.env.GITHUB_PAGES_BASE || '/',
  define: { __DCO_BUILD__: JSON.stringify(command === 'build' ? build : ''), __DCO_VERSI__: JSON.stringify(versi) },
  plugins: [{ name: 'dco-rapat', apply: 'build', transformIndexHtml: { order: 'post', handler: rapatkan } }, { name: 'dco-versi', generateBundle() { this.emitFile({ type: 'asset', fileName: 'versi.json', source: JSON.stringify({ v: build, versi, terbit: new Date().toISOString() }) }); } }],
  build: { target: 'es2019', sourcemap: false, chunkSizeWarningLimit: 900 },
}));

#!/usr/bin/env python3
"""Membuat file uji lampiran (PDF besar hasil scan, PDF kecil, CSV, DOCX bergambar, JPEG besar, EXE palsu)."""
import os, random, io
from PIL import Image, ImageDraw, ImageFilter
D = os.path.join(os.path.dirname(__file__), 'fixtures'); os.makedirs(D, exist_ok=True)
random.seed(7)
def page(n, w=1700, h=2200):
    im = Image.new('RGB', (w, h), (250, 250, 247)); g = ImageDraw.Draw(im)
    g.rectangle([100, 120, w - 100, 260], fill=(30, 64, 175)); g.text((130, 170), 'LAPORAN STOK TOKO - HALAMAN %d' % n, fill=(255, 255, 255))
    for i in range(40): g.text((130, 320 + i * 34), ('Baris %02d  SKU-%05d  Kaos Polos Hitam  Qty %3d  Rp %d' % (i, random.randint(1, 99999), random.randint(1, 300), random.randint(10, 999) * 1000)), fill=(20, 20, 20))
    ph = Image.effect_noise((w - 200, 700), 60).convert('RGB').filter(ImageFilter.GaussianBlur(1.2))
    ph = Image.blend(ph, Image.linear_gradient('L').resize((w - 200, 700)).convert('RGB'), 0.5); im.paste(ph, (100, 1700 - 300))
    return im
pages = [page(i + 1) for i in range(4)]
pages[0].save(os.path.join(D, 'scan_besar.pdf'), save_all=True, append_images=pages[1:], quality=95, resolution=200)
small = Image.new('RGB', (600, 800), 'white'); ImageDraw.Draw(small).text((40, 40), 'Surat kecil', fill='black'); small.save(os.path.join(D, 'surat_kecil.pdf'), quality=80)
open(os.path.join(D, 'data_stok.csv'), 'w', encoding='utf-8').write('SKU;Nama;Qty;Harga\n' + '\n'.join('SKU-%05d;"Kaos ""Polos"" %d";%d;%d' % (i, i, i % 50, 75000 + i) for i in range(1, 3001)))
from docx import Document; from docx.shared import Inches
big = Image.effect_noise((2400, 1800), 40).convert('RGB'); bb = io.BytesIO(); big.save(bb, 'JPEG', quality=97); bb.seek(0)
doc = Document(); doc.add_heading('Berita Acara', 1); doc.add_paragraph('Lampiran foto kejadian.'); doc.add_picture(bb, width=Inches(6)); doc.save(os.path.join(D, 'berita_acara.docx'))
ph = Image.effect_noise((2400, 1800), 30).convert('RGB').filter(ImageFilter.GaussianBlur(0.8)); ph.save(os.path.join(D, 'foto_besar.jpg'), quality=96)
open(os.path.join(D, 'virus.exe'), 'wb').write(b'MZ' + os.urandom(2048))
for f in sorted(os.listdir(D)): print('%-18s %8.0f KB' % (f, os.path.getsize(os.path.join(D, f)) / 1024))

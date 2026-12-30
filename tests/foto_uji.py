"""Foto uji dengan catatan waktu kamera (EXIF DateTimeOriginal), karena v10.20 menolak foto Galeri yang lama atau tanpa catatan waktu."""
import io, datetime
from PIL import Image
WITA = datetime.timezone(datetime.timedelta(hours=8))
def foto(isi, menit=0, fmt='JPEG', zona=True, exif=True):
    """isi = path atau bytes; menit = umur foto. zona=False: tanpa OffsetTimeOriginal (jam lokal perangkat)."""
    im = Image.open(io.BytesIO(isi) if isinstance(isi, bytes) else isi).convert('RGB'); o = io.BytesIO(); e = Image.Exif()
    t = datetime.datetime.now(WITA if zona else None) - datetime.timedelta(minutes=menit); s = {0x9003: t.strftime('%Y:%m:%d %H:%M:%S')}
    if zona: s[0x9011] = '+08:00'
    e[0x8769] = s; e[0x010F] = 'UJI'
    im.save(o, fmt, quality=92, **({'exif': e} if exif else {})); return o.getvalue()
def berkas(isi, menit=0, nama='1000012345.jpg', **k): return {'name': nama, 'mimeType': 'image/jpeg', 'buffer': foto(isi, menit, **k)}

# Verifikasi kandidat publik

Gunakan instalasi lokal bersih dengan dependensi pengembangan dan Chrome. Dari root proyek setelah menyiapkan lingkungan dan kunci uji sesuai [panduan](INSTALL.md), jalankan perintah berikut.

~~~sh
composer install --no-interaction --prefer-dist
npm ci
node contracts/templates/generate.mjs --check
npm run check
npm test
npm run build
php artisan route:list
php vendor/bin/phpunit
php -S 127.0.0.1:8080 -t public
~~~

Pada terminal kedua tetapkan QA_URL ke http://127.0.0.1:8080. Di PowerShell gunakan `$env:QA_URL='http://127.0.0.1:8080'`. Jalankan masing-masing tes dengan Node dari root yang sama.

~~~sh
node tests/browser/privacy.mjs
node tests/browser/isolation.mjs
node tests/browser/reflow.mjs
node tests/browser/lifecycle.mjs
node tests/browser/resources.mjs
~~~

## Penggantian tes akun

| Skenario sebelumnya | Cakupan saat ini |
|---|---|
| AccessTest · pembatas login dan larangan provisioning tamu | Metode lama tidak terdaftar, termasuk login, sesi, admin dan mutasi. Limiter tidak berlaku karena handler sudah ditiadakan. |
| AccessTest · pembuatan, rotasi dan digest historis | Tes rute mutasi tidak tersedia. Aturan penerbitan kode hanya relevan di edisi lama. |
| AccessTest · status, masa aktif dan role pelanggan | AccessTest dan DualAccessTest memeriksa akses sama dengan dan tanpa cookie usang. |
| DualAccessTest · larangan tamu, satu sesi dua mode, Owner | Hanya tiga rute baca, halaman publik, respons identik, tanpa identitas, sesi, query maupun cookie baru. Header tetap diuji. |
| DualAccessTest · dicabut, dinonaktifkan, kedaluwarsa | Lifecycle memeriksa tab, fokus, pemulihan, pesan logout lama dan isolasi hasil tertunda. Pencabutan akun tidak berlaku. |
| revocation.mjs | lifecycle.mjs dan isolation.mjs menahan hasil Worker, membatalkan, memulai ulang dan berpindah mode. Uji admin pensiun bersama fungsi itu. |
| isolation.mjs | Draf per mode/profil, akses antartab, kunci lama tidak tersentuh, storage ditolak, penuh, rusak, backward/forward dan muat ulang. |
| privacy.mjs | Marker sintetis, permintaan, log, clipboard, persetujuan, pratinjau, checksum, peringatan dan hasil kedaluwarsa. |
| reflow.mjs dan resources.mjs | Tanpa langkah login. Keyboard, fokus, lebar layar, chunk gagal, BOM/CRLF, ukuran dan kasus 48/120 milestone tetap diperiksa. |
| dpis.test.ts · interpolasi lama | JSONL, severity dan nilai literal. prompt.test.ts mencakup dua bahasa serta urutan tindakan. |

Berkas contracts/PAKET_PENGARAHAN.zip dan contracts/PROMPT_EKSEKUSI.txt adalah fixture golden compiler historis 1.0.1 yang dibutuhkan package.test.ts. Keduanya berbeda dari paket pengarahan implementasi dan tidak disajikan melalui public/. Hasil VALID hanya menyatakan pemeriksaan struktur. Laporan A/B dan bukti build ada di luar paket web.

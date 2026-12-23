# Pemasangan dan pemulihan · MINIMUM-1

Kandidat teknis. Publikasi memerlukan persetujuan tersendiri. Gunakan direktori rilis baru di luar document root dan pastikan SHA-256 arsip sama dengan berkas pendampingnya. Ekstrak tanpa menimpa instalasi lama.

## Persiapan

- Siapkan PHP ^8.3 sesuai composer.json, Composer 2 dan ekstensi yang diwajibkan lockfile. Lingkungan uji memakai PHP 8.4, mbstring, fileinfo, openssl, curl, zip dan XML. Jalankan pemeriksaan platform tanpa mengabaikan syarat. Tidak diperlukan driver PostgreSQL, database operasional, migrasi, antrean, akun ataupun proses Node saat melayani trafik.
- Arsip menyertakan **public/build** dan **public/build/manifest.json** dari sumber yang sama. **vendor** dan **node_modules** tidak disertakan. Pasang dependensi PHP dari lockfile. Untuk membangun ulang aset di lingkungan build gunakan Node 24 dan npm 11 dengan package-lock.json.
- Beri proses PHP izin baca aplikasi dan izin tulis hanya pada direktori runtime yang diperlukan, termasuk storage dan bootstrap/cache. Arahkan document root hanya ke **public/**. Untuk Apache gunakan rewrite yang disediakan. Untuk server lain arahkan jalur yang tidak cocok berkas statis ke public/index.php. Jangan sajikan root proyek, arsip, .env atau laporan.
- Dari root rilis yang baru, salin .env.example ke .env hanya jika tujuan belum ada. Pada PowerShell gunakan `Copy-Item .env.example .env`. Tetapkan APP_ENV=production, APP_DEBUG=false, APP_URL ke URL HTTPS tujuan, CACHE_STORE=file, SESSION_DRIVER=array dan QUEUE_CONNECTION=sync. Gunakan APP_KEY unik dari pengelola rahasia operator atau buat sekali pada instalasi baru seperti di bawah. Jangan menampilkan atau menyertakan kunci itu dalam rilis. Pertahankan kunci rilis lama secara terpisah.

~~~sh
composer install --no-dev --no-interaction --prefer-dist --optimize-autoloader
composer check-platform-reqs --no-dev
php artisan key:generate --force
php artisan config:cache
php artisan route:list
~~~

Lewati key:generate jika kunci sudah disediakan operator. Untuk uji lokal gunakan APP_URL=http://127.0.0.1:8080, lalu jalankan `php -S 127.0.0.1:8080 -t public` pada loopback. Server bawaan PHP hanya untuk pengujian. Gunakan HTTPS untuk clipboard di lingkungan publik.

### Membangun ulang aset di direktori build terpisah

~~~sh
npm ci
node contracts/templates/generate.mjs --check
npm run check
npm test
npm run build
~~~

Pastikan manifest merujuk ke chunk yang ada. Sertakan semua aset hasil build bersama manifest dan sumber yang sama. Jangan mencampur Worker atau JS dari dua rilis. Rangkaian lengkap untuk lingkungan pengembangan ada di [VERIFICATION.md](VERIFICATION.md).

### Pemeriksaan setelah instalasi

1. Buka / dan pastikan hanya satu pengalihan 302 ke /workspace. Segarkan /workspace/heavy langsung. Keduanya harus merespons 200 tanpa cookie sesi baru. /admin, /admin/accounts dan /session harus 404. Ulangi dengan cookie dan profil lama. Pastikan tidak ada permintaan sesi atau aset yang gagal.
2. Di LIGHT impor TXT sintetis, simpan draf, muat ulang dan muat draf manual. Proses dan unduh kedua berkas. Di HEAVY cek salin Standardisasi, contoh tidak valid dan salin Perbaikan. Impor koreksi dan tinjau perubahan sebelum menyetujui. Periksa peringatan dan lanjutkan unduhan hanya bila sah.
3. Cocokkan TXT dengan EXECUTION_PROMPT.txt dalam ZIP. Pastikan perubahan isi membuat hasil lama tidak dapat diunduh. Pastikan profil lama tidak menampilkan draf akun.

## Pembaruan dan rollback

Catat versi rilis, hash arsip, jalur rilis aktif, konfigurasi lokal, vendor, aset dan manifest. Pertahankan rilis sebelumnya secara utuh. Siapkan kandidat di direktori terpisah, susun ulang cache konfigurasi di lokasi target lalu periksa kedua mode di lingkungan uji. Jangan menghapus tabel lama, menjalankan migrasi, menyalin draf akun atau mengubah domain.

Jika pemeriksaan gagal, hentikan perpindahan. Pada lingkungan yang diizinkan, kembalikan penunjuk rilis ke direktori sebelumnya secara utuh, pulihkan konfigurasi dan vendor pasangannya, bangun ulang cache konfigurasi bila perlu, segarkan proses PHP dan muat ulang browser. Bandingkan manifest dan Worker dengan catatan rilis tersebut. Jalankan ulang pemeriksaan sesuai perilaku rilis yang dipulihkan. Simpan bukti kegagalan untuk diperbaiki sebelum mencoba lagi.

Kembali ke versi akun memerlukan APP_KEY lama, konfigurasi auth dan sesi terdahulu, driver PostgreSQL, layanan database beserta data dan skema yang sesuai. Verifikasi ketersediaannya terlebih dahulu. Uji sintetis lokal hanya membuktikan mekanisme pergantian rilis. Tidak ada perubahan lalu lintas atau pemulihan data produksi dalam prosedur uji ini.

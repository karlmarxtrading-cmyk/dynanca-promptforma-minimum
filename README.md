# DYNANCA PromptForma Web · MINIMUM-3

Kandidat publik berbasis aplikasi 1.1.0. Buka **/workspace** untuk LIGHT atau **/workspace/heavy** untuk HEAVY. Halaman awal mengarahkan Anda ke LIGHT. Keduanya dapat digunakan tanpa akun. Pemrosesan dokumen berlangsung di browser. Penerimaan mutu prompt masih menunggu evaluasi model dan peninjauan independen.

[Pemasangan dan pemulihan](docs/INSTALL.md) · [Pengujian](docs/VERIFICATION.md) · [English guide](docs/USAGE.en.md) · [Asal naskah](contracts/templates/README.md) · [Komponen](docs/NOTICES.md)

## LIGHT · Dari prompt ke hasil

1. Tulis atau tempel prompt bebas, atau pilih berkas UTF-8 MD/TXT hingga 10 MiB. Pilih ID/EN untuk bahasa petunjuk. Isi sumber tetap dalam bahasa aslinya.
2. Pilih **Pecah Menjadi Milestone**. Pemroses lokal memakai pola instruksi, objek pekerjaan, urutan, dan dependensi. Ia mengenali penanda DPIS jika ada. Pengelompokan dan catatan pertentangan bersifat heuristik. Periksa ringkasan dan rujuk teks asli jika ada ambiguitas.
3. Unduh **PAKET_PENGARAHAN.zip** dan **PROMPT_EKSEKUSI.txt** secara terpisah. Berikan keduanya kepada agen pelaksana. ZIP berisi teks saat diproses di `SOURCE/ORIGINAL_PROMPT.md` atau `.txt`, instruksi global, berkas per milestone, petunjuk mulai, manifest dan salinan identik TXT. Jika Anda menyunting prompt, hanya versi di editor yang ikut diekspor.

## HEAVY · Dari dokumen DPIS ke paket terverifikasi

DPIS 1.0 adalah kontrak input internal DYNANCA. OpenAI, GitHub dan industri tidak menetapkannya sebagai standar resmi. Nama bagian dan penanda tetap mengikuti [kontrak DPIS](contracts/DPIS.md). Gunakan **Bantuan** untuk melihat panduan saat bekerja.

1. Buka `/workspace/heavy`. Tulis, tempel, impor MASTER.md atau TXT UTF-8 hingga 10 MiB, atau pilih **Muat contoh**. Jika baru memiliki prompt bebas, pilih **Salin Prompt Standardisasi**. Berikan petunjuk itu dan sumber yang aman dibagikan kepada AI pilihan Anda. Periksa kebijakan privasinya dan bandingkan MASTER.md hasilnya dengan sumber sebelum diimpor. Aplikasi hanya menyalin petunjuk.
2. Pilih ID atau EN untuk bahasa petunjuk paket. Sumber tidak diterjemahkan. Buka **Anggaran konteks** bila ingin peringatan untuk tahap yang melebihi target. Estimasi memakai gpt-tokenizer 4.1.2 dengan cl100k_base. Sisakan ruang untuk histori, instruksi sistem, berkas proyek, keluaran alat dan jawaban agen.
3. Pilih **Validasi & Kompilasi**. Jika struktur keliru, periksa kode, bagian, baris dan kolom. Sunting salinan kerja atau gunakan **Salin Prompt Perbaikan** yang memuat diagnosis aktual, lalu **Impor perbaikan**. Selesaikan Open Issues dengan fakta yang sah. Konfirmasi peringatan tidak bisa melewati kesalahan atau kegagalan integritas.
4. Tinjau perbedaan dan konfirmasikan perubahan sebelum kompilasi. Impor berkas mempertahankan byte asli, termasuk BOM dan akhir baris. Untuk pengetikan, acuan awal dibentuk saat draf pertama disimpan atau dokumen pertama kali divalidasi. Salinan kerja yang berubah ikut diekspor sebagai `SOURCE/COMPILED_INPUT.md` bersama sumber asli dan `VALIDATION/EDIT_LOG.json`. **Materi yang dihapus dari salinan kerja tetap ada dalam sumber asli.** Periksa keduanya sebelum berbagi.
5. Buka rincian untuk memeriksa dependensi, REQ dan AC, peta sumber, estimasi token, memori proyek, atau isi berkas. Tampilan teks tersedia untuk semua berkas. Pratinjau Markdown dibatasi untuk dokumen pendek dan menonaktifkan HTML, gambar serta tautan aktif. Konfirmasi peringatan setelah ditinjau.
6. Unduh ZIP dan TXT dari hasil yang sama. Setelah menyunting, kompilasi ulang. Mengganti bahasa antarmuka mempertahankan hasil saat ini. Kompilasi ulang bila bahasa paket juga perlu diubah.

### Menggunakan hasil

Compiler HEAVY 1.1.0 menggunakan [format paket 1.0](contracts/PACKAGE.md) dan [template eksekusi 1.0](contracts/templates). Aplikasi membaca kembali ZIP di browser, memeriksa struktur, integritas dan hubungan antarberkas sebelum menawarkan unduhan. Batas paket adalah 10.000 entri dan 100 MiB sebelum kompresi. Dokumen sangat padat bisa mencapai batas pemrosesan lebih awal. Hash membuktikan kecocokan byte. Tinjau sendiri makna, ketuntasan persyaratan, dan referensi eksternal.

Berikan kedua unduhan kepada agen. Ekstrak di direktori terpisah. Verifikasi jalur, identitas paket, sumber, SHA256SUMS serta kecocokan TXT. Ikuti START_HERE.md. Simpan benih PROJECT_MEMORY tetap utuh. Salin sekali ke .promptforma/<packageId>/ privat dalam ruang kerja terpisah dari arsip dan public/. Catat versi, bukti dan keputusan secara atomik di sana. Gunakan kembali bukti sah dari revisi yang sama. Batas peringatan bawaan HEAVY 8.192 token dan LIGHT 4.096 token. Lampiran wajib tetap harus dibaca dan dihitung terpisah. Lihat [panduan](docs/INSTALL.md).


### Draf dan privasi

Pilih **Simpan draf di browser** untuk menyimpan satu draf per mode dan profil browser. Menyimpan akan menimpa draf mode itu. **Muat draf** memulihkannya atas permintaan. **Hapus draf** hanya menghapus draf mode aktif. Aplikasi tidak menyinkronkan atau mengenkripsi draf. Pengguna profil yang sama dapat membaca dan menghapusnya. Draf akun lama berada di penyimpanan terpisah dan tidak diimpor. Simpan sebelum memuat ulang atau meninggalkan halaman.

Periksa izin dan isi berkas sebelum membagikannya. Perbaikan menyertakan data diagnosis seperti lokasi, nilai yang diharapkan dan nilai aktual, yang dapat berisi bagian kecil dari materi. Teks editor dan daftar isu tidak disertakan otomatis. Aplikasi tidak menghubungi penyedia AI.

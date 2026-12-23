# Naskah HEAVY · MINIMUM-1

Sumber tunggal naskah baru ada di **source.json**. Blok S, R, K dan K-ATX mengikuti bagian M03 dan M04 PRD MINIMUM. Tabel tindakan memakai baris DPIS-001 sampai DPIS-016 dari M04. Properti baseline menyimpan asal tujuh berkas terdahulu. Tiga aset yang tetap digunakan persis dari versi itu ialah GOLDEN_INPUT_DPIS.md dan kedua GENERATED_EXECUTION_PROMPT. Versi compiler serta format paket tetap.

Dari root aplikasi, jalankan `node contracts/templates/generate.mjs` untuk menghasilkan empat TXT, src/templates.json, src/repair-actions.json dan PROVENANCE.json. Opsi `--check` membandingkan hasil tanpa menulis. Setiap blok memakai UTF-8 tanpa BOM, dua LF antarbagiannya dan satu LF penutup. Ubah hanya sumber tunggal untuk revisi berikutnya dan catat asal serta versi yang benar.

- Standardisasi menyatukan S, K dan K-ATX dalam bahasa instruksi aktif.
- Perbaikan memakai R, K dan K-ATX. src/engine/repair.ts menambahkan tindakan menurut urutan pertama setiap kode lalu data JSONL per diagnosis, termasuk pengulangan. Lokasi berupa baris dan kolom awal serta akhir bila ada. Pesan berasal dari katalog validator. Kode asing tidak menerima tindakan buatan.
- UI hanya menawarkan Perbaikan bila ada diagnosis DPIS selain peringatan. Sumber aktif tetap diberikan secara manual. Setelah perubahan, validasi ulang dan tinjau diff. Isu yang belum terjawab tetap memblokir ekspor.

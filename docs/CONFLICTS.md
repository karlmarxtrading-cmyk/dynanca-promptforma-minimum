# Konflik pada validasi HEAVY

Validasi membaca aturan eksplisit dalam paragraf dan daftar Markdown, termasuk saat Open Issues berisi NONE. Seluruh proses berlangsung di Worker browser. Tidak diperlukan akun, jaringan tambahan atau model.

Contoh yang memblokir ekspor dengan DPIS-012

- Wajib hanya VENDOR-X. Wajib hanya VENDOR-Y.
- Only vendor A is mandatory. Must not use vendor A.
- Login wajib. Login dilarang.
- Port harus 8080. Port harus 9090.
- The server must save receipts. The server must not save receipts.

Periksa kedua lokasi pada diagnosis. Pertahankan aturan asli sampai pemilik memberi keputusan. Perbaiki aturan yang bertentangan, catat bukti keputusan dan jalankan validasi lagi. Mengganti daftar isu dengan NONE saja tidak menghilangkan konflik yang terdeteksi.

Aturan global berlaku di semua milestone. Dua milestone boleh memiliki keputusan lokal berbeda. Dua kewajiban memakai vendor tanpa kata eksklusif dapat berlaku bersama. Pernyataan bersyarat, contoh, kutipan, kode, kriteria penerimaan, dependensi dan pertanyaan dipisahkan dari perbandingan aktif.

Pemeriksaan mencocokkan bentuk bahasa Indonesia dan Inggris yang terdaftar di src/engine/conflicts.ts. Batas per klausa 512 unit UTF-16. Tinjau manual kalimat panjang, tabel, kesetaraan satuan, cakupan tersirat, parafrasa dan pengecualian. Hasil tanpa diagnosis tidak membuktikan konsistensi semua kalimat bebas. LIGHT hanya mengemas sumber. Pengguna tetap menentukan keputusan dan memeriksa makna.

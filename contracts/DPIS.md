## 7. DPIS — Dynanca Prompt Input Standard v1.0

DPIS merupakan **standar internal Dynanca**, bukan standar resmi OpenAI atau industri. Versi 1.0 adalah kontrak publik input bagi compiler. Format berikut merupakan elaborasi operasional dari struktur yang disepakati agar pengembang tidak menebak aturan parsing. File `.txt` dan paste diperlakukan sebagai teks Markdown dengan aturan yang sama.

### 7.1 Prinsip format

- Satu dokumen UTF-8 terstruktur, tanpa pembungkus Markdown fence untuk keseluruhan dokumen.
- Marker versi wajib: `<!-- DPIS: 1.0 -->` sebagai baris nonkosong pertama (BOM opsional). Marker diperiksa dari sumber, bukan dari preview HTML.
- Nama bagian dan label struktural memakai English tetap; isi bebas berbahasa Indonesia, Inggris, atau bahasa lain. ID/EN UI tidak berarti source diterjemahkan.
- H1 dan H2 yang berada dalam fenced code, indented code, blockquote, atau contoh literal tidak dihitung sebagai struktur dokumen. Parser harus membaca AST dan level nesting, bukan regex atas seluruh isi.
- Header wajib menggunakan bentuk ATX (`#`, `##`) dengan kapitalisasi persis seperti kontrak; top-level Setext atau header alternatif untuk bagian wajib tidak diterima sebagai DPIS. Isi bagian boleh memakai CommonMark/GFM, termasuk tabel, daftar, code block dan heading subbagian yang tidak melanggar grammar.
- Tidak ada pembatasan bisnis bahwa jumlah milestone harus sepuluh. Jumlah ditentukan dari pekerjaan oleh AI/pengguna; batas teknis sumber daya di §15.
- Jangan memasukkan komentar percakapan AI, tawaran lanjutan, label `Here is...`, atau teks di luar struktur.

### 7.2 Struktur H1 dan H2 wajib

Urutan H1 berikut bersifat normatif. `# MILESTONE ...` muncul minimal satu kali, kontigu di antara `PRODUCT PRESERVATION` dan `GLOBAL ACCEPTANCE CRITERIA`.

```markdown
<!-- DPIS: 1.0 -->
# MASTER CONTRACT

[Project identity, purpose, scope and relevant facts.]

## Open Issues
NONE

# PROJECT OBJECTIVES

# GLOBAL REQUIREMENTS

# GLOBAL EXECUTION RULES

# PRODUCT PRESERVATION

# MILESTONE M00

## Objective
## Dependencies
## Execution Instructions
## Constraints
## Deliverables
## Acceptance Criteria

# MILESTONE M01

## Objective
## Dependencies
## Execution Instructions
## Constraints
## Deliverables
## Acceptance Criteria

# GLOBAL ACCEPTANCE CRITERIA

# PROJECT MEMORY REQUIREMENTS

# FINAL DELIVERABLES

# ABSOLUTE STOP CONDITION
```

Kerangka di atas hanya ilustrasi urutan; heading kosong bukan dokumen valid. Contoh lengkap terdapat di §8.

| Bagian | Cardinality / isi |
|---|---|
| MASTER CONTRACT | Tepat 1; identitas/tujuan/scope dan fakta sumber, nonkosong; memuat `## Open Issues` tepat 1 |
| Open Issues | Literal `NONE` atau daftar isu yang belum terpecahkan; isu yang belum selesai memblokir ekspor paket valid |
| PROJECT OBJECTIVES | Tepat 1; nonkosong |
| GLOBAL REQUIREMENTS | Tepat 1; requirement deklaratif atau `NONE` jika seluruh requirement berada pada bagian lain |
| GLOBAL EXECUTION RULES | Tepat 1; aturan berlaku lintas milestone; `NONE` hanya jika memang tidak ada aturan sumber |
| PRODUCT PRESERVATION | Tepat 1; batas preservasi atau `NONE` bila tidak relevan |
| MILESTONE Mxx | Minimal 1; enam H2 wajib dalam urutan yang ditetapkan; tidak ada H2 tambahan pada milestone |
| GLOBAL ACCEPTANCE CRITERIA | Tepat 1; minimal satu acceptance criterion global |
| PROJECT MEMORY REQUIREMENTS | Tepat 1; nonkosong; ketentuan sumber atau template kerja standar yang jelas sebagai aturan proses |
| FINAL DELIVERABLES | Tepat 1; nonkosong |
| ABSOLUTE STOP CONDITION | Tepat 1; nonkosong; kriteria berhenti dan penanganan blocker |

H2 selain `Open Issues` boleh digunakan untuk detail dalam bagian global jika tidak ambigu. H3–H6 dan konten Markdown lain dapat berada di dalam bagian yang sah. Untuk milestone, hanya keenam H2 yang ditentukan; rincian menggunakan H3 atau lebih dalam. `NONE` hanya dipakai sebagai isi tunggal bagian yang memperbolehkannya, bukan string bebas sebagai substitusi requirement wajib.

### 7.3 Milestone ID dan dependensi

- Format canonical `M00`, `M01`, … `M99`, `M100`, dst.; paling sedikit dua digit, tanpa leading zero tambahan. ID berurutan mulai `M00` sesuai urutan sumber. Tidak boleh duplikat, negatif, atau melompat.
- `## Dependencies` berisi literal `NONE` atau bullet list Markdown dengan satu ID milestone per item, misalnya `- M00`. ID harus ada, unik dalam daftar, bukan diri sendiri, dan mendahului milestone yang menyatakan dependensi.
- Engine membangun DAG dan memvalidasi referensi, self-dependency, cycle dan urutan. Dengan aturan hanya menunjuk milestone sebelumnya, forward reference invalid; pemeriksaan cycle tetap dilakukan atas graf yang berhasil dibaca agar diagnosis jelas.
- Eksekusi default berurutan, bukan paralel. `NONE` berarti tidak ada prasyarat eksplisit; tidak berarti agent boleh melompati urutan atau aturan global. Engine tidak menambah dependensi yang tidak dideklarasikan.
- Setiap `Objective`, `Execution Instructions`, `Deliverables` dan `Acceptance Criteria` harus bermakna nonkosong; `Constraints` boleh `NONE` bila tidak ada batasan lokal tambahan. Aturan global tetap berlaku.

### 7.4 Requirement dan acceptance criterion yang dapat ditelusuri

**Default rancangan format identitas** (memperjelas gagasan Requirement Traceability dari sumber):

```markdown
- [REQ-0001] Pertahankan seluruh aset asli.
- [REQ-0002] Jangan melakukan deployment tanpa persetujuan.
- [AC-0001] [COVERS: REQ-0001, REQ-0002] Buktikan aset tetap utuh dan tidak ada deployment.
```

Aturan:

1. Requirement dideklarasikan melalui awal bullet list `- [REQ-NNNN]` dengan angka minimal empat digit, canonical, positif, dan unik lintas dokumen. Nomor tidak harus kontigu agar revisi tidak memaksa renumbering. Contoh `REQ-0001`, `REQ-10000`. Isi deklarasi harus nonkosong. ID bukan nomor urut node parser.
2. Tempat deklarasi: bagian `GLOBAL REQUIREMENTS`, `GLOBAL EXECUTION RULES`, `PRODUCT PRESERVATION`, `PROJECT MEMORY REQUIREMENTS`, `FINAL DELIVERABLES`, `ABSOLUTE STOP CONDITION`, atau H2 milestone `Execution Instructions`, `Constraints`, `Deliverables`. Konten deskriptif dalam bagian lain tetap dipertahankan; kewajiban baru yang eksplisit harus dideklarasikan di lokasi yang sesuai.
3. Requirement yang sama dideklarasikan sekali; jika perlu dirujuk dari bagian lain, gunakan teks `REF: REQ-0001` dalam konteks yang jelas. Engine memvalidasi token referensi eksplisit pada prose/list yang dikenali, bukan contoh literal dalam code block. Tidak menganggap setiap penyebutan biasa sebagai deklarasi atau referensi.
4. Acceptance criterion dideklarasikan melalui `- [AC-NNNN] [COVERS: REQ-0001, REQ-0002] teks kriteria` pada `GLOBAL ACCEPTANCE CRITERIA` atau `## Acceptance Criteria` milestone. ID AC canonical, positif, unik; minimal satu requirement yang sudah dideklarasikan, tanpa duplikasi dalam COVERS. Cakupan boleh merujuk requirement global atau lokal yang relevan; tidak membuat requirement baru.
5. Setiap milestone mempunyai minimal satu AC; setiap requirement eksplisit dalam dokumen harus tercakup oleh minimal satu AC, dan setiap requirement memiliki lokasi sumber serta lokasi keluaran. Minimal satu requirement dideklarasikan dalam dokumen. Acceptance coverage memeriksa hubungan deklaratif, bukan apakah pengujian tersebut memadai secara semantik.
6. Engine tidak menetapkan status requirement berdasarkan makna, tidak menambah angka/target hasil, dan tidak mengklaim seluruh kewajiban semantik telah teridentifikasi. Isi yang belum bertag tetap dipetakan dan dipertahankan; apabila format penanda tampak rusak atau deklarasi tidak terpetakan, diagnosis eksplisit wajib diberikan.
7. `Open Issues` dipakai untuk konflik sumber, fakta yang kurang, keputusan material yang belum diberikan, atau kebutuhan yang tidak dapat dijabarkan tanpa menebak. Ketika ada isu terbuka, tampilkan isinya dan minta pengguna menyelesaikannya. Jangan mengubahnya menjadi `NONE` secara otomatis.

### 7.5 Input states dan kebijakan validasi

| Status | Arti | Ekspor paket eksekusi |
|---|---|---|
| EMPTY | Belum ada dokumen | Tidak |
| UNVALIDATED | Input baru/berubah | Tidak |
| INVALID | Pelanggaran struktur, ID, referensi, coverage, versi, encoding atau resource limit | Tidak |
| BLOCKED | Struktur dapat dibaca tetapi ada isu terbuka atau kegagalan integritas/keamanan | Tidak |
| VALID_WITH_WARNINGS | Struktur lolos, warning nonblocking misalnya estimasi token di atas target pengguna atau referensi aset proyek eksternal | Setelah review/konfirmasi warning |
| VALID | Semua validasi struktural dan integritas pra-ekspor lulus | Ya, dengan lisensi sah |
| EXPORTED | ZIP tersimpan dan verifikasi pasca-pembuatan lulus | Tampilkan hasil aktual |

Status valid hanya berlaku terhadap input snapshot, versi engine, konfigurasi dan hasil verifikasi yang terkait. Setelah edit, status kembali UNVALIDATED. `VALID` tidak berarti proyek pengguna layak produksi atau acceptance criteria sudah PASS.

---


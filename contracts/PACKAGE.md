## Ekspor web HEAVY 1.1.0

DPIS, format paket dan template acuan tetap versi 1.0. Compiler 1.1.0 memperjelas pemulihan konteks, pencocokan paket dan laporan verifikasi. Fixture ZIP/TXT di direktori ini tetap merekam keluaran 1.0.1. Pengujian membandingkan byte yang tetap, memeriksa kompatibilitas fixture tersebut dan mengunci hash ZIP baru secara terpisah.

Di web, worker membangun arsip dalam memori dan membukanya kembali sebelum menyediakan dua unduhan terpisah. Browser mengelola lokasi, benturan nama dan penyimpanan akhir. Aplikasi tidak membaca ulang disk pengguna. Ketentuan dialog berkas desktop di bawah merupakan referensi historis. Sesi akun yang sah memberikan akses ke kedua mode.

## Penyesuaian ekspor 1.0.1

Aplikasi menyimpan PAKET_PENGARAHAN.zip dan PROMPT_EKSEKUSI.txt bersama. TXT identik dengan EXECUTION_PROMPT.txt di dalam ZIP. Keduanya mengarah ke paket yang sama lewat sourceSha256 pada MANIFEST.json. Template PRD dipertahankan setelah petunjuk pencocokan. Nama MILESTONE_EXECUTION.zip dalam salinan kontrak asli berikut hanya berlaku pada contoh historis.

## 12. Kontrak paket keluaran — Professional Milestone Execution ZIP

### 12.1 Struktur canonical package v1

```text
MILESTONE_EXECUTION.zip
├── AGENTS.md
├── EXECUTION_PROMPT.txt
├── START_HERE.md
├── MANIFEST.json
├── CONTRACT/
│   ├── MASTER_CONTRACT.md
│   ├── PROJECT_OBJECTIVES.md
│   ├── REQUIREMENTS.md
│   ├── GLOBAL_RULES.md
│   ├── PRODUCT_PRESERVATION.md
│   ├── ACCEPTANCE_CRITERIA.md
│   ├── PROJECT_MEMORY_REQUIREMENTS.md
│   ├── FINAL_DELIVERABLES.md
│   └── STOP_CONDITION.md
├── MILESTONE_PROMPTS/
│   ├── M00.md
│   ├── M01.md
│   └── ... (satu file untuk setiap milestone yang valid)
├── PROJECT_MEMORY/
│   ├── CURRENT_STATE.md
│   ├── MILESTONE_STATUS.json
│   ├── DECISION_LOG.md
│   └── EVIDENCE_INDEX.md
├── VALIDATION/
│   ├── REQUIREMENT_TRACEABILITY.json
│   ├── SOURCE_MAP.json
│   ├── DEPENDENCY_GRAPH.json
│   ├── CONTEXT_BUDGET.json
│   ├── VALIDATION_REPORT.md
│   └── EDIT_LOG.json                 (hanya jika ada edit aktif)
└── SOURCE/
    ├── ORIGINAL_PROMPT.md            (atau .txt sesuai input file)
    ├── COMPILED_INPUT.md              (hanya jika snapshot aktif berbeda)
    └── SHA256SUMS
```

`...` bukan file literal. Path tetap menggunakan English ASCII terlepas dari bahasa UI. Jika input paste, gunakan `SOURCE/ORIGINAL_PROMPT.md`. Jika input file `.TXT`/`.MD` dengan kapitalisasi berbeda, gunakan ekstensi canonical lowercase; bytes tidak berubah. Nama asli input tanpa full path boleh disimpan sebagai informasi opsional yang dikecualikan dari output deterministik default; tidak diperlukan untuk penerimaan. Nama output default `MILESTONE_EXECUTION.zip`; pengguna dapat memilih nama file melalui Save dialog.

### 12.2 Pemetaan struktur input ke output

| Bagian DPIS | File keluaran |
|---|---|
| MASTER CONTRACT, termasuk Open Issues | `CONTRACT/MASTER_CONTRACT.md` |
| PROJECT OBJECTIVES | `CONTRACT/PROJECT_OBJECTIVES.md` |
| GLOBAL REQUIREMENTS | `CONTRACT/REQUIREMENTS.md` |
| GLOBAL EXECUTION RULES | `CONTRACT/GLOBAL_RULES.md` |
| PRODUCT PRESERVATION | `CONTRACT/PRODUCT_PRESERVATION.md` |
| MILESTONE Mxx dan seluruh enam H2 | `MILESTONE_PROMPTS/Mxx.md` |
| GLOBAL ACCEPTANCE CRITERIA | `CONTRACT/ACCEPTANCE_CRITERIA.md` |
| PROJECT MEMORY REQUIREMENTS | `CONTRACT/PROJECT_MEMORY_REQUIREMENTS.md` |
| FINAL DELIVERABLES | `CONTRACT/FINAL_DELIVERABLES.md` |
| ABSOLUTE STOP CONDITION | `CONTRACT/STOP_CONDITION.md` |

Informasi owner authorization, verified baseline, nama proyek, atau fakta khusus proyek tetap berada di bagian sumber yang sesuai, terutama MASTER CONTRACT dan aturan global. Jangan memproduksi dokumen otorisasi atau bukti baseline yang tidak ada pada sumber. Setiap file milestone mempertahankan scope aslinya dan memiliki referensi generated menuju kontrak global, memory dan ID dependensi, tanpa menyalin seluruh kontrak berulang kali.

### 12.3 Kontrak dokumen generated

| File | Isi minimum |
|---|---|
| START_HERE.md | Langkah ekstraksi, urutan baca, cara memberi execution prompt kepada agent, arti status valid dan keterbatasan |
| AGENTS.md | Aturan pembacaan konteks, path paket, preservasi, dependency, verifikasi, recovery, stop condition; tidak mengesampingkan kebijakan agent atau aturan proyek yang sudah ada |
| EXECUTION_PROMPT.txt | Satu prompt eksekusi ringkas yang mengarahkan agent membaca paket dan menjalankan tahapan sesuai kontrak |
| MANIFEST.json | `packageVersion`, `dpisVersion`, `compilerVersion`, `templateVersion`, tokenizer/config, path sumber, hash sumber, milestone order, daftar file dan ukuran; referensi ke checksum |
| CURRENT_STATE.md | Status awal belum dikerjakan; checkpoint pertama, milestone aktif berikutnya, catatan pemulihan |
| MILESTONE_STATUS.json | Semua milestone `PENDING`, dependencies, daftar evidence awal kosong |
| DECISION_LOG.md | Template keputusan: milestone, keputusan, alasan, dampak, waktu jika agent mencatat aktual |
| EVIDENCE_INDEX.md | Template evidence: requirement/AC, milestone, command/test, hasil aktual, path bukti |
| REQUIREMENT_TRACEABILITY.json | ID REQ/AC, source range, output path/range, hubungan coverage, jumlah coverage |
| SOURCE_MAP.json | Snapshot ID/hash, range partisi dan pemetaan lokasi output, klasifikasi, metric coverage |
| DEPENDENCY_GRAPH.json | Node milestone, edge prerequisite → dependent, urutan eksekusi |
| CONTEXT_BUDGET.json | Encoding/tokenizer dan versi, estimasi per file, milestone, konteks global dan warning |
| VALIDATION_REPORT.md | Status structural validation, jumlah/denominator, error/warning, integrity; batas semantik |
| EDIT_LOG.json | Bila ada edit, original/active hash, ringkasan diff dan perubahan ID/requirement, konfirmasi pengguna; tidak mengandung license atau identitas perangkat |
| SOURCE/SHA256SUMS | SHA-256 lowercase hex dan path relatif untuk setiap file paket selain dirinya sendiri |

`MANIFEST.json` dapat mencantumkan daftar path termasuk dirinya dan checksum tanpa menyertakan hash dirinya sendiri. Checksum mencakup manifest dan seluruh file lain, kecuali `SOURCE/SHA256SUMS` agar tidak menciptakan referensi hash rekursif. Jika SHA-256 ZIP akhir ditampilkan, hitung terhadap ZIP selesai dan tampilkan di UI setelah ekspor; jangan memasukkan hash ZIP ke dalam ZIP yang sedang dihitung.

### 12.4 Template execution prompt

Template generated mengikuti pilihan bahasa output (default mengikuti UI saat generate; bahasa sumber tidak diubah). Isi substantif berasal dari kontrak, tidak diulang dalam prompt eksekusi. Template minimum:

```text
EXECUTE THE PROJECT PACKAGE — DYNANCA PROMPTFORMA

Use the extracted package containing START_HERE.md, AGENTS.md, CONTRACT/,
MILESTONE_PROMPTS/ and PROJECT_MEMORY/. Locate it in the project workspace;
do not overwrite unrelated project files or existing agent instructions.

Read START_HERE.md and the applicable global contract files first. Verify
that the package and the current project baseline match the intended work.
Read PROJECT_MEMORY/ to recover progress. Read the active milestone and
its declared prerequisites; load additional source context only when needed.
Execute milestones in the declared order, respecting all global constraints.
Do not restart verified work or expand scope without authorization.

For each milestone, implement the required work, verify the applicable
acceptance criteria, record actual evidence and update PROJECT_MEMORY/.
Never mark PASS without evidence. If a dependency fails or is blocked,
do not treat dependent work as passed; continue independent work only when
permitted by the project contract. Preserve valid work and report blockers.

Follow CONTRACT/FINAL_DELIVERABLES.md and CONTRACT/STOP_CONDITION.md.
When the required work and acceptance criteria are met, deliver the result
and stop. Do not deploy, publish, or perform sensitive external actions
without applicable authorization. A structurally valid package is not proof
that the project itself is production ready.
```

Versi Indonesia yang disediakan di aplikasi:

```text
JALANKAN PAKET PROYEK — DYNANCA PROMPTFORMA

Gunakan paket yang telah diekstrak dan berisi START_HERE.md, AGENTS.md,
CONTRACT/, MILESTONE_PROMPTS/ dan PROJECT_MEMORY/. Temukan paket pada
workspace proyek; jangan menimpa file proyek atau instruksi agent yang lain.

Baca START_HERE.md dan seluruh kontrak global yang berlaku. Pastikan paket
dan baseline proyek sesuai pekerjaan yang dimaksud. Baca PROJECT_MEMORY/
untuk memulihkan progres. Baca milestone aktif dan prasyaratnya; muat konteks
tambahan jika diperlukan. Jalankan milestone sesuai urutan dan batasan global.
Jangan mengulang pekerjaan yang telah terverifikasi atau memperluas scope
tanpa otorisasi.

Pada setiap milestone, implementasikan pekerjaan, verifikasi acceptance
criteria, catat bukti aktual dan perbarui PROJECT_MEMORY/. Jangan memberi
PASS tanpa bukti. Jika dependensi gagal atau terblokir, jangan menyatakan
pekerjaan dependennya PASS; lanjutkan pekerjaan independen hanya jika
kontrak mengizinkan. Pertahankan hasil yang sah dan laporkan blocker.

Patuhi CONTRACT/FINAL_DELIVERABLES.md dan CONTRACT/STOP_CONDITION.md.
Setelah persyaratan dan kriteria penerimaan terpenuhi, serahkan hasil dan
hentikan pekerjaan. Jangan melakukan deployment, publikasi atau tindakan
sensitif eksternal tanpa otorisasi yang berlaku. Paket yang lolos validasi
struktur bukan bukti bahwa proyek sudah layak produksi.
```

Template tidak memberi izin baru kepada agent, dan tidak boleh menimpa aturan keselamatan, permission mekanisme agent, atau instruksi proyek yang berwenang. `AGENTS.md` adalah format pengarahan referensi, bukan jaminan setiap coding agent otomatis menemukannya; pengguna dapat menyalin execution prompt untuk mengarahkan agent ke lokasi paket.

### 12.5 Project memory — state machine untuk agent

Status template: `PENDING`, `IN_PROGRESS`, `PASS`, `FAIL`, `BLOCKED`. Semua dimulai `PENDING`. `PASS` hanya setelah bukti acceptance criteria aktual dicatat oleh agent. `FAIL` dapat kembali `IN_PROGRESS` setelah perbaikan. `BLOCKED` hanya dibuka ketika hambatan teratasi. Jika perubahan menimbulkan regresi, buka kembali hanya milestone/persyaratan terdampak. Dependency yang belum PASS tidak boleh ditandai PASS secara otomatis pada tahap dependen.

Contoh snapshot awal untuk golden fixture:

```json
{
  "schemaVersion": "1.0",
  "currentMilestone": null,
  "nextMilestone": "M00",
  "milestones": [
    {"id":"M00","dependencies":[],"status":"PENDING","evidence":[]},
    {"id":"M01","dependencies":["M00"],"status":"PENDING","evidence":[]}
  ]
}
```

Project memory adalah file yang dihasilkan, **bukan sinkronisasi memori dengan ChatGPT** dan bukan sistem pelacakan proyek online. Agent harus membaca ulang file tersebut ketika sesi berlanjut dan memverifikasi bahwa status/bukti masih sesuai dengan versi pekerjaan. Software tidak memantau atau mengklaim bahwa agent mematuhi instruksi.

### 12.6 Referensi, path dan keamanan ZIP

- Semua referensi paket yang dibuat engine harus menunjuk file aktual; Markdown links generated harus relatif terhadap lokasi file yang merujuk. Manifest menggunakan path relatif root paket.
- Tautan, path lokal proyek, dan nama aset yang berasal dari prompt pengguna dipertahankan apa adanya, tidak diunduh atau dibuka oleh engine. Jika base path tidak dapat diverifikasi, laporkan sebagai warning referensi sumber, bukan broken generated reference.
- Jika reference-style Markdown links/footnotes membutuhkan definisi yang berada di bagian lain, pertahankan source definitions; salinan tambahan yang diperlukan untuk rendering diberi provenance yang jelas. Jika hubungan tidak dapat dipastikan, jangan mengubah makna; tandai warning eksplisit. Jangan mengklaim semua tautan proyek pengguna telah diperiksa.
- Nama file ZIP hanya dari kontrak/template dan milestone ID tervalidasi; tidak berasal langsung dari judul bebas pengguna. Larang path absolut, `..`, backslash traversal, karakter kontrol, symlink dan nama duplikat/case collision Windows.
- ZIP berisi file teks/JSON yang ditentukan kontrak; tidak menyertakan executable dari sumber atau mengumpulkan file lokal yang kebetulan dirujuk prompt. PromptForma tidak menjalankan kode atau command dari input.
- Ekspor melalui file temporary di direktori tujuan, baca ulang ZIP dengan pemeriksaan entry count, CRC/integrity, schema, byte equality dan checksum, lalu commit hasil secara aman. Jika tujuan sudah ada, minta persetujuan overwrite; kegagalan tidak boleh merusak file lama.
- Pemeriksaan pasca-ekspor dilakukan pada ZIP aktual yang akan diserahkan. Jika pemeriksaan gagal, jangan menampilkan `EXPORTED` atau pesan berhasil. Bersihkan temp file milik aplikasi dan pertahankan input.

---


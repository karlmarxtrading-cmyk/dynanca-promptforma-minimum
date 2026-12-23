<!-- DPIS: 1.0 -->
# MASTER CONTRACT

Project: Perbaikan dokumentasi demo lokal.
Scope: Dokumentasi dan contoh lokal saja; bukan deployment atau fitur baru.

## Open Issues
NONE

# PROJECT OBJECTIVES

Memperjelas panduan penggunaan dan menyerahkan dokumen yang dapat diperiksa.

# GLOBAL REQUIREMENTS

- [REQ-0001] Pertahankan berkas sumber asli.

# GLOBAL EXECUTION RULES

- [REQ-0002] Jangan melakukan deployment publik.

# PRODUCT PRESERVATION

- [REQ-0003] Jangan menghapus informasi teknis yang sudah benar.

# MILESTONE M00

## Objective

Mengidentifikasi bagian dokumentasi yang perlu diperjelas.

## Dependencies
NONE

## Execution Instructions

- [REQ-0004] Catat bagian dokumentasi yang tidak jelas beserta lokasi sumbernya.

## Constraints
NONE

## Deliverables

- [REQ-0005] Hasilkan daftar perubahan dokumentasi yang diperlukan.

## Acceptance Criteria

- [AC-0001] [COVERS: REQ-0004, REQ-0005] Daftar perubahan tersedia dan masing-masing item mempunyai lokasi sumber.

# MILESTONE M01

## Objective

Menyempurnakan dokumentasi berdasarkan daftar perubahan.

## Dependencies
- M00

## Execution Instructions

- [REQ-0006] Buat revisi dokumentasi pada salinan kerja; periksa setiap item dari M00.

## Constraints

Patuhi aturan global. REF: REQ-0001. REF: REQ-0003.

## Deliverables

- [REQ-0007] Serahkan README_REVISED.md beserta catatan perubahan.

## Acceptance Criteria

- [AC-0002] [COVERS: REQ-0006, REQ-0007] README_REVISED.md dan catatan perubahan tersedia; semua item M00 ditangani atau blocker dicatat.

# GLOBAL ACCEPTANCE CRITERIA

- [AC-0003] [COVERS: REQ-0001, REQ-0002, REQ-0003] Berkas asli tetap utuh, tidak ada deployment, dan informasi teknis yang benar dipertahankan.
- [AC-0004] [COVERS: REQ-0008, REQ-0009, REQ-0010] Project memory diperbarui, hasil diserahkan, dan pekerjaan dihentikan sesuai kondisi penyelesaian atau blocker dilaporkan.

# PROJECT MEMORY REQUIREMENTS

- [REQ-0008] Agent mencatat status milestone, keputusan dan bukti aktual setelah setiap tahap.

# FINAL DELIVERABLES

- [REQ-0009] Serahkan README_REVISED.md dan catatan perubahan tanpa mengganti berkas sumber asli.

# ABSOLUTE STOP CONDITION

- [REQ-0010] Hentikan pekerjaan setelah seluruh kriteria wajib terpenuhi dan hasil diserahkan; jika terdapat blocker, laporkan dengan jujur dan serahkan hasil aktual yang aman.

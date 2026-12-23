import { useUi } from "./ui";

export default function HeavyGuide() {
  const { t } = useUi();
  return (
    <div className="help">
      <h3>{t("Mulai dengan HEAVY", "Get started with HEAVY")}</h3>
      <ol>
        <li>
          {t(
            "Pilih Muat contoh atau impor dokumen DPIS v1.0 dalam format MD atau TXT UTF-8 hingga 10 MiB. DPIS adalah standar internal Dynanca untuk menyusun instruksi.",
            "Choose Load example or import a DPIS v1.0 document as a UTF-8 MD or TXT file up to 10 MiB. DPIS is Dynanca’s internal format for structured instructions.",
          )}
        </li>
        <li>
          {t(
            "Pilih Validasi & Kompilasi. Validasi memeriksa struktur, kompilasi membuat paket, dan verifikasi memeriksa keutuhan isinya.",
            "Select Validate & Compile. Validation checks the structure, compilation builds the package, and verification checks its integrity.",
          )}
        </li>
        <li>
          {t(
            "Tinjau perubahan, peringatan, dan urutan milestone. Cocokkan hasil dengan tujuan Anda sebelum mengunduh ZIP dan TXT.",
            "Review changes, warnings, and milestone order. Check the results against your goals before downloading the ZIP and TXT.",
          )}
        </li>
      </ol>
      <p>
        {t(
          "DPIS berlaku di PromptForma. OpenAI, GitHub dan industri tidak menetapkannya sebagai standar resmi. Batas paket adalah 10.000 berkas dan 100 MiB sebelum kompresi.",
          "DPIS is specific to PromptForma. It has no official status with OpenAI, GitHub or the industry. Packages are limited to 10,000 files and 100 MiB before compression.",
        )}
      </p>
      <details>
        <summary>
          {t(
            "Kapan memilih LIGHT atau HEAVY?",
            "When should I use LIGHT or HEAVY?",
          )}
        </summary>
        <p>
          <strong>LIGHT</strong> ·{" "}
          {t(
            "Dari prompt panjang menjadi paket pengarahan dalam satu langkah. Pilih LIGHT untuk langsung membagi teks bebas menjadi milestone.",
            "Turn long prompts into execution packages in one step. Choose LIGHT to split free-form text into milestones right away.",
          )}
        </p>
        <p>
          <strong>HEAVY</strong> ·{" "}
          {t(
            "Kendalikan kompleksitas proyek sebelum AI mulai bekerja. Pilih HEAVY untuk melacak persyaratan, memeriksa dependensi, dan melanjutkan pekerjaan lintas sesi.",
            "Control project complexity before your AI agent begins execution. Choose HEAVY to trace requirements, check dependencies, and resume work across sessions.",
          )}
        </p>
      </details>
      <details>
        <summary>
          {t(
            "Menyiapkan atau memperbaiki DPIS",
            "Prepare or repair a DPIS document",
          )}
        </summary>
        <p>
          {t(
            "Mulai dari teks bebas? Gunakan contoh atau salin Prompt Standardisasi untuk menyusun MASTER.md. Pertahankan nama bagian dalam bahasa Inggris. Isi boleh memakai bahasa Anda.",
            "Starting from free-form text? Follow the example or copy the Standardization Prompt to prepare MASTER.md. Keep the section names in English and write the content in your language.",
          )}
        </p>
        <p>
          {t(
            "Jika validasi gagal, periksa baris yang ditunjuk. Edit salinan kerja atau gunakan Prompt Perbaikan yang memuat diagnosis. Selesaikan pertanyaan di Open Issues sebelum mengisinya dengan NONE. Impor perbaikan, periksa selisih, lalu validasi ulang.",
            "If validation fails, check the indicated line. Edit the working copy or use the Repair Prompt with its diagnostics. Resolve the questions in Open Issues before setting it to NONE. Import the correction, review the changes, and validate again.",
          )}
        </p>
        <p>
          {t(
            "Dokumen diproses di browser. Jika memakai AI eksternal, hapus rahasia sebelum membagikan materi dan bandingkan jawabannya dengan dokumen awal.",
            "Documents are processed in your browser. If you use an external AI, remove secrets before sharing material and compare its answer with the original.",
          )}
        </p>
      </details>
      <details>
        <summary>
          {t(
            "Menulis instruksi dan persyaratan yang bisa diuji",
            "Write instructions and testable requirements",
          )}
        </summary>
        <p>
          {t(
            "Dalam prompt, jelaskan tujuan, konteks, batasan, dan hasil yang Anda inginkan. Panjang prompt atau format tertentu tidak menjamin AI akan berhasil.",
            "Give your prompt a goal, context, constraints, and a clear outcome. Length and formatting alone cannot guarantee success.",
          )}
        </p>
        <p>
          {t(
            "“Perbaiki website” sulit diuji. Tulis persyaratan (REQ) yang lebih spesifik, misalnya “Pertahankan alur login dan buat ruang kerja bisa digunakan di layar ponsel tanpa menggulir ke samping.” Kini ada dua hal yang bisa diperiksa.",
            "“Improve the website” is hard to test. Write a specific requirement (REQ), such as “Keep sign-in working and make the workspace usable on phones without horizontal scrolling.” Now there are two things to check.",
          )}
        </p>
        <p>
          {t(
            "Hubungkan kriteria penerimaan (AC) ke REQ melalui COVERS. Contoh untuk login adalah akun aktif bisa masuk, sedangkan pengguna tanpa sesi dan akun nonaktif ditolak saat membuka ruang kerja.",
            "Link acceptance criteria (AC) to a REQ with COVERS. For sign-in, check that active users can sign in and that the workspace rejects both visitors without a session and disabled accounts.",
          )}
        </p>
      </details>
      <details>
        <summary>
          {t(
            "Mengurutkan milestone dan membatasi konteks",
            "Order milestones and budget context",
          )}
        </summary>
        <p>
          {t(
            "Susun tiap milestone di sekitar hasil yang bisa diperiksa. Lengkapi tujuan, prasyarat, instruksi, batasan, hasil, dan kriteria penerimaan. Misalnya, M00 menyiapkan fondasi, M01 menambahkan fitur, lalu M02 menguji integrasi. Dependensi memastikan pengujian menunggu fitur siap.",
            "Build each milestone around a verifiable outcome. Include the objective, dependencies, instructions, constraints, deliverables, and acceptance criteria. For example, M00 sets up the foundation, M01 adds a feature, and M02 tests integration. Dependencies tell the agent to wait for the feature before testing it.",
          )}
        </p>
        <p>
          {t(
            "Berikan kontrak global, milestone aktif, dan catatan proyek saat diperlukan. Tambahkan referensi dan bukti yang relevan saja. Target token bersifat opsional. Estimasi konteks dapat berbeda antar-model dan belum mencakup riwayat percakapan atau hasil alat.",
            "Supply global rules, the active milestone, and project memory when needed. Include only relevant references and evidence. The token budget is optional. Estimates vary by model and exclude chat history and tool output.",
          )}
        </p>
      </details>
      <details>
        <summary>
          {t(
            "Menjaga sumber dan fungsi yang sudah berjalan",
            "Preserve source and working features",
          )}
        </summary>
        <p>
          {t(
            "Impor berkas untuk mempertahankan byte asli. Peta sumber menunjukkan letak isi salinan aktif dalam paket. SHA-256 membantu mendeteksi perubahan byte. Jika kata “jangan” hilang saat penyuntingan, Anda perlu menilai sendiri dampaknya terhadap makna.",
            "Import a file to preserve its original bytes. The source map locates the active content in the package. SHA-256 helps detect byte changes. If an edit drops the word “never,” you still need to judge how that changes the meaning.",
          )}
        </p>
        <p>
          {t(
            "Catat fungsi yang harus dipertahankan di PRODUCT PRESERVATION. Jika penambahan ekspor membuat login gagal, itu regresi. Minta agen menguji login dan ekspor. DPIS yang valid tidak menjamin implementasi bebas regresi.",
            "List features to protect in PRODUCT PRESERVATION. If adding export breaks sign-in, that’s a regression. Ask the agent to test both sign-in and export. Valid DPIS cannot guarantee a regression-free implementation.",
          )}
        </p>
      </details>
      <details>
        <summary>
          {t(
            "Menyerahkan paket dan melanjutkan sesi",
            "Hand off the package and resume work",
          )}
        </summary>
        <p>
          {t(
            "Unduh PAKET_PENGARAHAN.zip dan PROMPT_EKSEKUSI.txt dari hasil yang sama. Periksa sumber asli dan salinan kerja sebelum membagikan paket. Letakkan keduanya di ruang kerja yang diizinkan. Pastikan Codex atau agen lain bisa membaca ZIP, lalu berikan isi TXT.",
            "Download PAKET_PENGARAHAN.zip and PROMPT_EKSEKUSI.txt from the same result. Review the original and working sources before sharing. Place both files in an authorized workspace. Confirm that Codex or your agent can read the ZIP, then provide the TXT contents.",
          )}
        </p>
        <p>
          {t(
            "Minta agen memperbarui status, keputusan, dan bukti di PROJECT_MEMORY. Saat berganti sesi, gunakan folder terbaru agar agen bisa memeriksa bukti dan melanjutkan dari milestone berikutnya. Simpan folder itu sendiri karena aplikasi tidak menyinkronkannya.",
            "Ask the agent to update status, decisions, and evidence in PROJECT_MEMORY. Use the latest folder in the next session so the agent can check the evidence and resume at the next milestone. Keep this folder yourself, as the app does not sync it.",
          )}
        </p>
        <p>
          {t(
            "Tentukan kapan agen harus berhenti di ABSOLUTE STOP CONDITION. Setelah kriteria terpenuhi dan hasil diserahkan, hentikan pengujian berulang dan perubahan di luar lingkup.",
            "Define when to stop in ABSOLUTE STOP CONDITION. Once the criteria are met and the work is delivered, end repeat testing and avoid changes beyond the agreed scope.",
          )}
        </p>
      </details>
    </div>
  );
}

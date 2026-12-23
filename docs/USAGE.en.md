# DYNANCA PromptForma user guide

Open /workspace or /workspace/heavy directly and switch between **LIGHT** and **HEAVY** in the workspace. Both accept typed or pasted text and UTF-8 Markdown or TXT files up to 10 MiB. Select **EN** or **ID** before processing to choose the language of generated instructions. Your source stays in its original language.

## LIGHT · Turn free-form instructions into milestones

Open `/workspace`, enter your instructions and choose **Split into Milestones**. Review the proposed order, prerequisites and any clarification notes. Automatic grouping can miss intent. Edit the text and run again if needed. The package uses the active text, so removed passages stay out of the export.

## HEAVY · Trace requirements and check dependencies

1. Open `/workspace/heavy` and select **Load example** to explore [DPIS 1.0](../contracts/DPIS.md), Dynanca’s internal document format. Keep its English headings and version marker.
2. Already have a DPIS document? Import it directly. Otherwise, follow the example or choose **Copy Standardization Prompt**. Give those instructions and approved source material to an AI of your choice. Compare the resulting `MASTER.md` with your original before importing it.
3. Select **Validate & Compile**. If validation fails, check the diagnostic code and line. Edit the working copy or use **Copy Repair Prompt** with your AI, then **Import correction**. Resolve outstanding questions before setting `Open Issues` to `NONE`. Review all changes, including removed requirements, and confirm before recompiling.
4. Check requirement links, acceptance criteria and milestone order. An optional token budget flags stages above your target. Estimates vary by model and exclude chat history and tool output. Review and acknowledge warnings before downloading.

## Hand off the package

Download `PAKET_PENGARAHAN.zip` and `PROMPT_EKSEKUSI.txt` from the same result. **HEAVY retains the original file even after edits.** Check both versions for sensitive content. SHA-256 detects byte changes. You still need to check meaning and verify the agent’s work.

Keep both files together. Extract separately and verify paths, manifest, package and source IDs, checksums and matching TXT. Follow START_HERE.md. Copy PROJECT_MEMORY once into private workspace .promptforma/<packageId>/ outside the original archive and public/. Record revisions and evidence atomically in that copy. Resume verified results. Default warning thresholds are 8,192 tokens for HEAVY and 4,096 for LIGHT. Count external attachments separately.

## Privacy and drafts

PromptForma processes documents in your browser. A connection is needed to load the app. Sharing with external AI is manual. Review diagnostic values in repair prompts and remove secrets before sharing.

Each browser profile has one local draft per mode. **Save draft in browser** replaces that draft. **Load draft** restores it for reprocessing. Anyone using the same profile can read or delete them. Older account drafts are left untouched. The app neither encrypts nor syncs them. Keep a separate backup and use **Delete draft** on shared devices.

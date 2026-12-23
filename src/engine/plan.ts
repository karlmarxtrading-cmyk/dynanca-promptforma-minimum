import { mid } from "./schema";

export interface Plan {
  global: string[];
  milestones: {
    id: string;
    title: string;
    dependencies: string[];
    parts: string[];
  }[];
  /** UTF-16 offsets in the input. Contiguous slices in source order. */
  ranges: { start: number; end: number; owner: string }[];
  issues?: string[];
}

type Task = { title: string; id?: string; after: Set<Task> };
type Slice = { start: number; task?: Task };
type Line = {
  start: number;
  raw: string;
  text: string;
  depth: number;
  literal: boolean;
};

const bullet = /^(?:[-+*]|\d+[.)])\s+(?:\[[ xX]\]\s*)?/;
const label = (s: string) =>
  s
    .trim()
    .replace(bullet, "")
    .replace(/^\*{1,2}/, "")
    .replace(/\*{2}/g, "");
const title = (s: string) =>
  label(s)
    .replace(/^\[(?:REQ|AC)-\d+\]\s*/i, "")
    .slice(0, 96)
    .replace(/[\uD800-\uDBFF]$/, "")
    .trim();

// Treat fenced examples, tables, indented code and quotes as opaque, including
// apparent milestone definitions and ordering words inside them.
function* lines(source: string): Generator<Line> {
  let fence = "";
  for (const match of source.matchAll(/[^\r\n]*(?:\r\n?|\n|$)/g)) {
    const raw = match[0],
      clean = raw.trim();
    if (!clean) continue;
    const marker = /^(?:\x60{3,}|~{3,})/.exec(clean)?.[0];
    const literal = !!(
      fence ||
      marker ||
      /^(?: {4}|\t)/.test(raw) ||
      /^[>|]/.test(clean) ||
      /^[^|]+\|[^|]*\|/.test(clean)
    );
    if (fence) {
      if (marker && marker.startsWith(fence) && clean === marker) fence = "";
    } else if (marker) fence = marker;
    const depth = /^#{1,6}(?=\s)/.exec(clean)?.[0].length ?? 0;
    yield {
      start: match.index,
      raw,
      text: clean.slice(depth).trimStart(),
      depth,
      literal,
    };
  }
}

const milestone =
  /^(?:(?:milestone|fase|phase|tahap(?:an)?)\s*(?:ke[- ]?)?(m?\d{1,12})\b|(m\d{1,12})(?=\s*[:.)–—-]|\s+\S|$))[\s:.)–—-]*/i;
const globalHeading =
  /^(?:global|aturan global|batasan global|ketentuan umum|master contract|project objectives|product preservation|project memory requirements|final deliverables|absolute stop condition)\b/i;
const dependencyHeading =
  /^(?:dependencies|dependency|depends on|dependensi|prasyarat|bergantung (?:pada|ke))\b/i;

function explicit(source: string, issues: string[]): Slice[] | undefined {
  const slices: Slice[] = [];
  const tasks = new Map<string, Task>();
  const references = new Map<Task, Set<string>>();
  let current: Task | undefined,
    depth = 0,
    readingDependencies = false;
  for (const line of lines(source)) {
    if (line.literal) continue;
    const text = label(line.text);
    // A DPIS dependency list item is a reference, never a declaration.
    const candidate = milestone.exec(text);
    const reference =
      candidate?.[2] &&
      !line.depth &&
      (readingDependencies ||
        (bullet.test(line.text) && !text.slice(candidate[0].length)));
    const match = reference ? null : candidate;
    if (match) {
      const key = (match[1] || match[2]).toUpperCase();
      current = { title: title(text.slice(match[0].length)), after: new Set() };
      if (tasks.has(key)) issues.push(key);
      else {
        tasks.set(key, current);
        if (key.startsWith("M")) current.id = key;
      }
      slices.push({ start: line.start, task: current });
      depth = line.depth;
      readingDependencies = false;
      references.set(current, new Set());
    } else if (
      current &&
      line.depth &&
      (line.depth <= depth || globalHeading.test(text))
    ) {
      current = undefined;
      slices.push({ start: line.start });
    }
    if (!current) continue;
    if (line.depth || (!bullet.test(line.text) && !reference))
      readingDependencies = dependencyHeading.test(text);
    if (
      readingDependencies ||
      /\b(?:depends? on|after|setelah|bergantung pada|sesudah|dependensi|prasyarat)\s*:?\s*(?:milestone\s+|tahap\s+)?m?\d/i.test(
        text,
      )
    ) {
      const spec = text.slice(match?.[0].length ?? 0);
      for (const m of spec.matchAll(
        /\b(?:M\d{1,12}|(?:milestone|tahap|phase|fase)\s+\d{1,12}|(?:depends on|dependensi|setelah|after)\s*:?\s*\d{1,12})\b/gi,
      ))
        references.get(current)!.add(m[0].replace(/^.*\s/, "").toUpperCase());
    } else if (
      !current.title &&
      !match &&
      !line.depth &&
      !/^(?:NONE|objective|tujuan)\b/i.test(text)
    ) {
      current.title = title(text);
    }
  }
  if (!tasks.size) return;
  for (const slice of slices) {
    const task = slice.task;
    if (!task) continue;
    if (!task.title) {
      slice.task = undefined;
      continue;
    }
    for (const key of references.get(task)!) {
      const dep = tasks.get(key);
      if (dep?.title) task.after.add(dep);
      else issues.push(key);
    }
  }
  return slices.some((s) => s.task) ? slices : undefined;
}

// Classify by the first work object in the instruction, not by every noun
// it mentions. A dashboard using an API belongs to the dashboard task.
const topics: [string, RegExp][] = [
  [
    "test",
    /\b(?:uji(?:lah|kan)?|pengujian|test(?:s|ing)?|verify|verifikasi|periksa|cek)\b/i,
  ],
  [
    "release",
    /\b(?:deploy(?:ment)?|rilis|release|publish|publikasikan|terbitkan)\b/i,
  ],
  [
    "design",
    /\b(?:desain|design|wireframe|mockup|prototipe|prototype|rancang(?:an)?)\b/i,
  ],
  [
    "collect",
    /\b(?:kumpulkan|ambil|unduh|collect|download|fetch|extract|ekstrak|import|impor)\b/i,
  ],
  [
    "clean",
    /\b(?:bersihkan|normalisasi|clean|normalize|deduplicate|deduplikasi)\b/i,
  ],
  [
    "analysis",
    /\b(?:analisis|analisa|olah|analyze|analyse|hitung|calculate|aggregate)\b/i,
  ],
  [
    "export",
    /\b(?:export|ekspor|laporan|report|presentasi|slides?|grafik|chart|visualisasi)\b/i,
  ],
  [
    "storage",
    /\b(?:database|basis data|skema|schema|migrations?|migrasi|tabel|tables?|model|sql)\b/i,
  ],
  [
    "service",
    /\b(?:api|endpoints?|back[ -]?end|routes?|controllers?|layanan|services?|server)\b/i,
  ],
  [
    "ui",
    /\b(?:front[ -]?end|ui|antarmuka|halaman|pages?|dashboard|dasbor|tampilan|forms?|formulir|layar|komponen|components?|tombol|button)\b/i,
  ],
  [
    "identity",
    /\b(?:auth|authentication|autentikasi|login|registrasi|register)\b/i,
  ],
  ["docs", /\b(?:dokumentasi|documentation|panduan|guide|manual|readme)\b/i],
];

function topic(text: string) {
  let best = Infinity,
    result = "";
  for (const [name, pattern] of topics) {
    const m = pattern.exec(text);
    if (m && m.index < best) {
      best = m.index;
      result = name;
    }
  }
  return result;
}

const globalRule =
  /^(?:jangan|dilarang|tanpa|tidak boleh|hindari|pertahankan|selalu|larangan|aturan|batasan|ketentuan|wajib|semua|seluruh|tujuan|konteks|latar belakang|catatan umum|kriteria penerimaan|acceptance criteria|rules?|constraints?|must not|never|avoid|keep|preserve|do not|don't|always|goals?|objectives?|context|scope|global|gunakan|use)\b|\b(?:tidak boleh|must not|dilarang)\b/i;
const sequence =
  /^(?:lalu|kemudian|selanjutnya|setelah itu|sesudah itu|berikutnya|terakhir|terakhirnya|baru setelah itu|then|next|finally|afterwards|after that|once done)\b[ ,:]*/i;
const action =
  /^(?:buat(?:lah|kan)?|bangun|siapkan|perbaiki|rapikan|ubah|tambahkan|tambah|implementasikan|sediakan|integrasikan|hubungkan|tampilkan|tulis|susun|kirim|serahkan|hapus|pasang|revisi|terapkan|perbarui|create|build|set up|add|implement|fix|update|write|revise|connect|integrate|display|send|remove|install|generate|prepare|deliver|change|render)\b/i;

// Delimit prose at sentence boundaries and explicit transitions. Inline code
// stays intact even when it contains periods, semicolons or sequence words.
function* clauses(line: Line) {
  const raw = line.raw;
  let at = 0;
  for (const m of raw.matchAll(
    /\x60[^\x60\r\n]*\x60|[.!?;]\s+|[,\s](?=(?:lalu|kemudian|selanjutnya|setelah itu|sesudah itu|terakhir|then|next|finally|afterwards|after that|(?:dan|and) (?:buat|bangun|siapkan|uji|build|create|test|deploy))\b)/gi,
  )) {
    if (
      m[0].startsWith("\x60") ||
      // Keep conditions and prohibitions with the action they qualify.
      (m[0].length === 1 &&
        /^(?:jangan|dilarang|never|do not|jika|apabila|bila|if|unless)\b/i.test(
          label(raw.slice(at, at + 60)),
        )) ||
      /^\s*\d+[.)]\s*$/.test(raw.slice(at, m.index + m[0].length))
    )
      continue;
    const end = m.index + m[0].length;
    if (raw.slice(at, end).trim()) {
      yield { start: line.start + at, text: raw.slice(at, end).trim() };
      at = end;
    }
  }
  if (raw.slice(at).trim())
    yield { start: line.start + at, text: raw.slice(at).trim() };
}

function free(source: string): Slice[] {
  const slices: Slice[] = [];
  const groups = new Map<string, Task>();
  const pending = new Map<Task, string>();
  let current: Task | undefined,
    scope = false,
    section: Line | undefined;
  let lastTopic = "";
  for (const line of lines(source)) {
    if (line.literal) continue;
    const headingTask =
      line.depth && (action.test(line.text) || sequence.test(line.text));
    if (
      (line.depth && !headingTask) ||
      /^(?:aturan|batasan|larangan|tujuan|instruksi|tasks?|tugas|rules?|constraints?):$/i.test(
        line.text,
      )
    ) {
      scope = globalHeading.test(line.text) || globalRule.test(line.text);
      section =
        !scope &&
        !/^(?:tugas|pekerjaan|instruksi|langkah|tasks?|instructions?|requirements?)\b/i.test(
          line.text,
        )
          ? line
          : undefined;
      slices.push({ start: line.start });
      continue;
    }
    if (headingTask) {
      scope = false;
      section = undefined;
    }
    for (const clause of headingTask ? [line] : clauses(line)) {
      const text = label(clause.text).replace(
        /^(?:tolong|mohon|please|pertama|first|dan|and)\b[, ]*/i,
        "",
      );
      if (!text) continue;
      // A free-form rules section can end with an unheaded request.
      if (
        scope &&
        !bullet.test(clause.text) &&
        (action.test(text) || sequence.test(text))
      )
        scope = false;
      if (
        scope ||
        globalRule.test(text) ||
        /^(?:saya|kami|kita|I|we)\s+(?:ingin|mau|butuh|want|need)\b/i.test(text)
      ) {
        section = undefined;
        if (slices.at(-1)?.task) slices.push({ start: clause.start });
        continue;
      }
      const ordered = sequence.test(text);
      const body = text.replace(sequence, "");
      // "Setelah skema siap, buat API" describes an API task consuming a schema.
      const intro = /^(?:setelah|sesudah|after|once)\s+[^,;]+[,;]\s*/i.exec(
        body,
      )?.[0];
      const work = body.slice(intro?.length ?? 0);
      const kind = topic(section?.text ?? "") || topic(work);
      const verb = action.test(work);
      if (
        !current &&
        !section &&
        !kind &&
        !verb &&
        !ordered &&
        !bullet.test(clause.text)
      )
        continue;
      const boundary =
        ordered ||
        !!intro ||
        !!section ||
        verb ||
        bullet.test(clause.text) ||
        (!!kind && topics.some(([, p]) => p.exec(work)?.index === 0));
      const previous = current;
      if (boundary || !current) {
        const object = verb
          ? work
              .replace(action, "")
              .trim()
              .split(/\s+/, 1)[0]
              .toLowerCase()
              .replace(/[.,;!?]$/, "")
          : "";
        const key =
          kind || (section ? section.text : object ? "object:" + object : "");
        const resume = key && !ordered && !intro ? groups.get(key) : undefined;
        if (resume) current = resume;
        else if (
          !current ||
          ordered ||
          intro ||
          section ||
          (kind && kind !== lastTopic) ||
          (!kind &&
            !lastTopic &&
            verb &&
            !/^(?:ubah|tambahkan|tambah|perbarui|add|update|change)\b/i.test(
              work,
            ))
        ) {
          current = {
            title: title(section?.text || clause.text),
            after: new Set(),
          };
          if (key) groups.set(key, current);
        }
        if (current !== previous && !resume) {
          if (
            previous &&
            (ordered ||
              /\b(?:hasilnya|hasil tersebut|sebelumnya|based on (?:it|the result)|using (?:it|the result))\b/i.test(
                work,
              ))
          )
            current.after.add(previous);
          const consumes =
            intro ||
            work.match(
              /\b(?:menggunakan|memakai|berdasarkan|membaca|mengonsumsi|dari|ke|uses|using|consum(?:es|ing)|from|with|to the)\s+(.+)/i,
            )?.[1];
          const input = consumes && topic(consumes);
          const producer = input && groups.get(input);
          if (producer && producer !== current) current.after.add(producer);
          else if (input && input !== kind && !ordered)
            pending.set(current, input);
          else if (intro && previous) current.after.add(previous);
          if (
            !current.after.size &&
            previous &&
            (kind === "test" ||
              kind === "release" ||
              (kind === "clean" && lastTopic === "collect") ||
              (kind === "analysis" &&
                ["collect", "clean"].includes(lastTopic)) ||
              (kind === "export" && lastTopic === "analysis") ||
              (kind === "service" && lastTopic === "storage") ||
              (kind === "ui" && lastTopic === "service"))
          )
            current.after.add(previous);
        }
        if (current !== previous) lastTopic = kind;
      }
      // When a section starts with real work, keep its heading with that work.
      if (section) {
        slices.at(-1)!.task = current;
        section = undefined;
      } else if (slices.at(-1)?.task !== current)
        slices.push({ start: clause.start, task: current });
    }
  }
  for (const [task, kind] of pending) {
    const producer = groups.get(kind);
    if (producer && !producer.after.has(task)) task.after.add(producer);
  }
  return slices;
}

export function plan(source: string): Plan {
  const issues: string[] = [];
  const slices = explicit(source, issues) ?? free(source);
  if (!slices.some((s) => s.task)) {
    slices.length = 0;
    slices.push({
      start: 0,
      task: {
        title: title(source) || source.trim().slice(0, 80),
        after: new Set(),
      },
    });
  }
  if (slices[0].start > 0) {
    if (source.slice(0, slices[0].start).trim()) slices.unshift({ start: 0 });
    else slices[0].start = 0;
  }
  const tasks = new Set(slices.flatMap((s) => (s.task ? [s.task] : [])));
  const used = new Set(Array.from(tasks, (t) => t.id));
  const milestones: Plan["milestones"] = [];
  const parts = new Map<string, string[]>();
  const global: string[] = [];
  parts.set("global", global);
  // Visit prerequisites before each task, retaining source order for ties.
  // Omit cyclic edges but keep the source declaration and flag it.
  const active = new Set<Task>(),
    done = new Set<Task>();
  let serial = 0;
  for (const root of tasks) {
    const stack = [root];
    while (stack.length) {
      const task = stack.at(-1)!;
      if (!done.has(task) && !active.has(task)) {
        active.add(task);
        for (const dep of Array.from(task.after).reverse()) {
          if (active.has(dep)) {
            task.after.delete(dep);
            issues.push(
              [task.id || task.title, dep.id || dep.title].join(" → "),
            );
          } else if (!done.has(dep)) stack.push(dep);
        }
        continue;
      }
      stack.pop();
      if (done.has(task)) continue;
      active.delete(task);
      done.add(task);
      if (!task.id) {
        while (used.has(mid(serial))) serial++;
        task.id = mid(serial++);
      }
      const content: string[] = [];
      parts.set(task.id, content);
      milestones.push({
        id: task.id,
        title: task.title,
        dependencies: Array.from(task.after, (dep) => dep.id!),
        parts: content,
      });
    }
  }
  const ranges: Plan["ranges"] = [];
  for (const s of slices) {
    const owner = s.task?.id || "global";
    if (ranges.at(-1)?.owner === owner) continue;
    if (ranges.length) ranges.at(-1)!.end = s.start;
    ranges.push({ start: s.start, end: source.length, owner });
  }
  for (const range of ranges)
    parts.get(range.owner)!.push(source.slice(range.start, range.end));
  return { global, milestones, ranges, issues };
}

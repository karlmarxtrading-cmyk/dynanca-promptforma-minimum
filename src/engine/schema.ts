import { z } from "zod";
// The application and both workers run under a CSP that forbids eval.
z.config({ jitless: true });
export {
  MiB,
  limit,
  enc,
  dec,
  messages,
  diagnostic,
  ensure,
  describe,
} from "./document";
export type Lang = "ID" | "EN";
export const names = [
  "MASTER CONTRACT",
  "PROJECT OBJECTIVES",
  "GLOBAL REQUIREMENTS",
  "GLOBAL EXECUTION RULES",
  "PRODUCT PRESERVATION",
  "GLOBAL ACCEPTANCE CRITERIA",
  "PROJECT MEMORY REQUIREMENTS",
  "FINAL DELIVERABLES",
  "ABSOLUTE STOP CONDITION",
];
export const paths = [
  "MASTER_CONTRACT",
  "PROJECT_OBJECTIVES",
  "REQUIREMENTS",
  "GLOBAL_RULES",
  "PRODUCT_PRESERVATION",
  "ACCEPTANCE_CRITERIA",
  "PROJECT_MEMORY_REQUIREMENTS",
  "FINAL_DELIVERABLES",
  "STOP_CONDITION",
].map((x) => "CONTRACT/" + x + ".md");
export const headings = [
  "Objective",
  "Dependencies",
  "Execution Instructions",
  "Constraints",
  "Deliverables",
  "Acceptance Criteria",
];
export const msPath = (id: string) => "MILESTONE_PROMPTS/" + id + ".md";
export const mid = (n: number) => "M" + String(n).padStart(2, "0");
export const hash = async (v: Uint8Array) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", v as Uint8Array<ArrayBuffer>),
    ),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
export const same = (a: Uint8Array, b: Uint8Array) =>
  a.length === b.length && a.every((v, i) => v === b[i]);
export const nat = z.number().int().nonnegative(),
  positive = nat.positive();
export const bytes = z.object({ byteStart: nat, byteEnd: nat });
export const span = bytes
  .extend({
    startLine: positive,
    startColumn: positive,
    endLine: positive,
    endColumn: positive,
  })
  .refine(
    (r) =>
      r.byteEnd >= r.byteStart &&
      r.endLine >= r.startLine &&
      (r.endLine > r.startLine || r.endColumn >= r.startColumn),
  );
export type Span = z.infer<typeof span>;
export const sha = z.string().regex(/^[a-f0-9]{64}$/);
export const mId = z.string().regex(/^M(?:\d\d|[1-9]\d{2,})$/);
export const reqId = z.string().regex(/^REQ-(?!0000$)(?:\d{4}|[1-9]\d{4,})$/);
export const acId = z.string().regex(/^AC-(?!0000$)(?:\d{4}|[1-9]\d{4,})$/);
export const section = z.object({
  key: z.string(),
  scope: z.enum(["GLOBAL", "MILESTONE"]),
  milestoneId: mId.optional(),
  source: span,
});
export type Section = z.infer<typeof section>;
export const milestone = z.object({
  id: mId,
  dependencies: z.array(mId),
  sections: z.array(section).length(6),
  source: span,
});
export type Milestone = z.infer<typeof milestone>;
export const req = z.object({
  id: reqId,
  sectionKey: z.string(),
  milestoneId: mId.optional(),
  source: span,
});
export const ac = req.extend({ id: acId, covers: z.array(reqId).nonempty() });
export const diag = z.object({
  code: z.string(),
  messageKey: z.string(),
  severity: z.enum(["ERROR", "BLOCKER", "WARNING"]),
  section: z.string(),
  sourceRange: span.optional(),
  expected: z.string(),
  actual: z.string(),
});
export type Diagnostic = z.infer<typeof diag>;
export const ir = z.object({
  dpisVersion: z.literal("1.0"),
  sourceSha256: sha,
  globalSections: z.array(section).length(9),
  milestones: z.array(milestone).nonempty(),
  requirements: z.array(req).nonempty(),
  acceptanceCriteria: z.array(ac).nonempty(),
  diagnostics: z.array(diag),
});
export type IR = z.infer<typeof ir>;
export const graphSchema = z.object({
  nodes: z.array(mId).nonempty(),
  edges: z.array(z.object({ from: mId, to: mId })),
  order: z.array(mId).nonempty(),
});
export const initialSchema = z.object({
  schemaVersion: z.literal("1.0"),
  currentMilestone: z.null(),
  nextMilestone: z.literal("M00"),
  milestones: z
    .array(
      z.object({
        id: mId,
        dependencies: z.array(mId),
        status: z.literal("PENDING"),
        evidence: z.array(z.never()).length(0),
      }),
    )
    .nonempty(),
});
export const tokenizer = "gpt-tokenizer 4.1.2 / cl100k_base";
export const budgetSchema = z.object({
  tokenizer: z.literal(tokenizer),
  source: nat,
  files: z.record(z.string(), nat),
  global: nat,
  effective: z.record(mId, nat),
  target: positive.nullable(),
  excluded: z.array(z.string()),
  warnings: z.array(mId),
});
export const manifestSchema = z.object({
  packageVersion: z.enum(["1.0", "3.0"]),
  mode: z.literal("HEAVY").optional(),
  packageId: sha.optional(),
  session: z.record(z.string(), z.unknown()).optional(),
  dpisVersion: z.literal("1.0"),
  compilerVersion: z.enum(["1.0.0", "1.0.1", "1.1.0", "3.0.0"]),
  templateVersion: z.enum(["1.0", "3.0"]),
  tokenizer: z.literal(tokenizer),
  config: z.object({
    lang: z.enum(["ID", "EN"]),
    target: positive.nullable(),
    kind: z.enum(["md", "txt", "paste"]),
  }),
  originalPath: z.string(),
  sourcePath: z.string(),
  originalSha256: sha,
  sourceSha256: sha,
  order: z.array(mId).nonempty(),
  files: z.array(z.object({ path: z.string(), size: nat })),
  checksums: z.literal("SOURCE/SHA256SUMS"),
});
export const out = bytes.extend({ path: z.string() });
const metric = z.object({
  n: nat,
  d: positive,
  percent: z.number().min(0).max(100),
});
export const coverageSchema = z.object({
  source_byte_coverage: metric,
  substantive_emission_coverage: metric,
  declared_requirement_mapping: metric,
  declared_requirement_acceptance_coverage: metric,
});
export const traceSchema = z.object({
  requirements: z
    .array(req.extend({ output: out, coveredBy: z.array(acId).nonempty() }))
    .nonempty(),
  acceptanceCriteria: z.array(ac.extend({ output: out })).nonempty(),
  coverage: coverageSchema,
});
export const mapSchema = z.object({
  sourceSha256: sha,
  originalSha256: sha,
  coverage: coverageSchema,
  partitions: z
    .array(
      z.object({
        source: span,
        classification: z.enum(["EMITTED", "STRUCTURAL_ONLY"]),
        outputs: z.array(out),
      }),
    )
    .nonempty(),
  generated: z.array(out),
});
export type Files = Record<string, Uint8Array>;

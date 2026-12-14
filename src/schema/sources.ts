/** Bibliographie référencée par les champs `source` (partie E). */
import { z } from "zod";
import { SourceId } from "./common";

export const SourceEntry = z.strictObject({
  id: SourceId,
  kind: z.enum(["web", "book", "article", "pdf", "map", "dataset", "image", "compilation"]),
  title: z.string().min(1),
  authors: z.array(z.string()).optional(),
  year: z.number().int().optional(),
  publisher: z.string().optional(),
  url: z.url().optional(),
  /** non consultée / consultée / inaccessible depuis l'environnement de développement. */
  status: z.enum(["unconsulted", "consulted", "inaccessible", "offline"]),
  consulted: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  note: z.string().optional(),
});
export type SourceEntry = z.infer<typeof SourceEntry>;

export const SourcesFile = z.strictObject({
  $schema: z.string().optional(),
  sources: z.array(SourceEntry),
}).superRefine((f, ctx) => {
  const seen = new Set<string>();
  f.sources.forEach((s, i) => {
    if (seen.has(s.id)) ctx.addIssue({ code: "custom", path: ["sources", i, "id"], message: `source en double : ${s.id}` });
    seen.add(s.id);
  });
});
export type SourcesFile = z.infer<typeof SourcesFile>;

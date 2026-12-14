/**
 * Validation de toutes les données de `data/` : schéma Zod de chaque fichier, puis vérifications
 * croisées (références de sources, fichiers référencés, unicité).
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { z } from "zod";
import { EquipmentCatalog, OobFile, ScenarioFile, SourcesFile } from "../../src/schema";

export interface FileReport { file: string; kind: string; ok: boolean; errors: string[]; warnings: string[] }
export interface ValidationReport { files: FileReport[]; errors: number; warnings: number }

interface Rule { kind: string; match: (name: string) => boolean; schema?: z.ZodType; pendingMilestone?: number }

const RULES: Rule[] = [
  { kind: "sources", match: (n) => n === "sources.json", schema: SourcesFile },
  { kind: "scenario", match: (n) => n === "scenario.json", schema: ScenarioFile },
  { kind: "oob", match: (n) => /^oob\.(de|su)\.json$/.test(n), schema: OobFile },
  { kind: "equipment", match: (n) => n === "equipment.json", schema: EquipmentCatalog },
  { kind: "terrain", match: (n) => n === "terrain.geojson", pendingMilestone: 1 },
  { kind: "ai-plan", match: (n) => /^ai-plan\.(de|su)\.json$/.test(n), pendingMilestone: 7 },
];

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (name.endsWith(".src")) continue; // données brutes téléchargées (altitude)
      walk(p, out);
    } else if (/\.(geo)?json$/.test(name)) out.push(p);
  }
  return out;
}

/** Collecte toutes les références `source: [...]` d'un document JSON, avec leur chemin. */
function collectSourceRefs(v: unknown, path: string, out: { id: string; path: string }[]): void {
  if (Array.isArray(v)) v.forEach((x, i) => collectSourceRefs(x, `${path}[${i}]`, out));
  else if (v && typeof v === "object") {
    for (const [k, x] of Object.entries(v)) {
      if (k === "source" && Array.isArray(x)) x.forEach((id, i) => typeof id === "string" && out.push({ id, path: `${path}.source[${i}]` }));
      else collectSourceRefs(x, `${path}.${k}`, out);
    }
  }
}

export function validateDataDir(root: string): ValidationReport {
  const files = existsSync(root) ? walk(root) : [];
  const reports: FileReport[] = [];
  const parsed = new Map<string, { kind: string; data: unknown }>();

  for (const f of files) {
    const rel = relative(root, f);
    const rule = RULES.find((r) => r.match(basename(f)));
    const rep: FileReport = { file: rel, kind: rule?.kind ?? "?", ok: true, errors: [], warnings: [] };
    reports.push(rep);
    let data: unknown;
    try {
      data = JSON.parse(readFileSync(f, "utf8"));
    } catch (e) {
      rep.errors.push(`JSON invalide : ${(e as Error).message}`);
      continue;
    }
    if (!rule) {
      rep.errors.push("type de fichier inconnu : ajouter une règle dans tools/lib/validate.ts");
      continue;
    }
    if (!rule.schema) {
      rep.warnings.push(`pas encore de schéma (prévu au jalon ${rule.pendingMilestone})`);
      parsed.set(f, { kind: rule.kind, data });
      continue;
    }
    const res = rule.schema.safeParse(data);
    if (!res.success) rep.errors.push(z.prettifyError(res.error));
    else parsed.set(f, { kind: rule.kind, data: res.data });
  }

  // --- Vérifications croisées ---------------------------------------------------------------
  const knownSources = new Set<string>();
  for (const { kind, data } of parsed.values()) {
    if (kind === "sources") for (const s of (data as SourcesFile).sources) knownSources.add(s.id);
  }
  const byFile = new Map(reports.map((r) => [join(root, r.file), r]));
  for (const [f, { kind, data }] of parsed) {
    const rep = byFile.get(f)!;
    const refs: { id: string; path: string }[] = [];
    collectSourceRefs(data, "", refs);
    for (const r of refs) if (!knownSources.has(r.id)) rep.errors.push(`source inconnue « ${r.id} » (${r.path})`);

    if (kind === "scenario") {
      const s = data as ScenarioFile;
      const dir = dirname(f);
      if (!existsSync(join(dir, "sources.json"))) rep.errors.push("sources.json manquant dans le dossier du scénario");
      if (!existsSync(join(dir, s.map.terrain))) rep.warnings.push(`terrain « ${s.map.terrain} » absent (prévu au jalon 1)`);
      for (const side of Object.values(s.sides)) {
        if (!existsSync(join(dir, side.aiPlan))) rep.warnings.push(`plan d'IA « ${side.aiPlan} » absent (prévu au jalon 7)`);
      }
      for (const side of ["de", "su"]) {
        if (!existsSync(join(dir, `oob.${side}.json`))) rep.warnings.push(`oob.${side}.json absent (prévu au jalon 2)`);
      }
    }
  }

  for (const r of reports) r.ok = r.errors.length === 0;
  return {
    files: reports,
    errors: reports.reduce((n, r) => n + r.errors.length, 0),
    warnings: reports.reduce((n, r) => n + r.warnings.length, 0),
  };
}

/** `npm run validate` : vérifie toutes les données de data/. Code de sortie 1 en cas d'erreur. */
import { join } from "node:path";
import { validateDataDir } from "./lib/validate";

const root = join(import.meta.dirname, "..", "data");
const report = validateDataDir(root);

for (const f of report.files) {
  console.log(`${f.ok ? "✔" : "✖"} ${f.file} [${f.kind}]`);
  for (const e of f.errors) console.log(e.split("\n").map((l) => `    ✖ ${l}`).join("\n"));
  for (const w of f.warnings) console.log(`    ⚠ ${w}`);
}
console.log(`\n${report.files.length} fichier(s), ${report.errors} erreur(s), ${report.warnings} avertissement(s).`);
if (report.files.length === 0) {
  console.log("Aucune donnée trouvée.");
  process.exit(1);
}
process.exit(report.errors > 0 ? 1 : 0);

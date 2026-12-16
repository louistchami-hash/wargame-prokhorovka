/**
 * Sélecteur d'échelon (demande du 16/12) : Auto (le niveau affiché suit le zoom) ou verrouillé sur Corps, Division,
 * Régiment ou Bataillon quel que soit le zoom. Case « Ouvrir au survol ».
 */
import { LOCK_TIERS } from "../../render/palette";
import { echelonLock, hoverOpen, layers } from "../state";

export function EchelonBar() {
  const lock = echelonLock.value;
  return (
    <div class="panel echelon-bar" role="toolbar" aria-label="Échelon affiché">
      <span class="eb-label">Échelon</span>
      <div class="eb-seg" role="radiogroup" aria-label="Échelon affiché">
        <button type="button" role="radio" aria-checked={lock === null} class={lock === null ? "on" : ""} title="Le niveau affiché suit le zoom" onClick={() => { echelonLock.value = null; }}>Auto</button>
        {LOCK_TIERS.map((t) => (
          <button key={t.level} type="button" role="radio" aria-checked={lock === t.level} class={lock === t.level ? "on" : ""}
            title={`Toujours afficher les ${t.label}, quel que soit le zoom`} onClick={() => { echelonLock.value = t.level; }}>{t.short}</button>
        ))}
      </div>
      <span class="eb-label">Calques</span>
      <div class="eb-seg" role="group" aria-label="Calques">
        {([["zones", "Zones", "Zones de toutes les unités affichées (partage de l'espace)"], ["links", "Liens QG", "Liens de toutes les unités affichées vers leur QG"], ["density", "Densité", "Zones teintées selon la densité (valeur de combat par km²)"]] as const).map(([k, label, title]) => (
          <button key={k} type="button" aria-pressed={layers.value[k]} class={layers.value[k] ? "on" : ""} title={title} onClick={() => { layers.value = { ...layers.value, [k]: !layers.value[k] }; }}>{label}</button>
        ))}
      </div>
      <label class="eb-hover" title="Une formation s'ouvre quand la souris reste un instant dessus">
        <input type="checkbox" checked={hoverOpen.value} onChange={(e) => { hoverOpen.value = (e.currentTarget as HTMLInputElement).checked; }} />
        Ouvrir au survol
      </label>
    </div>
  );
}

/**
 * État de l'interface (pas de l'état de jeu) : sélection, formations ouvertes, panneau. Signals Preact.
 * La carte reçoit ces valeurs par ses méthodes (setSelection, setOpened) : le rendu ne dépend pas de Preact.
 */
import { computed, signal } from "@preact/signals";

export const selection = signal<readonly string[]>([]);
/** Formations ouvertes par double-clic (persistantes) et ouverture temporaire (touche Alt maintenue). */
export const opened = signal<ReadonlySet<string>>(new Set());
export const previewOpen = signal<string | null>(null);
export const effectiveOpened = computed<ReadonlySet<string>>(() => {
  const p = previewOpen.value;
  if (!p || opened.value.has(p)) return opened.value;
  return new Set([...opened.value, p]);
});
export const panelOpen = signal(true);

export function selectOnly(ids: readonly string[]): void {
  selection.value = [...new Set(ids)].sort();
}
export function toggleSelected(id: string): void {
  const s = new Set(selection.value);
  if (s.has(id)) s.delete(id); else s.add(id);
  selection.value = [...s].sort();
}
export function addToSelection(ids: readonly string[]): void {
  selection.value = [...new Set([...selection.value, ...ids])].sort();
}
export function toggleOpened(id: string): void {
  const s = new Set(opened.value);
  if (s.has(id)) s.delete(id); else s.add(id);
  opened.value = s;
}
export function closeAll(): void {
  opened.value = new Set();
}

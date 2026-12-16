/**
 * État de l'interface (pas de l'état de jeu) : sélection, formations ouvertes, panneau. Signals Preact.
 * La carte reçoit ces valeurs par ses méthodes (setSelection, setOpened) : le rendu ne dépend pas de Preact.
 */
import { computed, effect, signal } from "@preact/signals";

/** Préférences d'affichage gardées d'une visite à l'autre (navigateur seulement). */
function stored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`prokhorovka.${key}`);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}
function persist<T>(key: string, s: { value: T }): void {
  effect(() => {
    try { localStorage.setItem(`prokhorovka.${key}`, JSON.stringify(s.value)); } catch { /* stockage indisponible */ }
  });
}

export const selection = signal<readonly string[]>([]);
/** Formations ouvertes par double-clic (persistantes). */
export const opened = signal<ReadonlySet<string>>(new Set());
/**
 * Formations ouvertes temporairement (survol ou touche Alt), de la plus large à la plus fine : on peut ouvrir une division
 * puis, dedans, un régiment.
 */
export const previewStack = signal<readonly string[]>([]);
/** Ancêtres de chaque unité (fournis au démarrage) : ouvrir un régiment en aperçu ouvre aussi sa division. */
export const ancestorsOf = { get: (_id: string): readonly string[] => [] as readonly string[] };
export const effectiveOpened = computed<ReadonlySet<string>>(() => {
  const st = previewStack.value;
  if (st.length === 0) return opened.value;
  const out = new Set(opened.value);
  for (const id of st) {
    out.add(id);
    for (const a of ancestorsOf.get(id)) out.add(a);
  }
  return out;
});
/** Échelon affiché verrouillé (1 corps … 4 bataillons) ; null : il suit le zoom. */
export const echelonLock = signal<number | null>(stored<number | null>("echelonLock", null));
persist("echelonLock", echelonLock);
/** Ouvrir une formation en passant la souris dessus (avec un délai). */
export const hoverOpen = signal<boolean>(stored("hoverOpen", true));
persist("hoverOpen", hoverOpen);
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

/** Calques optionnels (C §12 révisé) : par défaut, rien d'autre que les pions et le territoire. */
export const layers = signal<{ zones: boolean; links: boolean; density: boolean }>(stored("layers", { zones: false, links: false, density: false }));
persist("layers", layers);

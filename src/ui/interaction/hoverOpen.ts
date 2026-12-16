/**
 * Ouverture d'une formation au survol (demande du 16/12) : après un court délai au-dessus d'un pion de formation, elle
 * s'ouvre ; elle reste ouverte tant que le pointeur est dans sa zone d'opération, puis se referme après un délai.
 * Alt maintenu ouvre tout de suite. Désactivable (préférence « Ouvrir au survol »).
 * On peut ouvrir une division, puis un régiment dedans : les ouvertures s'empilent.
 */
import type { MapView } from "../../render/MapView";
import type { UnitView } from "../../sim/scenario/unitViews";
import { hoverOpen, previewStack } from "../state";

export const HOVER_OPEN_MS = 550;
export const HOVER_CLOSE_MS = 400;

export interface HoverOpener {
  /** À appeler à chaque mouvement du pointeur hors geste (coordonnées écran). */
  move(x: number, y: number, alt: boolean): void;
  /** Tout refermer (pointeur sorti de la carte, Échap). */
  reset(): void;
  /** Annuler les ouvertures et fermetures en attente (début d'un geste). */
  pause(): void;
  /** Formation ouverte en aperçu la plus fine qui contient le point (pour un clic dans sa zone). */
  innermostAt(x: number, y: number): string | null;
}

export function createHoverOpener(view: MapView, views: ReadonlyMap<string, UnitView>): HoverOpener {
  let openTimer: ReturnType<typeof setTimeout> | undefined;
  let pendingOpen: string | null = null;
  let closeTimer: ReturnType<typeof setTimeout> | undefined;
  let pendingLength = -1;

  const open = (id: string): void => {
    const st = previewStack.value;
    if (st.includes(id)) return;
    // Une formation incluse dans la dernière ouverte s'empile ; sinon elle remplace la pile.
    const top = st[st.length - 1];
    const v = views.get(id);
    previewStack.value = top && v?.ancestors.includes(top) ? [...st, id] : [id];
  };

  const cancelOpen = (): void => { clearTimeout(openTimer); pendingOpen = null; };
  const cancelClose = (): void => { clearTimeout(closeTimer); pendingLength = -1; };

  /** Nombre d'ouvertures à garder : jusqu'à la plus fine dont la zone contient le point. */
  const keepLength = (x: number, y: number): number => {
    const st = previewStack.value;
    for (let k = st.length - 1; k >= 0; k--) if (view.formationContains(st[k]!, x, y)) return k + 1;
    return 0;
  };

  return {
    move(x, y, alt) {
      const hit = view.hitTest(x, y);
      const formation = hit?.kind === "unit" && !views.get(hit.id)?.isLeaf ? hit.id : null;
      if (formation && alt) { cancelOpen(); open(formation); }
      else if (formation && hoverOpen.value) {
        if (pendingOpen !== formation) {
          cancelOpen();
          pendingOpen = formation;
          openTimer = setTimeout(() => { pendingOpen = null; open(formation); }, HOVER_OPEN_MS);
        }
      } else cancelOpen();
      const st = previewStack.value;
      if (st.length === 0) return;
      const keep = keepLength(x, y);
      if (keep === st.length) { cancelClose(); return; }
      if (pendingLength !== keep) {
        cancelClose();
        pendingLength = keep;
        closeTimer = setTimeout(() => { pendingLength = -1; previewStack.value = previewStack.value.slice(0, keep); }, alt ? 0 : HOVER_CLOSE_MS);
      }
    },
    reset() {
      cancelOpen();
      cancelClose();
      if (previewStack.value.length) previewStack.value = [];
    },
    pause() {
      cancelOpen();
      cancelClose();
    },
    innermostAt(x, y) {
      const k = keepLength(x, y);
      return k > 0 ? previewStack.value[k - 1]! : null;
    },
  };
}

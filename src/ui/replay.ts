/**
 * Relecture animée du dernier tour (C §3, phase de compte rendu) : lecture, pause, vitesse, curseur. L'heure de jeu à
 * vitesse ×1 dure 12 s. Affichage seulement : la relecture ne touche pas à l'état de la partie.
 */
import { computed, signal } from "@preact/signals";
import { lastReplay } from "./game";

/** Durée d'une heure de jeu relue à vitesse ×1 (ms). */
export const HOUR_MS = 12_000;
export const SPEEDS = [0.5, 1, 2, 4] as const;

/** Instant de la relecture (0 = début du tour, 1 = fin). */
export const replayT = signal(1);
export const playing = signal(false);
export const speed = signal<number>(1);
/** La relecture est-elle ouverte (pions sur leurs trajectoires) ? */
export const replayOpen = signal(false);

/** Minute de jeu affichée pendant la relecture. */
export const replayMinute = computed(() => {
  const r = lastReplay.value;
  return r ? Math.round(r.from + (r.to - r.from) * replayT.value) : 0;
});

let raf = 0;
let last = 0;

function tick(now: number): void {
  const r = lastReplay.value;
  if (!playing.value || !r) { raf = 0; return; }
  const dt = last ? now - last : 0;
  last = now;
  const hours = (r.to - r.from) / 60 || 1;
  const t = Math.min(1, replayT.value + (dt * speed.value) / (HOUR_MS * hours));
  replayT.value = t;
  if (t >= 1) { playing.value = false; raf = 0; return; }
  raf = requestAnimationFrame(tick);
}

export function play(): void {
  if (!lastReplay.value) return;
  if (replayT.value >= 1) replayT.value = 0;
  replayOpen.value = true;
  playing.value = true;
  last = 0;
  if (!raf) raf = requestAnimationFrame(tick);
}

export function pause(): void {
  playing.value = false;
}

export function seek(t: number): void {
  replayOpen.value = true;
  replayT.value = Math.max(0, Math.min(1, t));
}

/** Va à une minute de jeu du tour relu. */
export function seekMinute(minute: number): void {
  const r = lastReplay.value;
  if (!r) return;
  pause();
  seek((minute - r.from) / Math.max(1, r.to - r.from));
}

/** Ferme la relecture : les pions reviennent à l'état courant (fin du tour). */
export function closeReplay(): void {
  pause();
  replayT.value = 1;
  replayOpen.value = false;
}

/** Nouveau tour résolu : la relecture démarre depuis le début. */
export function startReplay(): void {
  replayT.value = 0;
  replayOpen.value = true;
  play();
}

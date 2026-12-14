/**
 * Palette et réglages de style (partie C §12) : fond topographique clair et coloré, comme les miniatures
 * « La Bataille de France ». Uniquement de l'affichage.
 */
export const FONT = "'Roboto Condensed', 'Arial Narrow', Arial, sans-serif";

export const SIDE_FILL: Record<"DE" | "SU", number> = {
  DE: 0x9a9da1, // gris
  SU: 0xb5473d, // rouge brique
};
export const COUNTER_INK = 0x161616;

/** Teintes hypsométriques très légères (bas → haut), multipliées par l'ombrage. */
export const RELIEF = {
  low: [0xe4, 0xec, 0xd3] as const,
  high: [0xf4, 0xee, 0xdc] as const,
  /** Exagération verticale de l'ombrage et amplitude (ombrage léger). */
  exaggeration: 2.2,
  shadeMin: 0.8,
  shadeMax: 1.04,
  azimuthDeg: 315,
  altitudeDeg: 45,
};

export interface AreaStyle { fill: number; alpha: number; edge?: number; edgeAlpha?: number; edgePx?: number; dashed?: boolean }
export const AREA_STYLE: Record<string, AreaStyle> = {
  floodplain: { fill: 0xd2e7dc, alpha: 0.75 },
  wetland: { fill: 0xa9d3ee, alpha: 0.7, edge: 0x7fb6df, edgeAlpha: 0.8, edgePx: 0.8 },
  wood: { fill: 0x9cc884, alpha: 0.85, edge: 0x79ad62, edgeAlpha: 0.9, edgePx: 0.8 },
  balka: { fill: 0xb7c48f, alpha: 0.45, edge: 0x7d6a3e, edgeAlpha: 0.75, edgePx: 1.1, dashed: true },
  village: { fill: 0xbfbcb8, alpha: 0.9, edge: 0x8e8a85, edgeAlpha: 0.9, edgePx: 0.8 },
  town: { fill: 0xb3aea8, alpha: 0.92, edge: 0x7e7973, edgeAlpha: 0.9, edgePx: 1 },
  sovkhoz: { fill: 0xc9b998, alpha: 0.92, edge: 0x8a7550, edgeAlpha: 0.95, edgePx: 1 },
};
/** Ordre de dessin des zones (du dessous vers le dessus). */
export const AREA_ORDER = ["floodplain", "wetland", "balka", "wood", "village", "sovkhoz", "town"];

export interface LineStyle { color: number; px: number; casing?: number; casingPx?: number; alpha?: number }
export const LINE_STYLE: Record<string, LineStyle> = {
  stream: { color: 0x58a0e4, px: 1.1 },
  river: { color: 0x2f86dc, px: 3.2 },
  road_dirt: { color: 0xdcc58f, px: 1.4 },
  road_main: { color: 0xfbf2d0, px: 3.2, casing: 0xb79a5c, casingPx: 5.2 },
  railway: { color: 0x1c1c1c, px: 1.6 },
  rail_embankment: { color: 0x1c1c1c, px: 1.8, casing: 0xa99f8e, casingPx: 4.6, alpha: 1 },
  at_ditch: { color: 0x7b2d8e, px: 2.4 },
};
export const LINE_ORDER = ["stream", "river", "road_dirt", "road_main", "railway", "rail_embankment", "at_ditch"];

export const LABEL = {
  ink: 0x2a2a2a,
  halo: 0xffffff,
  water: 0x1f5fa8,
  height: 0x1a1a1a,
};

/** Seuils du zoom sémantique (px par mètre) : en dessous, on affiche les corps et armées. Paramétrable. */
export const ZOOM_TIERS = { corpsBelow: 0.085 };

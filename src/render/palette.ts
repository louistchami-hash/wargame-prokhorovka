/**
 * Palette et réglages de style (partie C §12) : fond topographique clair et coloré, comme les miniatures
 * « La Bataille de France ». Uniquement de l'affichage.
 */
export const FONT = "'Roboto Condensed', 'Arial Narrow', Arial, sans-serif";

export const SIDE_FILL: Record<"DE" | "SU", number> = {
  DE: 0x9a9da1, // gris
  SU: 0xb5473d, // rouge brique
};
export const COUNTER_INK = 0x111111;

/** Géométrie des pions (pixels écran) : cadre noir épais, ombre portée légère (référence : carte de Bergen). */
export const COUNTER = {
  small: { w: 46, h: 30 },
  big: { w: 54, h: 36 },
  border: 2.6,
  shadow: { dx: 2.5, dy: 2.5, alpha: 0.32 },
};

/** Teintes hypsométriques très légères (bas → haut), multipliées par l'ombrage. */
export const RELIEF = {
  low: [0xe0, 0xeb, 0xc8] as const,
  high: [0xf6, 0xef, 0xd6] as const,
  /** Exagération verticale de l'ombrage et amplitude (ombrage léger). */
  exaggeration: 2.6,
  shadeMin: 0.74,
  shadeMax: 1.05,
  azimuthDeg: 315,
  altitudeDeg: 45,
};

export interface AreaStyle { fill: number; alpha: number; edge?: number; edgeAlpha?: number; edgePx?: number; dashed?: boolean }
export const AREA_STYLE: Record<string, AreaStyle> = {
  floodplain: { fill: 0xbfe2ee, alpha: 0.8 },
  wetland: { fill: 0x7fc0ef, alpha: 0.8, edge: 0x3f8fd6, edgeAlpha: 0.9, edgePx: 0.9 },
  wood: { fill: 0x76b85a, alpha: 0.92, edge: 0x4f9437, edgeAlpha: 0.95, edgePx: 0.9 },
  balka: { fill: 0xbcc78a, alpha: 0.55, edge: 0x6e5a2e, edgeAlpha: 0.85, edgePx: 1.2, dashed: true },
  village: { fill: 0xa9a6a2, alpha: 0.95, edge: 0x6f6b66, edgeAlpha: 0.95, edgePx: 0.9 },
  town: { fill: 0x9c9893, alpha: 0.95, edge: 0x5f5b56, edgeAlpha: 0.95, edgePx: 1 },
  sovkhoz: { fill: 0xc2ac80, alpha: 0.95, edge: 0x7a6337, edgeAlpha: 0.95, edgePx: 1.1 },
};
/** Ordre de dessin des zones (du dessous vers le dessus). */
export const AREA_ORDER = ["floodplain", "wetland", "balka", "wood", "village", "sovkhoz", "town"];

export interface LineStyle { color: number; px: number; casing?: number; casingPx?: number; alpha?: number }
export const LINE_STYLE: Record<string, LineStyle> = {
  stream: { color: 0x3a8ee6, px: 1.3 },
  river: { color: 0x1c74dc, px: 3.6 },
  road_dirt: { color: 0xdcc58f, px: 1.4 },
  road_main: { color: 0xfbf2d0, px: 3.2, casing: 0xb79a5c, casingPx: 5.2 },
  railway: { color: 0x111111, px: 1.8 },
  rail_embankment: { color: 0x111111, px: 2, casing: 0xffffff, casingPx: 5, alpha: 1 },
  at_ditch: { color: 0x7b2d8e, px: 2.4 },
};
export const LINE_ORDER = ["stream", "river", "road_dirt", "road_main", "railway", "rail_embankment", "at_ditch"];

export const LABEL = {
  ink: 0x2a2a2a,
  halo: 0xffffff,
  water: 0x1660c0,
  height: 0x1a1a1a,
};

/** Seuils du zoom sémantique (px par mètre) : en dessous, on affiche les corps et armées. Paramétrable. */
export const ZOOM_TIERS = { corpsBelow: 0.085 };

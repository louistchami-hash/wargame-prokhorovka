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

/**
 * Zoom sémantique (paramétrable) : niveau d'organisation affiché selon l'échelle (px par mètre).
 * 0 = armées et corps, 2 = divisions et corps blindés, 3 = régiments et brigades, 4 = bataillons.
 */
export const ZOOM_TIERS: { below: number; level: number; label: string }[] = [
  { below: 0.07, level: 0, label: "armées et corps" },
  { below: 0.16, level: 2, label: "divisions" },
  { below: 0.36, level: 3, label: "régiments et brigades" },
  { below: Infinity, level: 4, label: "bataillons" },
];
/** Échelons du sélecteur de verrouillage (C §5.2, demande du 16/12) : le niveau affiché ne suit plus le zoom. */
export const LOCK_TIERS: { level: number; label: string; short: string }[] = [
  { level: 1, label: "corps", short: "Corps" },
  { level: 2, label: "divisions", short: "Division" },
  { level: 3, label: "régiments et brigades", short: "Régiment" },
  { level: 4, label: "bataillons", short: "Bataillon" },
];
export const tierForScale = (scale: number): { level: number; label: string } => ZOOM_TIERS.find((t) => scale < t.below)!;

/** Taille des pions selon le niveau d'organisation (pixels). */
export const COUNTER_SIZE: Record<number, { w: number; h: number }> = {
  0: { w: 54, h: 36 }, 1: { w: 54, h: 36 }, 2: { w: 46, h: 30 }, 3: { w: 40, h: 27 }, 4: { w: 34, h: 23 },
};
export const SELECTION_COLOR = 0xffc400;

/** Zones d'opération des formations (enveloppes) : remplissage léger, contour marqué, couleur du camp. */
export const ENVELOPE_STYLE: Record<"DE" | "SU", { fill: number; edge: number }> = {
  DE: { fill: 0x6f757c, edge: 0x3d4248 },
  SU: { fill: 0xc8463b, edge: 0x9a2219 },
};
export const ENVELOPE = {
  fillAlpha: 0.1,
  edgeAlpha: 0.85,
  edgePx: 1.8,
  /** Enveloppe de contexte (division ou régiment ouvert) : contour seul, plus discret. */
  contextFillAlpha: 0.035,
  contextEdgeAlpha: 0.7,
  contextEdgePx: 1.4,
  /** Élargissement autour des éléments : au moins bufferPx pixels écran et bufferMin_m mètres. */
  bufferPx: 26,
  bufferMin_m: 220,
};

/** Bandes de front (C §6.1) : épaisseur et opacité selon la densité, couleur de « mince » (pâle) à « solide » (foncée). */
export const FRONT_STYLE: Record<"DE" | "SU", { thin: number; solid: number }> = {
  DE: { thin: 0xb9bec4, solid: 0x2c3136 },
  SU: { thin: 0xf2a79e, solid: 0x8e1d15 },
};
export const FRONT = {
  /** Densités (valeur de combat effective par km) qui donnent une bande mince et une bande pleine (échelle logarithmique). */
  densityThin: 0.7,
  densitySolid: 60,
  minPx: 3,
  maxPx: 9,
  minAlpha: 0.45,
  maxAlpha: 0.92,
};
/** Liens au QG selon leur qualité (C §5.3) : couleur, puis pointillés, puis clignotement. */
export const LINK = { good: 0x4a4f55, goodSU: 0x8e3a32, warn: 0xd98a00, bad: 0xc0281c, px: 1.2 };
/** Ordres planifiés et aperçus. */
export const ORDER_STYLE = { path: 0x1d4f91, hold: 0x1d4f91, preview: 0x0b63ce, reserve: 0x6a3d9a, handle: 0xffffff, handleEdge: 0x0b63ce };

/**
 * Paliers d'échelle des couches dessinées en mètres avec une épaisseur écran (enveloppes, fronts, liens, ordres) : elles ne
 * sont redessinées que quand l'échelle franchit un palier (épaisseurs justes à ±20 % près).
 */
export const SCALE_STEP = 1.5;
export const scaleBucket = (scale: number): number => SCALE_STEP ** Math.round(Math.log(scale) / Math.log(SCALE_STEP));

/** Territoire (C §12 révisé, cartes de l'ISW) : teintes pleines et douces, hachures fines et peu contrastées si disputé. */
export const TERRITORY = {
  // Opacité au contact ; elle tombe à `floor` × cette valeur à environ 2 × fade_m derrière le contact.
  DE: [104, 114, 128, 66] as const,
  SU: [196, 104, 90, 58] as const,
  depth: { fade_m: 1800, floor: 0.12 },
  hatch: { spacingPx: 6, widthPx: 0.7, DE: 0x6e747c, SU: 0xb46458, alpha: 0.2 },
};
/** Zones organiques : couleurs désaturées, remplissage qui s'estompe vers les bords, contour fin à l'intérieur. */
export const ZONE_STYLE = {
  DE: { rgb: [110, 118, 128] as const, edge: 0x4f565e },
  SU: { rgb: [176, 92, 80] as const, edge: 0x8c3f34 },
  fillAlpha: 80, strongAlpha: 110, fadeAt: 0.8, edgePx: 1.6, strongEdgePx: 2.4, edgeAlpha: 0.75,
};
/** Ordres à la sélection : flèches pleines à la couleur du camp, empreinte de défense. */
export const ARROW_STYLE = {
  DE: { fill: 0x56606b, edge: 0x1f2328 },
  SU: { fill: 0xc0392b, edge: 0x4a120c },
  first: { width0Px: 22, width1Px: 16, alpha: 0.92 },
  second: { width0Px: 13, width1Px: 9, alpha: 0.45 },
  headLength: 1.9, headWidth: 2.2, edgePx: 1.2, shadow: { dx: 2, dy: 2, alpha: 0.22 },
};
export const FOOTPRINT_STYLE = { fill: 0x1d4f91, fillAlpha: 0.1, edge: 0x1d4f91, edgePx: 2.2, bandPx: 1.1 };
/** Pastilles d'état sur le pion (2 au plus, alertes d'abord). */
export const BADGE = { radiusPx: 6.5, alert: 0xb3261e, normal: 0x222222 };

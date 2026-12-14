/** État de partie, vues par camp, relecture (CONCEPTION_V1 §3.7). */
import { z } from "zod";
import { EquipmentId, Polyline, SideId, UnitId, Vec2 } from "./common";
import { Order, OrderRuntime } from "./orders";
import { UnitState } from "./units";

export const GameEvent = z.strictObject({
  minute: z.number().int(),
  side: SideId.optional(),
  kind: z.string(),
  units: z.array(UnitId),
  pos: Vec2.optional(),
  text: z.string(),
  data: z.unknown().optional(),
});
export type GameEvent = z.infer<typeof GameEvent>;

export const Contact = z.strictObject({
  lastSeen: z.number().int(),
  pos: Vec2,
  front: Polyline.optional(),
  estStrength: z.enum(["weak", "medium", "strong"]),
  identified: z.boolean(),
  levelSeen: z.number().int(),
});

export const KnowledgeState = z.strictObject({ contacts: z.record(UnitId, Contact) });
export type KnowledgeState = z.infer<typeof KnowledgeState>;

/** Carte d'influence signée ; sérialisée en base64 (Int8Array en mémoire). */
export const ControlGridSaved = z.strictObject({
  cell_m: z.number().positive(), cols: z.number().int().nonnegative(), rows: z.number().int().nonnegative(), data_b64: z.string(),
});

export const Wreck = z.strictObject({
  id: z.string(), pos: Vec2, side: SideId, equipment: EquipmentId, count: z.number().int().positive(), unit: UnitId, since: z.number().int(),
});

/** État de partie sérialisé (sauvegarde). */
export const GameStateSaved = z.strictObject({
  schemaVersion: z.number().int().positive(),
  scenarioId: z.string(),
  optionChoices: z.record(z.string(), z.string()),
  seed: z.number().int().nonnegative(),
  turn: z.number().int().nonnegative(),
  minute: z.number().int().nonnegative(),
  units: z.record(UnitId, UnitState),
  orders: z.record(z.string(), z.strictObject({ order: Order, runtime: OrderRuntime })),
  wrecks: z.array(Wreck),
  control: ControlGridSaved,
  knowledge: z.record(SideId, KnowledgeState),
  objectives: z.record(z.string(), SideId.nullable()),
  log: z.array(GameEvent),
});
export type GameStateSaved = z.infer<typeof GameStateSaved>;

export const ReplayFrame = z.strictObject({
  minute: z.number().int(),
  units: z.record(UnitId, z.strictObject({ pos: Vec2, front: Polyline.optional(), strength: z.number() })),
  contacts: z.array(z.strictObject({ a: UnitId, b: UnitId, zone: Polyline, intensity: z.number() })),
  fire: z.array(z.strictObject({ from: Vec2, to: Vec2, kind: z.enum(["direct", "indirect"]) })),
});
export type ReplayFrame = z.infer<typeof ReplayFrame>;

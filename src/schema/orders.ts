/** Ordres (CONCEPTION_V1 §3.5). */
import { z } from "zod";
import { Deg, Polygon, Polyline, SideId, UnitId, Vec2 } from "./common";
import { Posture } from "./units";

export const OrderId = z.string().min(1);
export type OrderId = z.infer<typeof OrderId>;

export type Condition =
  | { type: "atTime"; minute: number }
  | { type: "lossesExceed"; pct: number }
  | { type: "enemyWithin"; dist_m: number }
  | { type: "orderComplete"; orderId: string }
  | { type: "and" | "or"; of: Condition[] };

/** Condition simple ou composée ; `minute` = minutes depuis le début de la partie. */
export const Condition: z.ZodType<Condition> = z.lazy(() =>
  z.union([
    z.strictObject({ type: z.literal("atTime"), minute: z.number().int().nonnegative() }),
    z.strictObject({ type: z.literal("lossesExceed"), pct: z.number().min(0).max(100) }),
    z.strictObject({ type: z.literal("enemyWithin"), dist_m: z.number().positive() }),
    z.strictObject({ type: z.literal("orderComplete"), orderId: OrderId }),
    z.strictObject({ type: z.enum(["and", "or"]), of: z.array(Condition).min(1) }),
  ]),
);

const fireArea = z.union([
  z.strictObject({ center: Vec2, radius_m: z.number().positive() }),
  z.strictObject({ polygon: Polygon }),
]);

const MoveSpec = z.strictObject({ kind: z.literal("move"), dest: Vec2, route: z.enum(["road", "fastest", "covered"]), facing: Deg.optional() });
const AttackSpec = z.strictObject({ kind: z.literal("attack"), axis: Polyline, objective: Vec2.optional(), intensity: z.enum(["probe", "normal", "allOut"]) });
const HoldSpec = z.strictObject({
  kind: z.literal("hold"), line: Polyline, reserveFraction: z.number().min(0).max(1).optional(), assignments: z.record(UnitId, Polyline).optional(),
});
/** Poignées d'extrémité de la bande de front. */
const FrontageSpec = z.strictObject({ kind: z.literal("frontage"), width_km: z.number().positive(), line: Polyline.optional() });
const PostureSpec = z.strictObject({ kind: z.literal("posture"), posture: Posture, localCounterattack: z.boolean() });
const FireSpec = z.strictObject({
  kind: z.literal("fire"), mission: z.enum(["preparation", "support", "counterbattery", "harass"]), area: fireArea,
  supporting: UnitId.optional(), from: Condition.optional(), durationMin: z.number().positive().optional(),
});
/** Changement d'organigramme (partie C §5.4). */
const ReattachSpec = z.strictObject({ kind: z.literal("reattach"), newParent: UnitId });
const FormGroupSpec = z.strictObject({ kind: z.literal("formGroup"), members: z.array(UnitId).min(1), leaderHQ: UnitId, name: z.string().min(1) });

export const OrderSpec = z.discriminatedUnion("kind", [MoveSpec, AttackSpec, HoldSpec, FrontageSpec, PostureSpec, FireSpec, ReattachSpec, FormGroupSpec]);
export type OrderSpec = z.infer<typeof OrderSpec>;

const baseShape = {
  id: OrderId,
  side: SideId,
  /** Unité ou formation visée (= niveau affiché). */
  target: UnitId,
  issuedAt: z.number().int().nonnegative(),
  /** Ex. « attaquer à 08:30 ». */
  start: Condition.optional(),
  /** Ex. « se replier si les pertes dépassent X % ». */
  abort: z.strictObject({ when: Condition, then: OrderSpec }).optional(),
  /** Ordre de formation dont celui-ci est issu (décomposition par le QG). */
  parentOrder: OrderId.optional(),
};

export const Order = z.discriminatedUnion("kind", [
  MoveSpec.extend(baseShape), AttackSpec.extend(baseShape), HoldSpec.extend(baseShape), FrontageSpec.extend(baseShape),
  PostureSpec.extend(baseShape), FireSpec.extend(baseShape), ReattachSpec.extend(baseShape), FormGroupSpec.extend(baseShape),
]);
export type Order = z.infer<typeof Order>;

export const OrderRuntime = z.strictObject({
  id: OrderId,
  status: z.enum(["inTransmission", "waiting", "active", "done", "aborted", "superseded"]),
  effectiveAt: z.number().int(),
});
export type OrderRuntime = z.infer<typeof OrderRuntime>;

export const OrderSet = z.strictObject({ side: SideId, turn: z.number().int().nonnegative(), orders: z.array(Order) });
export type OrderSet = z.infer<typeof OrderSet>;

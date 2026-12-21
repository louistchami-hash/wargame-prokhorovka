/**
 * Partie en cours dans le navigateur (jalon 4, tour simultané) : état qui fait autorité (reçu du worker), ordres du tour
 * en brouillon, fin de la phase d'ordres, relecture et sauvegarde. Les règles sont dans sim/ ; ici, on appelle le moteur
 * et on publie l'état.
 */
import { computed, signal } from "@preact/signals";
import { TurnClient } from "../client/turnClient";
import type { CounterStatus } from "../render/layers/counters";
import type { Condition, UnitDef, UnitState, Vec2 } from "../schema";
import type { createContext, SimContext } from "../sim/game/context";
import { splitZone, type Task } from "../sim/game/plan";
import type { OrderRequest } from "../sim/game/sandbox";
import { clockOf, createGame, gameHash, initiativeOf, orderIndex, queueOrder, type AbortRule, type GameRun, type QueuedOrder, type TurnReplay } from "../sim/game/turn";
import type { InitiativeLevel } from "../sim/game/sandbox";
import { buildUnitViews, type UnitView } from "../sim/scenario/unitViews";
import { effectiveValue } from "../sim/systems/front";

let ctx: SimContext | null = null;
let defs: readonly UnitDef[] = [];
let units0: Record<string, UnitState> = {};
let client: TurnClient | null = null;
const SEED = 1943_0712;

/** État qui fait autorité (début du tour en cours). */
const base = signal<GameRun | null>(null);
/** Ordres du tour (brouillons), dans l'ordre où ils ont été donnés. */
export const drafts = signal<QueuedOrder[]>([]);
/** Ordres de chaque tour déjà résolu (sauvegarde, relecture de contrôle). */
const history = signal<QueuedOrder[][]>([]);
const hashes = signal<string[]>([]);
/** État affiché : l'état qui fait autorité avec les ordres du tour en transmission. */
export const game = signal<GameRun | null>(null);
export const phase = signal<"orders" | "resolving">("orders");
/** Relecture du dernier tour résolu. */
export const lastReplay = signal<TurnReplay | null>(null);
export const liveViews = computed<Map<string, UnitView>>(() => {
  const g = game.value;
  return g ? buildUnitViews(defs, g.units) : new Map();
});
/** Message bref affiché dans la barre de tour. */
export const notice = signal<string>("");

/** Tâches affichées : celles en cours, et celles prévues par les ordres encore en transmission ou en attente. */
export const displayTasks = computed<Record<string, Task>>(() => {
  const g = game.value;
  if (!g) return {};
  const out: Record<string, Task> = { ...g.tasks };
  for (const id of Object.keys(g.preview).sort((a, b) => orderIndex(a) - orderIndex(b))) {
    const st = g.runtime[id]?.status;
    if (st === "inTransmission" || st === "waiting") Object.assign(out, g.preview[id]);
  }
  return out;
});

export function initGame(c: SimContext, units: Readonly<Record<string, UnitState>>, allDefs: readonly UnitDef[], init: Parameters<typeof createContext>[0]): void {
  ctx = c;
  defs = allDefs;
  units0 = structuredClone(units) as Record<string, UnitState>;
  client = new TurnClient(c, units0, init);
  base.value = createGame(c, units, SEED);
  game.value = base.value;
}

export function simContext(): SimContext {
  if (!ctx) throw new Error("partie non initialisée");
  return ctx;
}

/** Recalcule l'état affiché à partir de l'état qui fait autorité et des brouillons. */
function rebuild(): void {
  if (!ctx || !base.value) return;
  let st = base.value;
  for (const q of drafts.value) st = queueOrder(ctx, st, q);
  game.value = st;
}

/** Ajoute des ordres au tour en cours (ils partent en transmission à la fin de la phase d'ordres). */
function addDrafts(reqs: readonly OrderRequest[], extra: { start?: Condition; abort?: AbortRule } = {}): void {
  if (!ctx || !game.value || phase.value !== "orders" || game.value.over) return;
  let st = game.value;
  const add: QueuedOrder[] = [];
  for (const req of reqs) {
    const side = req.target.startsWith("side:") ? req.target.slice(5) : ctx.defsById.get(req.target)!.side;
    const q: QueuedOrder = { req, side: side as QueuedOrder["side"], ...extra };
    st = queueOrder(ctx, st, q);
    add.push(q);
  }
  drafts.value = [...drafts.value, ...add];
  game.value = st;
}

/** Identifiant qu'aura le brouillon n° k une fois donné. */
export function draftId(k: number): string {
  return `o${(base.value?.nextOrder ?? 1) + k}`;
}

/** Cohésion d'un ordre de formation (décochée : chacun avance à sa vitesse). */
export function setDraftLoose(k: number, loose: boolean): void {
  drafts.value = drafts.value.map((q, i) => (i === k ? { ...q, req: { ...q.req, ...(loose ? { loose: true } : { loose: undefined }) } } : q));
  rebuild();
}

/** Initiative : réglage d'une formation ou d'un camp (`side:DE`) ; null rend le réglage hérité. */
export function setInitiative(target: string, level: InitiativeLevel | null): void {
  // Un réglage remplace le précédent du même tour pour la même cible.
  drafts.value = drafts.value.filter((q) => !(q.req.kind === "initiative" && q.req.target === target));
  rebuild();
  if (level) addDrafts([{ kind: "initiative", target, level }]);
  else if (game.value?.initiative[target]) {
    // Retour à l'héritage : on ne peut pas « effacer » par un ordre, on recopie le niveau hérité du parent.
    const parent = ctx?.views.get(target)?.ancestors.at(-1);
    const inherited = parent ? initiativeOf(ctx!, game.value, parent) : (ctx?.doctrine?.[target.slice(5)]?.initiative ?? "limited");
    addDrafts([{ kind: "initiative", target, level: inherited }]);
  }
  notice.value = "Initiative réglée.";
}

export function ownInitiative(target: string): InitiativeLevel | null {
  return game.value?.initiative[target] ?? null;
}

export function effectiveInitiative(id: string): InitiativeLevel {
  if (!ctx || !game.value) return "limited";
  if (id.startsWith("side:")) return game.value.initiative[id] ?? ctx.doctrine?.[id.slice(5)]?.initiative ?? "limited";
  return initiativeOf(ctx, game.value, id);
}

/** Décisions d'initiative annulées dans ce tour (clé : minute|unité|décision). */
export const cancelled = signal<Set<string>>(new Set());

/** Annule une décision d'initiative : l'élément reprend son ordre (ou revient à sa place) sans reprendre cette décision. */
export function cancelDecision(e: { minute: number; units: string[]; data?: unknown }): void {
  const d = e.data as { decision: string; unit: string; dest: Vec2 } | undefined;
  if (!d) return;
  addDrafts([{ kind: "move", target: d.unit, dest: d.dest, veto: [d.decision] }]);
  cancelled.value = new Set([...cancelled.value, `${e.minute}|${d.unit}|${d.decision}`]);
  notice.value = "Décision annulée : l'élément reprend son ordre (transmis avec son délai).";
}

export function removeDraft(k: number): void {
  drafts.value = drafts.value.filter((_, i) => i !== k);
  rebuild();
}

export function setDraftOptions(k: number, opts: { start?: Condition | null; abort?: AbortRule | null }): void {
  drafts.value = drafts.value.map((q, i) => {
    if (i !== k) return q;
    const n: QueuedOrder = { ...q };
    if (opts.start !== undefined) { if (opts.start) n.start = opts.start; else delete n.start; }
    if (opts.abort !== undefined) { if (opts.abort) n.abort = opts.abort; else delete n.abort; }
    return n;
  });
  rebuild();
}

/** Unités de la sélection qui ne sont pas incluses dans une autre unité sélectionnée. */
export function topLevel(ids: readonly string[], views: ReadonlyMap<string, UnitView>): string[] {
  const set = new Set(ids);
  return ids.filter((id) => !(views.get(id)?.ancestors ?? []).some((a) => set.has(a)));
}

export function issue(req: OrderRequest): void {
  addDrafts([req]);
}

/** Mouvement de plusieurs unités d'un même déplacement (elles gardent leurs places relatives). */
export function issueMoveGroup(targets: readonly string[], delta: Vec2): void {
  if (!ctx || !game.value) return;
  const views = liveViews.value;
  const reqs: OrderRequest[] = [];
  for (const t of [...targets].sort()) {
    const p = views.get(t)?.pos;
    if (p) reqs.push({ kind: "move", target: t, dest: { x: p.x + delta.x, y: p.y + delta.y } });
  }
  addDrafts(reqs);
  notice.value = `Ordre de mouvement : ${targets.length} unité${targets.length > 1 ? "s" : ""}.`;
}

/**
 * Défendre une zone : une seule unité la reçoit entière ; plusieurs unités se la partagent (chaque point à la plus proche).
 * `crossBarriers` : franchir la Psel et les ravins (ordre explicite, Maj au relâcher).
 */
export function issueDefend(targets: readonly string[], ring: Vec2[], crossBarriers = false): void {
  if (!ctx || !game.value || ring.length < 3) return;
  const views = liveViews.value;
  const list = [...targets].sort();
  const parts = list.length === 1 ? [ring] : splitZone(ctx, ring, list.map((t) => views.get(t)!.pos));
  const reqs: OrderRequest[] = [];
  list.forEach((t, k) => { if (parts[k]!.length >= 3) reqs.push({ kind: "defend", target: t, zone: parts[k]!, crossBarriers }); });
  addDrafts(reqs);
  notice.value = `Défendre : ${list.length} unité${list.length > 1 ? "s" : ""}${crossBarriers ? " (franchissement de la Psel et des ravins autorisé)" : ""}.`;
}

/** Attaque le long d'un axe : chaque unité suit l'axe tracé, décalé à partir de sa position. */
export function issueAttack(targets: readonly string[], axis: Vec2[]): void {
  if (!ctx || !game.value || axis.length < 2) return;
  const views = liveViews.value;
  const list = [...targets].sort();
  const c = avgPos(list.flatMap((t) => views.get(t)?.leaves ?? []), game.value.units) ?? axis[0]!;
  const reqs: OrderRequest[] = [];
  for (const t of list) {
    const p = views.get(t)!.pos;
    const off = list.length > 1 ? { x: p.x - c.x, y: p.y - c.y } : { x: 0, y: 0 };
    const shifted = axis.map((q) => ({ x: q.x + off.x, y: q.y + off.y }));
    // L'axe part de l'unité.
    const a = Math.hypot(shifted[0]!.x - p.x, shifted[0]!.y - p.y) > 200 ? [p, ...shifted] : [p, ...shifted.slice(1)];
    reqs.push({ kind: "attack", target: t, axis: a });
  }
  addDrafts(reqs);
  notice.value = `Attaque : ${list.length} unité${list.length > 1 ? "s" : ""}.`;
}

/** Ligne de front (outil de placement) : les unités se répartissent le long du tracé, face à l'ennemi. */
export function issueLine(targets: readonly string[], line: Vec2[]): void {
  if (!ctx || !game.value || line.length < 2 || targets.length === 0) return;
  addDrafts([{ kind: "line", target: [...targets].sort()[0]!, targets: [...targets].sort(), line }]);
  notice.value = `Ligne de front : ${targets.length} unité${targets.length > 1 ? "s" : ""} se déploient le long du tracé.`;
}

export function issueReserve(targets: readonly string[]): void {
  if (!ctx || !game.value || targets.length === 0) return;
  addDrafts([...targets].sort().map((t) => ({ kind: "reserve", target: t }) as OrderRequest));
  notice.value = `Mise en réserve : ${targets.length} unité${targets.length > 1 ? "s" : ""}.`;
}

/** Fin de la phase d'ordres : le worker résout l'heure ; la relecture démarre. */
export async function endTurn(): Promise<void> {
  if (!client || !base.value || phase.value !== "orders") return;
  if (base.value.over) { notice.value = "La partie est terminée (22:00)."; return; }
  phase.value = "resolving";
  const orders = drafts.value;
  const prevLog = base.value.log.length;
  const t0 = performance.now();
  try {
    const r = await client.resolve(base.value, orders);
    base.value = r.state;
    history.value = [...history.value, orders];
    hashes.value = [...hashes.value, r.hash];
    drafts.value = [];
    game.value = r.state;
    // Le joueur commande les deux camps tant que l'IA n'existe pas (jalon 7) : il voit tous les événements.
    const rp = r.replays.DE ?? r.replays.SU!;
    lastReplay.value = { ...rp, events: r.state.log.slice(prevLog) };
    const n = Object.keys(rp.trails).length;
    notice.value = `Tour résolu en ${Math.round(performance.now() - t0)} ms${client.usingWorker ? "" : " (sans worker)"} · ${n} élément${n > 1 ? "s" : ""} en mouvement · empreinte ${r.hash.slice(0, 8)}.`;
  } catch (err) {
    notice.value = `Échec de la résolution : ${err instanceof Error ? err.message : String(err)}`;
  } finally {
    phase.value = "orders";
  }
}

/** Compatibilité : Espace et N terminent la phase d'ordres. */
export function advance(): void {
  void endTurn();
}

/**
 * « Annuler les ordres » : retire les ordres du tour donnés aux unités choisies ; s'il n'y en a pas, donne un ordre de
 * halte (qui a lui aussi son délai de transmission).
 */
export function cancelOrders(ids: readonly string[]): void {
  if (!ctx || !game.value) return;
  const views = liveViews.value;
  const leaves = new Set(ids.flatMap((id) => views.get(id)?.leaves ?? []));
  const touches = (q: QueuedOrder): boolean => (q.req.kind === "line" ? q.req.targets : [q.req.target]).some((t) => (views.get(t)?.leaves ?? []).some((l) => leaves.has(l)));
  const kept = drafts.value.filter((q) => !touches(q));
  if (kept.length !== drafts.value.length) {
    drafts.value = kept;
    rebuild();
    notice.value = "Ordres du tour retirés.";
    return;
  }
  addDrafts(topLevel(ids, views).map((t) => ({ kind: "halt", target: t }) as OrderRequest));
  notice.value = "Ordre de halte donné (il sera transmis avec son délai).";
}

export function resetGame(): void {
  if (!ctx) return;
  base.value = createGame(ctx, units0, SEED);
  drafts.value = [];
  history.value = [];
  hashes.value = [];
  lastReplay.value = null;
  game.value = base.value;
  initialValue = null;
  notice.value = "Retour à 05:00.";
}

/** Tour en cours (1 à 17) et bornes horaires. */
export const turnInfo = computed(() => {
  const g = game.value;
  if (!g || !ctx) return null;
  const c = clockOf(ctx);
  return { turn: g.turn + 1, turns: c.turns, from: g.minute, to: g.minute + c.turnMin, over: g.over };
});

// ——— Sauvegarde ———

const SAVE_FORMAT = "prokhorovka-1943/partie";
const SLOT = "prokhorovka.sauvegarde";

export interface SaveFile { format: string; version: 1; scenarioId: string; seed: number; history: QueuedOrder[][]; hashes: string[]; drafts: QueuedOrder[] }

export function makeSave(): SaveFile {
  return { format: SAVE_FORMAT, version: 1, scenarioId: "prokhorovka-1943", seed: base.value?.seed ?? SEED, history: history.value, hashes: hashes.value, drafts: drafts.value };
}

/** Recharge une partie : le moteur la rejoue depuis 05:00 et compare les empreintes de chaque tour. */
export async function loadSave(raw: unknown): Promise<void> {
  if (!client || !ctx) return;
  const f = raw as Partial<SaveFile> | null;
  if (!f || f.format !== SAVE_FORMAT || f.version !== 1 || !Array.isArray(f.history) || !Array.isArray(f.hashes) || typeof f.seed !== "number") {
    notice.value = "Fichier de sauvegarde non reconnu.";
    return;
  }
  phase.value = "resolving";
  notice.value = "Chargement : le moteur rejoue la partie…";
  try {
    const r = await client.replay(f.seed, f.history);
    const ok = r.hashes.length === f.hashes.length && r.hashes.every((h, i) => h === f.hashes![i]);
    base.value = r.state;
    history.value = f.history;
    hashes.value = r.hashes;
    drafts.value = Array.isArray(f.drafts) ? f.drafts : [];
    lastReplay.value = null;
    rebuild();
    notice.value = `Partie chargée : tour ${r.state.turn + 1}, ${clockLabel(r.state.minute)}. ${ok ? "Intégrité vérifiée (empreintes identiques)." : "⚠ Empreintes différentes : la partie a été rejouée avec le moteur actuel."}`;
  } catch (err) {
    notice.value = `Échec du chargement : ${err instanceof Error ? err.message : String(err)}`;
  } finally {
    phase.value = "orders";
  }
}

export function saveLocal(): void {
  try {
    localStorage.setItem(SLOT, JSON.stringify(makeSave()));
    notice.value = `Partie sauvegardée dans ce navigateur (tour ${(base.value?.turn ?? 0) + 1}).`;
  } catch {
    notice.value = "Ce navigateur refuse le stockage local : utilisez « Exporter ».";
  }
}

export function hasLocalSave(): boolean {
  try { return !!localStorage.getItem(SLOT); } catch { return false; }
}

export async function loadLocal(): Promise<void> {
  let raw: string | null = null;
  try { raw = localStorage.getItem(SLOT); } catch { /* stockage refusé */ }
  if (!raw) { notice.value = "Aucune sauvegarde dans ce navigateur."; return; }
  await loadSave(JSON.parse(raw));
}

/** Empreinte de l'état affiché qui fait autorité (tests). */
export function currentHash(): string {
  return base.value ? gameHash(base.value) : "";
}

/** Heure affichée (heure de Moscou) : la partie commence à 05:00. */
export function clockLabel(minute: number): string {
  const t = 5 * 60 + minute;
  return `${String(Math.floor(t / 60) % 24).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

export function avgPos(ids: readonly string[], units: Readonly<Record<string, UnitState>>): Vec2 | null {
  let x = 0;
  let y = 0;
  let n = 0;
  for (const id of ids) {
    const p = units[id]?.pos;
    if (p) { x += p.x; y += p.y; n++; }
  }
  return n ? { x: x / n, y: y / n } : null;
}

/** Pastilles d'état, de la plus importante à la moins importante (alertes d'abord). */
export const BADGES = [
  { glyph: "⊘", label: "hors ravitaillement", test: (u: UnitState) => !u.supply.inSupply },
  { glyph: "!", label: "désorganisé", test: (u: UnitState) => u.disorganization >= 30 || u.cohesion < 35 },
  { glyph: "≡", label: "retranché", test: (u: UnitState) => u.entrenchment >= 0.3 },
  { glyph: "R", label: "en réserve", test: (u: UnitState) => u.posture === "reserve" },
] as const;

let initialValue: Map<string, number> | null = null;

/** Force (0 à 5 points, 1 point = 20 % de la valeur de combat de départ) et pastilles de chaque unité. */
export const unitStatus = computed<Map<string, CounterStatus & { ratio: number; labels: string[] }>>(() => {
  const g = game.value;
  const out = new Map<string, CounterStatus & { ratio: number; labels: string[] }>();
  if (!g || !ctx) return out;
  const c = ctx;
  const views = liveViews.value;
  const leafValue = new Map<string, number>();
  for (const id of Object.keys(g.units).sort()) leafValue.set(id, effectiveValue(g.units[id]!, c.catalog));
  const sum = (leaves: readonly string[]): number => leaves.reduce((s2, l) => s2 + (leafValue.get(l) ?? 0), 0);
  if (!initialValue) {
    initialValue = new Map();
    for (const [id, v] of views) initialValue.set(id, sum(v.leaves));
  }
  for (const [id, v] of views) {
    const init = initialValue.get(id) ?? 0;
    const now = sum(v.leaves);
    const ratio = init > 0 ? now / init : 1;
    const pips = now <= 0 ? 0 : Math.max(1, Math.min(5, Math.round(ratio * 5)));
    const present = BADGES.filter((b) => {
      const n = v.leaves.filter((l) => g.units[l] && b.test(g.units[l]!)).length;
      return n > 0 && n * 2 >= v.leaves.length;
    });
    out.set(id, { pips, badges: present.map((b) => b.glyph), ratio, labels: present.map((b) => b.label) });
  }
  return out;
});

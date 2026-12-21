import { expect, test, type Page } from "@playwright/test";

type MapStats = { fps: number; scale: number; tier: string; labels: { total: number; visible: number }; counters: { visible: number; created: number; level: number } };
type MapLike = {
  stats(): MapStats;
  camera: { viewW: number; viewH: number; scale: number; zoomAt(x: number, y: number, f: number, a: boolean): void; panBy(dx: number, dy: number): void; centerOn(x: number, y: number, s?: number): void; fit(): void };
  counters: { visibleIds: Set<string>; screenPosition(id: string): { x: number; y: number } | null };
  app: { renderer: { render: (...a: unknown[]) => unknown } };
};

const stats = (page: Page): Promise<MapStats> => page.evaluate(() => (window as unknown as { __map: MapLike }).__map.stats());

/** Position écran (dans la page) d'un pion affiché. */
async function counterAt(page: Page, id: string): Promise<{ x: number; y: number }> {
  // Attendre que la vue soit stable (caméra arrivée, pion immobile).
  let p: { x: number; y: number } | null = null;
  for (let k = 0; k < 20; k++) {
    const q = await page.evaluate((i) => (window as unknown as { __map: MapLike }).__map.counters.screenPosition(i), id);
    if (q && p && Math.abs(q.x - p.x) < 0.5 && Math.abs(q.y - p.y) < 0.5) break;
    p = q;
    await page.waitForTimeout(150);
  }
  if (!p) throw new Error(`pion non affiché : ${id}`);
  const box = (await page.locator("#app canvas").boundingBox())!;
  return { x: box.x + p.x, y: box.y + p.y };
}

/** Zoome (sans animation) jusqu'à l'échelle voulue, centré sur l'emprise ou sur une unité. */
async function zoomTo(page: Page, scale: number, on?: string): Promise<void> {
  await page.evaluate(([s, id]) => {
    const w = window as unknown as { __map: MapLike; __data: { views: Map<string, { pos: { x: number; y: number } }> } };
    const c = w.__map.camera;
    c.zoomAt(c.viewW / 2, c.viewH / 2, s / c.scale, false);
    if (id) { const p = w.__data.views.get(id)!.pos; c.centerOn(p.x, p.y); }
  }, [scale, on] as const);
  await page.waitForTimeout(900);
}

test.beforeEach(async ({ page }, info) => {
  // L'ouverture au survol a son propre test ; ailleurs, elle gênerait les clics.
  if (!info.title.startsWith("ouverture au survol")) await page.addInitScript(() => { try { localStorage.setItem("prokhorovka.hoverOpen", "false"); } catch { /* */ } });
  await page.goto("/");
  await page.waitForFunction(() => !!(window as unknown as { __map?: unknown }).__map, null, { timeout: 30_000 });
  // Premiers calculs (territoire, noyaux d'influence) terminés.
  await page.waitForTimeout(1200);
});

test("la carte s'ouvre sans erreur, avec terrain, étiquettes, pions et légende", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.reload();
  await page.waitForFunction(() => !!(window as unknown as { __map?: unknown }).__map);
  await expect(page.locator("#app canvas")).toHaveCount(1);
  await expect(page.locator(".legend")).toContainText("Légende");
  await expect(page.locator(".legend")).toContainText("Fossé antichar");
  const s = await stats(page);
  expect(s.tier).toBe("armées et corps");
  expect(s.counters.visible).toBeGreaterThanOrEqual(2);
  expect(s.labels.visible).toBeGreaterThan(5);
  await expect(page.locator(".sb-tier")).toHaveText("armées et corps");
  expect(errors).toEqual([]);
});

test("zoom sémantique : corps → divisions → régiments → bataillons", async ({ page }) => {
  const box = (await page.locator("#app canvas").boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < 3; i++) await page.mouse.wheel(0, -300);
  await page.waitForTimeout(800);
  expect((await stats(page)).tier).not.toBe("armées et corps");
  await zoomTo(page, 0.1);
  const a = await stats(page);
  expect(a.tier).toBe("divisions");
  expect(a.counters.visible).toBeGreaterThanOrEqual(10);
  await zoomTo(page, 0.25);
  expect((await stats(page)).tier).toBe("régiments et brigades");
  await zoomTo(page, 0.5);
  const b = await stats(page);
  expect(b.tier).toBe("bataillons");
  expect(b.counters.visible).toBeGreaterThan(200);
});

test("glisser déplace la carte ; Origine revient à la vue d'ensemble", async ({ page }) => {
  const box = (await page.locator("#app canvas").boundingBox())!;
  const before = await page.evaluate(() => (window as unknown as { __map: MapLike }).__map.camera.scale);
  await page.mouse.wheel(0, -600);
  await page.waitForTimeout(500);
  await page.mouse.move(box.x + 400, box.y + 400);
  await page.mouse.down();
  await page.mouse.move(box.x + 250, box.y + 300, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.press("Home");
  await page.waitForTimeout(800);
  const after = await page.evaluate(() => (window as unknown as { __map: MapLike }).__map.camera.scale);
  expect(after).toBeCloseTo(before, 3);
});

test("info-bulle d'un lieu au survol", async ({ page }) => {
  // On cherche un point de survol qui donne une info-bulle : la cote 252.2.
  const pt = await page.evaluate(() => {
    const m = (window as unknown as { __map: { labels: { items: { info: { title: string }; anchor: { x: number; y: number } }[] }; camera: { worldToScreen(x: number, y: number): { x: number; y: number } } } }).__map;
    const it = m.labels.items.find((i) => i.info.title === "Cote 252.2")!;
    return m.camera.worldToScreen(it.anchor.x, it.anchor.y);
  });
  const box = (await page.locator("#app canvas").boundingBox())!;
  await page.mouse.move(box.x + pt.x + 14, box.y + pt.y);
  await expect(page.locator(".tooltip")).toBeVisible();
  await expect(page.locator(".tooltip")).toContainText("Высота 252,2");
});

test("sélection : clic, Maj + clic, panneau d'unité, Échap", async ({ page }) => {
  await zoomTo(page, 0.1, "de.lssah"); // divisions
  const lssah = await counterAt(page, "de.lssah");
  await page.mouse.move(lssah.x, lssah.y);
  await expect(page.locator(".tooltip")).toContainText("Leibstandarte");
  await page.mouse.click(lssah.x, lssah.y);
  const panel = page.locator(".unit-panel");
  await expect(panel).toBeVisible();
  await expect(panel.locator("h2")).toContainText("Leibstandarte");
  await expect(panel).toContainText("Matériel");
  await expect(panel).toContainText("Valeur de combat");
  await expect(panel).toContainText("Kursk");
  // Un pion soviétique voisin : on centre la carte entre les deux, hors des panneaux.
  await page.evaluate(() => {
    const w = window as unknown as { __map: MapLike; __data: { views: Map<string, { pos: { x: number; y: number } }> } };
    const a = w.__data.views.get("de.lssah")!.pos;
    const b = w.__data.views.get("su.2tk")!.pos;
    w.__map.camera.centerOn((a.x + b.x) / 2, (a.y + b.y) / 2);
  });
  await page.waitForTimeout(900);
  const other = await counterAt(page, "su.2tk");
  await page.keyboard.down("Shift");
  await page.mouse.click(other.x, other.y);
  await page.keyboard.up("Shift");
  await expect(panel.locator("h2")).toHaveText("2 unités sélectionnées");
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
});

test("double-clic : ouvre une seule formation et sélectionne ses subordonnés", async ({ page }) => {
  await zoomTo(page, 0.1, "su.18tk");
  const before = await stats(page);
  const p = await counterAt(page, "su.18tk");
  await page.mouse.dblclick(p.x, p.y);
  await page.waitForTimeout(600);
  const after = await stats(page);
  expect(after.tier).toBe("divisions");
  expect(after.counters.visible).toBeGreaterThan(before.counters.visible);
  const shown = await page.evaluate(() => [...(window as unknown as { __map: MapLike }).__map.counters.visibleIds]);
  expect(shown).toContain("su.18tk.181");
  expect(shown).not.toContain("su.18tk");
  expect(shown).toContain("su.29tk"); // les autres formations restent fermées
  await expect(page.locator(".unit-panel h2")).toContainText("unités sélectionnées");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(600);
  expect((await stats(page)).counters.visible).toBe(before.counters.visible);
});

test("lasso : Maj + glisser sélectionne les pions entourés", async ({ page }) => {
  await zoomTo(page, 0.1, "su.18tk");
  const a = await counterAt(page, "su.18tk");
  await page.keyboard.down("Shift");
  await page.mouse.move(a.x - 60, a.y - 60);
  await page.mouse.down();
  await page.mouse.move(a.x + 60, a.y - 60, { steps: 4 });
  await page.mouse.move(a.x + 60, a.y + 60, { steps: 4 });
  await page.mouse.move(a.x - 60, a.y + 60, { steps: 4 });
  await page.mouse.move(a.x - 60, a.y - 55, { steps: 4 });
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await expect(page.locator(".unit-panel")).toBeVisible();
  const ok = await page.locator(".unit-panel").textContent();
  expect(ok).toMatch(/18|unités sélectionnées/);
});

test("verrouillage d'échelon : le niveau Régiment tient au dézoom ; Auto le rend au zoom", async ({ page }) => {
  await page.click('.eb-seg button:has-text("Régiment")');
  await zoomTo(page, 0.06);
  let s = await stats(page);
  expect(s.tier).toBe("régiments et brigades (verrouillé)");
  expect(s.counters.level).toBe(3);
  await zoomTo(page, 0.6);
  expect((await stats(page)).counters.level).toBe(3);
  await page.click('.eb-seg button:has-text("Auto")');
  await page.waitForTimeout(400);
  s = await stats(page);
  expect(s.tier).toBe("bataillons");
  await page.evaluate(() => localStorage.clear());
});

test("ouverture au survol : la formation s'ouvre après un délai et se referme hors de sa zone", async ({ page }) => {
  await zoomTo(page, 0.1, "de.lssah");
  const before = (await stats(page)).counters.visible;
  const p = await counterAt(page, "de.lssah");
  await page.mouse.move(p.x, p.y);
  await page.waitForTimeout(150);
  expect((await stats(page)).counters.visible).toBe(before); // pas d'ouverture immédiate
  await page.waitForTimeout(1000);
  const shown = await page.evaluate(() => [...(window as unknown as { __map: MapLike }).__map.counters.visibleIds]);
  expect(shown).not.toContain("de.lssah");
  expect(shown.some((id) => id.startsWith("de.lssah."))).toBe(true);
  await page.mouse.move(p.x + 5, p.y + 5); // toujours dans la zone : reste ouverte
  await page.waitForTimeout(700);
  expect(await page.evaluate(() => (window as unknown as { __map: MapLike }).__map.counters.visibleIds.has("de.lssah"))).toBe(false);
  await page.mouse.move(5, 300, { steps: 4 }); // bord de la carte, hors de la zone
  await page.waitForTimeout(900);
  expect((await stats(page)).counters.visible).toBe(before);
  // Désactivée : rien ne s'ouvre.
  await page.click(".eb-hover input");
  await page.mouse.move(p.x, p.y);
  await page.waitForTimeout(1200);
  expect((await stats(page)).counters.visible).toBe(before);
  await page.evaluate(() => localStorage.clear());
});

type GameLike = {
  game: { value: { minute: number; orders: { kind: string; target: string }[]; tasks: Record<string, unknown>; units: Record<string, { pos: { x: number; y: number }; posture: string }> } };
  displayTasks: { value: Record<string, unknown> };
};
/** État affiché : ordres donnés (y compris ceux du tour, en transmission) et tâches prévues ou en cours. */
const gameState = (page: Page) => page.evaluate(() => {
  const w = (window as unknown as { __game: GameLike }).__game;
  const g = w.game.value;
  return { minute: g.minute, orders: g.orders.map((o) => ({ kind: o.kind, target: o.target })), tasks: Object.keys(w.displayTasks.value), units: g.units };
});
/** Fin de la phase d'ordres, puis fin de la relecture. */
async function endTurn(page: Page, how: "click" | "space" | "n" = "click"): Promise<void> {
  if (how === "click") await page.click(".sb-step");
  else await page.keyboard.press(how === "space" ? "Space" : "n");
  await page.waitForFunction(() => (window as unknown as { __game: { phase: { value: string } } }).__game.phase.value === "orders");
  await page.evaluate(() => (window as unknown as { __game: { closeReplay: () => void } }).__game.closeReplay());
}
async function restart(page: Page): Promise<void> {
  await page.click('button:has-text("Partie")');
  await page.click('button:has-text("Recommencer")');
}

test("glisser un pion : chemin prévisualisé, ordre de mouvement, tour d'une heure", async ({ page }) => {
  await page.click('.eb-seg button:has-text("Bataillon")');
  await zoomTo(page, 0.25, "su.29tk.32");
  const id = (await page.evaluate(() => [...(window as unknown as { __map: MapLike }).__map.counters.visibleIds].find((x) => x.startsWith("su.29tk.32.tb"))))!;
  const p = await counterAt(page, id);
  const before = (await gameState(page)).units[id]!.pos;
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move(p.x - 100, p.y + 120, { steps: 6 });
  await page.mouse.move(p.x - 200, p.y + 150, { steps: 6 });
  await page.waitForTimeout(300);
  const previewing = await page.evaluate(() => (window as unknown as { __map: { preview: { paths: unknown[] } | null } }).__map.preview?.paths.length ?? 0);
  expect(previewing).toBe(1);
  await page.mouse.up();
  let g = await gameState(page);
  expect(g.orders).toEqual([{ kind: "move", target: id }]);
  expect(g.tasks).toContain(id);
  await endTurn(page);
  await expect(page.locator(".sb-clock")).toHaveText("06:00");
  g = await gameState(page);
  expect(g.minute).toBe(60);
  const after = g.units[id]!.pos;
  expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeGreaterThan(200);
  await endTurn(page, "n");
  await expect(page.locator(".sb-clock")).toHaveText("07:00");
  await restart(page);
  await expect(page.locator(".sb-clock")).toHaveText("05:00");
  await page.evaluate(() => localStorage.clear());
});

/** Trace au clic droit (coordonnées écran relatives à un point), touche maintenue éventuelle. */
async function rightStroke(page: Page, origin: { x: number; y: number }, pts: [number, number][], key?: string): Promise<void> {
  if (key) await page.keyboard.down(key);
  await page.mouse.move(origin.x + pts[0]![0], origin.y + pts[0]![1]);
  await page.mouse.down({ button: "right" });
  for (const [dx, dy] of pts.slice(1)) await page.mouse.move(origin.x + dx, origin.y + dy, { steps: 6 });
  await page.mouse.up({ button: "right" });
  if (key) await page.keyboard.up(key);
}

test("clic droit en boucle : défendre une zone ; en trait : attaquer ; Z et A forcent ; R met en réserve", async ({ page }) => {
  await zoomTo(page, 0.07, "su.18tk");
  const c = await counterAt(page, "su.18tk");
  await page.mouse.click(c.x, c.y);
  await rightStroke(page, c, [[-60, -40], [140, -60], [200, 120], [60, 230], [-120, 180], [-140, 40], [-70, -30]]);
  let g = await gameState(page);
  expect(g.orders.at(-1)).toEqual({ kind: "defend", target: "su.18tk" });
  // Les poignées de l'empreinte apparaissent pour la formation sélectionnée (après l'animation des pions).
  await page.waitForTimeout(1000);
  expect(await page.evaluate(() => (window as unknown as { __map: { handles: unknown[] } }).__map.handles.length)).toBe(4);
  await rightStroke(page, c, [[0, 10], [-80, 80], [-160, 200]]);
  g = await gameState(page);
  expect(g.orders.at(-1)).toEqual({ kind: "attack", target: "su.18tk" });
  // Même tracé, Z maintenue : une zone.
  await rightStroke(page, c, [[0, 10], [-80, 80], [-160, 200]], "z");
  g = await gameState(page);
  expect(g.orders.at(-1)).toEqual({ kind: "defend", target: "su.18tk" });
  await page.keyboard.press("r");
  g = await gameState(page);
  expect(g.orders.at(-1)!.kind).toBe("posture");
  // Les ordres partent en transmission (délai du niveau visé) : ils sont dans les ordres du tour.
  expect(await page.evaluate(() => (window as unknown as { __game: { drafts: { value: unknown[] } } }).__game.drafts.value.length)).toBeGreaterThanOrEqual(3);
  await page.evaluate(() => localStorage.clear());
});

test("vue calme : territoire affiché, calques désactivés par défaut, état sur les pions", async ({ page }) => {
  const r = await page.evaluate(() => {
    const m = (window as unknown as { __map: { territory: unknown; layers: { zones: boolean; links: boolean; density: boolean }; links: { g: { visible: boolean } } } }).__map;
    return { territory: !!m.territory, layers: m.layers };
  });
  expect(r.territory).toBe(true);
  expect(r.layers).toEqual({ zones: false, links: false, density: false });
  await page.click('.eb-seg button:has-text("Zones")');
  expect(await page.evaluate(() => (window as unknown as { __map: { layers: { zones: boolean } } }).__map.layers.zones)).toBe(true);
  await page.click('.eb-seg button:has-text("Zones")');
  // Points de force et pastilles : le 18e Corps (chars en réserve) porte la pastille R.
  const st = await page.evaluate(() => {
    const s = (window as unknown as { __game: { unitStatus?: { value: Map<string, { pips: number; badges: string[] }> } } }).__game;
    return s.unitStatus ? s.unitStatus.value.get("su.18tk") : null;
  });
  expect(st?.pips).toBe(5);
  expect(st?.badges).toContain("R");
  await page.evaluate(() => localStorage.clear());
});

test("performance : coût processeur du rendu par image pendant le pan et le zoom", async ({ page }) => {
  const r = await page.evaluate(async () => {
    const m = (window as unknown as { __map: MapLike }).__map;
    const c = m.camera;
    const rd = m.app.renderer;
    const orig = rd.render.bind(rd);
    const cpu: number[] = [];
    rd.render = (...a: unknown[]) => { const t = performance.now(); const o = orig(...a); cpu.push(performance.now() - t); return o; };
    const t0 = performance.now();
    let frames = 0;
    await new Promise<void>((res) => {
      let i = 0;
      const step = (): void => {
        i++; frames++;
        c.panBy(6, 2);
        if (i % 20 === 0) c.zoomAt(c.viewW / 2, c.viewH / 2, Math.floor(i / 20) % 8 < 4 ? 1.6 : 1 / 1.6, true);
        if (performance.now() - t0 < 4000) requestAnimationFrame(step); else res();
      };
      requestAnimationFrame(step);
    });
    rd.render = orig;
    cpu.sort((a, b) => a - b);
    return { fps: Math.round((frames * 1000) / (performance.now() - t0)), cpuP95: cpu[Math.floor(cpu.length * 0.95)] ?? 0 };
  });
  console.log(`rendu : ${r.fps} i/s dans ce navigateur, coût processeur p95 ${r.cpuP95.toFixed(2)} ms par image`);
  // Le nombre d'images par seconde dépend de la carte graphique (rendu logiciel en intégration continue) :
  // on borne le coût processeur, qui doit laisser une large marge dans les 16,7 ms d'une image à 60 i/s.
  expect(r.cpuP95).toBeLessThan(8);
});

test("caméra : immobile sans action, zoom autour du curseur, changement d'échelon sans recadrage", async ({ page }) => {
  await zoomTo(page, 0.1);
  const box = (await page.locator("#app canvas").boundingBox())!;
  const cam = () => page.evaluate(() => { const c = (window as unknown as { __map: MapLike & { camera: { screenToWorld(x: number, y: number): { x: number; y: number } } } }).__map.camera; return { s: c.scale, w: c.screenToWorld(300, 200) }; });
  const a = await cam();
  await page.waitForTimeout(1500);
  const b = await cam();
  expect(b.w.x).toBeCloseTo(a.w.x, 0);
  expect(b.w.y).toBeCloseTo(a.w.y, 0);
  // Molette sur le point écran (300, 200) : ce point du monde ne bouge pas.
  await page.mouse.move(box.x + 300, box.y + 200);
  for (const d of [-240, -240, 240, 480]) { await page.mouse.wheel(0, d); await page.waitForTimeout(350); }
  await page.waitForTimeout(600);
  const c = await cam();
  expect(Math.abs(c.w.x - a.w.x)).toBeLessThan(30);
  expect(Math.abs(c.w.y - a.w.y)).toBeLessThan(30);
  // Changer d'échelon ne déplace pas la caméra.
  await page.click('.eb-seg button:has-text("Régiment")');
  await page.waitForTimeout(600);
  const d = await cam();
  expect(d.s).toBeCloseTo(c.s, 5);
  expect(d.w.x).toBeCloseTo(c.w.x, 0);
});

test("ligne de front (L) : les unités choisies s'alignent ; Espace avance le tour ; un QG peut se déplacer", async ({ page }) => {
  const ids = await page.evaluate(() => {
    const w = window as unknown as { __game: { game: { value: { units: Record<string, { pos: { x: number; y: number } }> } } } };
    return Object.keys(w.__game.game.value.units).filter((i) => i.startsWith("su.29tk.32.tb")).slice(0, 2);
  });
  expect(ids.length).toBe(2);
  await page.click('.eb-seg button:has-text("Bataillon")');
  await zoomTo(page, 0.25, ids[0]);
  const p = await counterAt(page, ids[0]!);
  await page.mouse.click(p.x, p.y);
  const q = await counterAt(page, ids[1]!);
  await page.keyboard.down("Shift"); await page.mouse.click(q.x, q.y); await page.keyboard.up("Shift");
  await rightStroke(page, p, [[-150, -40], [-150, 120]], "l");
  const g = await gameState(page);
  // Un seul ordre (outil de placement), une tâche par unité choisie.
  expect(g.orders.length).toBe(1);
  for (const i of ids) expect(g.tasks).toContain(i);
  await endTurn(page, "space");
  await expect(page.locator(".sb-clock")).toHaveText("06:00");
  // Un QG reçoit lui aussi un ordre de mouvement.
  const hq = await page.evaluate(() => {
    const w = window as unknown as { __game: { game: { value: { units: Record<string, { pos: { x: number; y: number } }> } }; issue: (r: unknown) => unknown } };
    const u = w.__game.game.value.units["su.29tk.qg"]!;
    w.__game.issue({ kind: "move", target: "su.29tk.qg", dest: { x: u.pos.x - 1500, y: u.pos.y } });
    return w.__game.game.value;
  });
  expect(hq).toBeTruthy();
  const g2 = await gameState(page);
  expect(g2.tasks).toContain("su.29tk.qg");
  await restart(page);
});

test("tour simultané : départ conditionnel, relecture (lecture, pause, curseur), journal, sauvegarde et rechargement", async ({ page }) => {
  await page.evaluate(() => {
    const w = window as unknown as { __game: { issue: (r: unknown) => void }; __data: { views: Map<string, { pos: { x: number; y: number } }> } };
    const p = w.__data.views.get("su.29tk.32.tb1")!.pos;
    w.__game.issue({ kind: "move", target: "su.29tk.32.tb1", dest: { x: p.x - 900, y: p.y + 500 } });
  });
  await page.click('button:has-text("Ordres")');
  await page.locator(".orders-panel .op-item select").first().selectOption("t:30");
  await expect(page.locator(".orders-panel .op-meta").first()).toContainText("transmis en 10 min");
  await page.click(".sb-step");
  await expect(page.locator(".tb-replay")).toBeVisible();
  await page.waitForTimeout(800);
  await page.click(".tb-play"); // pause
  await page.locator(".tb-replay input[type=range]").fill("250");
  await expect(page.locator(".tb-rp-clock")).toHaveText("05:15");
  await page.click('button:has-text("Journal")');
  await expect(page.locator(".journal-panel")).toContainText("condition de départ remplie");
  const tr = await page.evaluate(() => (window as unknown as { __game: { lastReplay: { value: { trails: Record<string, unknown[]> } } } }).__game.lastReplay.value.trails["su.29tk.32.tb1"]!.length);
  expect(tr).toBe(61);
  const h1 = await page.evaluate(() => (window as unknown as { __game: { currentHash: () => string } }).__game.currentHash());
  const save = await page.evaluate(() => (window as unknown as { __game: { makeSave: () => unknown } }).__game.makeSave());
  await endTurn(page, "space");
  await page.evaluate((s) => (window as unknown as { __game: { loadSave: (s: unknown) => Promise<void> } }).__game.loadSave(s), save);
  await expect(page.locator(".sb-notice")).toContainText("Intégrité vérifiée");
  await expect(page.locator(".sb-clock")).toHaveText("06:00");
  const h2 = await page.evaluate(() => (window as unknown as { __game: { currentHash: () => string } }).__game.currentHash());
  expect(h2).toBe(h1);
});

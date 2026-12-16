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
  const p = await page.evaluate((i) => (window as unknown as { __map: MapLike }).__map.counters.screenPosition(i), id);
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

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => !!(window as unknown as { __map?: unknown }).__map, null, { timeout: 30_000 });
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

test("zones d'opération : une enveloppe par formation affichée", async ({ page }) => {
  await zoomTo(page, 0.1);
  const n = await page.evaluate(() => {
    const m = (window as unknown as { __map: MapLike & { envelopes: { container: { children: { geometry?: unknown }[] } } } }).__map;
    return m.envelopes.container.children.length;
  });
  expect(n).toBe(2); // remplissages et contours
  const inside = await page.evaluate(() => {
    const w = window as unknown as { __map: MapLike & { formationContains(id: string, x: number, y: number): boolean } };
    const p = w.__map.counters.screenPosition("de.lssah");
    return p ? w.__map.formationContains("de.lssah", p.x, p.y) : null;
  });
  expect(inside).toBe(true);
});

type GameLike = { game: { value: { minute: number; orders: { kind: string; target: string }[]; tasks: Record<string, unknown>; units: Record<string, { pos: { x: number; y: number }; front?: { line: { x: number; y: number }[] } }> } } };
const gameState = (page: Page) => page.evaluate(() => {
  const g = (window as unknown as { __game: GameLike }).__game.game.value;
  return { minute: g.minute, orders: g.orders.map((o) => ({ kind: o.kind, target: o.target })), tasks: Object.keys(g.tasks), units: g.units };
});

test("glisser un pion : chemin prévisualisé, ordre de mouvement, avance de 10 min", async ({ page }) => {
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
  await page.click(".sb-step");
  await expect(page.locator(".sb-clock")).toHaveText("05:10");
  g = await gameState(page);
  expect(g.minute).toBe(10);
  const after = g.units[id]!.pos;
  expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeGreaterThan(200);
  await page.keyboard.press("n");
  await expect(page.locator(".sb-clock")).toHaveText("05:20");
  await page.click('button:has-text("Recommencer")');
  await expect(page.locator(".sb-clock")).toHaveText("05:00");
  await page.evaluate(() => localStorage.clear());
});

test("clic droit glissé : ligne à tenir répartie entre les éléments, avec réserve", async ({ page }) => {
  await page.click('.eb-seg button:has-text("Régiment")');
  await zoomTo(page, 0.12, "su.29tk.31");
  const p = await counterAt(page, "su.29tk.31");
  await page.mouse.click(p.x, p.y);
  await page.mouse.move(p.x - 200, p.y + 150);
  await page.mouse.down({ button: "right" });
  await page.mouse.move(p.x - 50, p.y + 200, { steps: 8 });
  await page.mouse.move(p.x + 120, p.y + 240, { steps: 8 });
  await page.mouse.up({ button: "right" });
  const g = await gameState(page);
  expect(g.orders).toEqual([{ kind: "hold", target: "su.29tk.31" }]);
  expect(g.tasks.length).toBeGreaterThan(2);
  await expect(page.locator(".sb-notice")).toContainText("Ligne à tenir");
  // Poignées d'étirement de la ligne de la formation sélectionnée.
  const handles = await page.evaluate(() => (window as unknown as { __map: { handles: unknown[] } }).__map.handles.length);
  expect(handles).toBe(2);
  await page.evaluate(() => localStorage.clear());
});

test("poignée d'étirement : le front d'un bataillon s'allonge", async ({ page }) => {
  await page.click('.eb-seg button:has-text("Bataillon")');
  const id = await page.evaluate(() => {
    const g = (window as unknown as { __game: GameLike }).__game.game.value;
    return Object.keys(g.units).sort().find((k) => k.startsWith("de.lssah") && g.units[k]!.front)!;
  });
  await zoomTo(page, 0.3, id);
  const c = await counterAt(page, id);
  await page.mouse.click(c.x, c.y);
  const h = await page.evaluate(() => {
    const m = (window as unknown as { __map: { handles: { pos: { x: number; y: number } }[]; camera: { worldToScreen(x: number, y: number): { x: number; y: number } } } }).__map;
    const p = m.handles[1]!.pos;
    return m.camera.worldToScreen(p.x, p.y);
  });
  const box = (await page.locator("#app canvas").boundingBox())!;
  await page.mouse.move(box.x + h.x, box.y + h.y);
  await page.mouse.down();
  await page.mouse.move(box.x + h.x + 60, box.y + h.y + 20, { steps: 6 });
  await page.mouse.up();
  const g = await gameState(page);
  expect(g.orders).toEqual([{ kind: "hold", target: id }]);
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

import { expect, test } from "@playwright/test";

type MapStats = { fps: number; scale: number; tier: string; labels: { total: number; visible: number }; counters: { corps: number; division: number } };
type MapLike = { stats(): MapStats; camera: { viewW: number; viewH: number; scale: number; zoomAt(x: number, y: number, f: number, a: boolean): void; panBy(dx: number, dy: number): void }; app: { renderer: { render: (...a: unknown[]) => unknown } } };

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
  const s = await page.evaluate(() => (window as unknown as { __map: MapLike }).__map.stats());
  expect(s.tier).toBe("corps");
  expect(s.counters.corps).toBeGreaterThanOrEqual(2);
  expect(s.counters.division).toBeGreaterThanOrEqual(10);
  expect(s.labels.visible).toBeGreaterThan(5);
  expect(errors).toEqual([]);
});

test("zoom sémantique : les divisions remplacent les corps en zoomant", async ({ page }) => {
  const box = (await page.locator("#app canvas").boundingBox())!;
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -300);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(800);
  const s = await page.evaluate(() => (window as unknown as { __map: MapLike }).__map.stats());
  expect(s.tier).toBe("division");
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
        if (i % 20 === 0) c.zoomAt(c.viewW / 2, c.viewH / 2, Math.floor(i / 20) % 6 < 3 ? 1.6 : 1 / 1.6, true);
        if (performance.now() - t0 < 3000) requestAnimationFrame(step); else res();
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

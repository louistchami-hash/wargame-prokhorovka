/* global document, window, DOMMatrix */
/*
 * Rendu du fond de carte en tuiles (jalon 3.5) : exécuté dans Chromium par tools/basemap/render.ts, jamais dans le jeu.
 * Direction artistique : celle des miniatures « La Bataille de France » (fond topographique clair et doux, relief ombré
 * fondu, bois verts texturés, eau bleue, villages gris chaud, routes jaunes cernées, voie ferrée hachurée).
 * Canvas 2D : remplissages texturés ancrés dans le repère du monde (raccords invisibles entre tuiles), bords adoucis
 * (flou léger), relief en mode « multiply ». Pas d'étiquettes : elles restent dynamiques dans le jeu.
 */
(() => {
  const S = {
    paper: "#f5f2e6",
    hypsoLow: [234, 240, 220], hypsoHigh: [248, 244, 230],
    wood: { shadow: "#6f9f58", fill: "#96c578", dot: "rgba(84,132,62,0.5)", edge: "rgba(82,126,60,0.75)" },
    floodplain: { fill: "rgba(205,228,214,0.85)" },
    wetland: { fill: "rgba(178,214,206,0.9)", reed: "rgba(70,120,110,0.45)" },
    balka: { fill: "rgba(176,190,124,0.55)", edge: "rgba(110,86,50,0.85)" },
    village: { fill: "#c9b49c", edge: "#6f5a44" },
    town: { fill: "#bea58a", edge: "#5f4a36" },
    sovkhoz: { fill: "#e3d2b0", edge: "#ad905e" },
    river: { outer: "#1c5fb2", inner: "#4d92dc" },
    stream: "#3f86d0",
    road_main: { casing: "#6e5a3a", fill: "#f3cc62" },
    road_dirt: { fill: "#9c8460" },
    rail: { bank: "#d6cdb9", line: "#141414" },
    ditch: "#7b2d8e",
  };
  let G = null; // géométries
  let shade = null; // canvas d'ombrage (une cellule d'altitude par pixel)
  let E = null; // { cols, rows, cell, minX, maxY }
  const pats = {};

  /** Générateur pseudo-aléatoire déterministe (motifs identiques à chaque rendu). */
  function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  function makePattern(size, draw) {
    const c = document.createElement("canvas"); c.width = size; c.height = size;
    draw(c.getContext("2d"), size);
    return c;
  }

  window.initBasemap = (geo, elev) => {
    G = geo;
    E = elev;
    // Ombrage de Horn (exagération 2,4) et teinte hypsométrique très légère.
    const { cols, rows, cell, min_m, max_m } = elev;
    const z = (c, r) => elev.dm[Math.min(rows - 1, Math.max(0, r)) * cols + Math.min(cols - 1, Math.max(0, c))] / 10;
    shade = document.createElement("canvas"); shade.width = cols; shade.height = rows;
    const sc = shade.getContext("2d"); const img = sc.createImageData(cols, rows);
    const az = ((360 - 315 + 90) % 360) * Math.PI / 180, alt = 45 * Math.PI / 180, zen = Math.PI / 2 - alt, ex = 2.4;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const a = z(c - 1, r - 1), b = z(c, r - 1), cc = z(c + 1, r - 1), d = z(c - 1, r), f = z(c + 1, r), g = z(c - 1, r + 1), h = z(c, r + 1), i = z(c + 1, r + 1);
      const dzdx = ((cc + 2 * f + i) - (a + 2 * d + g)) / (8 * cell), dzdy = ((g + 2 * h + i) - (a + 2 * b + cc)) / (8 * cell);
      const slope = Math.atan(ex * Math.hypot(dzdx, dzdy)), aspect = Math.atan2(dzdy, -dzdx);
      let s = Math.cos(zen) * Math.cos(slope) + Math.sin(zen) * Math.sin(slope) * Math.cos(az - aspect);
      s = Math.max(0, Math.min(1, (s - 0.3) / 0.7));
      const t = Math.max(0, Math.min(1, (z(c, r) - min_m) / Math.max(1, max_m - min_m)));
      const o = (r * cols + c) * 4;
      // Couleur multipliée : blanc = rien, gris chaud = ombre ; plus une touche hypsométrique.
      const k = 0.64 + 0.36 * Math.pow(s, 0.75);
      for (let q = 0; q < 3; q++) {
        const hyp = (S.hypsoLow[q] + (S.hypsoHigh[q] - S.hypsoLow[q]) * t) / 244;
        img.data[o + q] = Math.round(255 * Math.min(1, k * hyp * (q === 2 ? 0.985 : 1)));
      }
      img.data[o + 3] = 255;
    }
    sc.putImageData(img, 0, 0);
    // Motifs (taille en pixels de tuile).
    pats.paper = makePattern(256, (c, n) => { const R = rng(7); for (let k = 0; k < 900; k++) { c.fillStyle = `rgba(120,110,90,${0.03 + R() * 0.05})`; c.fillRect(R() * n, R() * n, 1 + R() * 1.5, 1 + R() * 1.5); } });
    pats.wood = makePattern(64, (c, n) => { const R = rng(11); for (let k = 0; k < 26; k++) { const x = R() * n, y = R() * n, r = 1.4 + R() * 2.2; c.fillStyle = S.wood.dot; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.fillStyle = "rgba(255,255,255,0.18)"; c.beginPath(); c.arc(x - r * 0.35, y - r * 0.35, r * 0.45, 0, 7); c.fill(); } });
    pats.reed = makePattern(32, (c) => { c.strokeStyle = S.wetland.reed; c.lineWidth = 1; for (const [x, y] of [[6, 10], [20, 22], [26, 6], [12, 28]]) { c.beginPath(); c.moveTo(x - 3, y); c.lineTo(x + 3, y); c.moveTo(x, y); c.lineTo(x - 2, y - 4); c.moveTo(x, y); c.lineTo(x + 2, y - 4); c.stroke(); } });
    pats.fields = makePattern(128, (c, n) => { const R = rng(3); c.strokeStyle = "rgba(150,140,100,0.07)"; c.lineWidth = 1; for (let k = 0; k < 10; k++) { const y = R() * n; c.beginPath(); c.moveTo(0, y); c.lineTo(n, y + (R() - 0.5) * 8); c.stroke(); } });
  };

  window.renderTile = (minX, minY, maxX, maxY, W, H, level) => {
    const M = 24; // marge (les flous ne font pas de couture)
    const cv = document.createElement("canvas"); cv.width = W + 2 * M; cv.height = H + 2 * M;
    const c = cv.getContext("2d");
    const s = W / (maxX - minX);
    const X = (x) => M + (x - minX) * s, Y = (y) => M + (maxY - y) * s;
    const k = [1.3, 1.1, 1, 1][level] ?? 1; // épaisseurs selon le niveau (les tuiles grossières sont vues réduites)
    // Motifs ancrés dans le repère du monde (raccords invisibles).
    const pattern = (img, scaleK = 1) => { const p = c.createPattern(img, "repeat"); p.setTransform(new DOMMatrix().translate(M - minX * s, M + maxY * s).scale(scaleK)); return p; };
    const path = (rings) => { c.beginPath(); for (const r of rings) { r.forEach((p, i) => (i ? c.lineTo(X(p.x), Y(p.y)) : c.moveTo(X(p.x), Y(p.y)))); c.closePath(); } };
    const line = (pts) => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(X(p.x), Y(p.y)) : c.moveTo(X(p.x), Y(p.y)))); };
    const areas = (t) => G.areas[t] ?? [];
    const lines = (t) => G.lines[t] ?? [];

    // 1. Papier et champs
    c.fillStyle = S.paper; c.fillRect(0, 0, cv.width, cv.height);
    c.fillStyle = pattern(pats.paper); c.fillRect(0, 0, cv.width, cv.height);
    // 2. Relief ombré fondu (multiply), lissé
    c.save(); c.globalCompositeOperation = "multiply"; c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high";
    const ex0 = E.minX, ey0 = E.maxY;
    c.filter = `blur(${Math.max(0.5, E.cell * s * 0.35)}px)`;
    c.drawImage(shade, X(ex0), Y(ey0), E.cols * E.cell * s, E.rows * E.cell * s);
    c.restore();
    // 3. Vallée, marais, ravins (bords adoucis)
    c.save(); c.filter = "blur(2px)";
    for (const p of areas("floodplain")) { path(p); c.fillStyle = S.floodplain.fill; c.fill("evenodd"); }
    c.restore();
    const wet = areas("wetland").flat();
    if (wet.length) { c.save(); c.filter = "blur(1.2px)"; path(wet); c.fillStyle = S.wetland.fill; c.fill("evenodd"); c.restore(); c.save(); path(wet); c.clip("evenodd"); c.fillStyle = pattern(pats.reed); c.fillRect(0, 0, cv.width, cv.height); c.restore(); }
    const bal = areas("balka").flat();
    if (bal.length) { c.save(); c.filter = "blur(1.5px)"; path(bal); c.fillStyle = S.balka.fill; c.fill("evenodd"); c.restore(); c.save(); path(bal); c.setLineDash([5 * k, 3 * k]); c.lineWidth = 1.1 * k; c.strokeStyle = S.balka.edge; c.stroke(); c.restore(); }
    // 4. Eau : ruisseaux puis rivière (contour plus foncé, centre plus clair)
    c.lineCap = "round"; c.lineJoin = "round";
    for (const l of lines("stream")) { line(l.pts); c.strokeStyle = S.stream; c.lineWidth = Math.max([1.8, 1.5, 1.3][level] ?? 1.3, 4 * s); c.stroke(); }
    for (const l of lines("river")) {
      const w = Math.max([6, 4.6, 3.8][level] ?? 3.8, (l.width_m ?? 15) * s);
      line(l.pts); c.strokeStyle = S.river.outer; c.lineWidth = w + 1.6 * k; c.stroke();
      line(l.pts); c.strokeStyle = S.river.inner; c.lineWidth = Math.max(1, w - 1.4 * k); c.stroke();
    }
    // 5. Bois : ombre portée floue, aplat adouci, texture d'arbres, liseré fin
    const woods = areas("wood").flat();
    c.save(); c.filter = `blur(${2.6 * k}px)`; c.translate(1.2 * k, 1.6 * k); path(woods); c.fillStyle = S.wood.shadow; c.fill("evenodd"); c.restore();
    c.save(); c.filter = "blur(0.7px)"; path(woods); c.fillStyle = S.wood.fill; c.fill("evenodd"); c.restore();
    c.save(); path(woods); c.clip("evenodd"); c.globalAlpha = Math.min(1, 0.55 + 0.45 * (level / 2)); c.fillStyle = pattern(pats.wood, 0.75 + 0.25 * k); c.fillRect(0, 0, cv.width, cv.height); c.restore();
    path(woods); c.strokeStyle = S.wood.edge; c.lineWidth = 0.8 * k; c.stroke();
    // 6. Lieux habités : aplat chaud, liseré, ombre très légère
    for (const t of ["village", "sovkhoz", "town"]) {
      const st = S[t];
      const all = areas(t).flat();
      if (!all.length) continue;
      c.save(); c.filter = `blur(${1.8 * k}px)`; c.translate(1, 1.4); path(all); c.fillStyle = "rgba(90,75,60,0.22)"; c.fill("evenodd"); c.restore();
      path(all); c.fillStyle = st.fill; c.fill("evenodd"); c.strokeStyle = st.edge; c.lineWidth = 0.9 * k; c.stroke();
    }
    // 7. Chemins, route principale
    for (const l of lines("road_dirt")) { line(l.pts); c.strokeStyle = "rgba(255,250,235,0.7)"; c.lineWidth = 2.6 * k; c.stroke(); line(l.pts); c.strokeStyle = S.road_dirt.fill; c.lineWidth = 1.3 * k; c.stroke(); }
    for (const l of lines("road_main")) { line(l.pts); c.strokeStyle = S.road_main.casing; c.lineWidth = 4.6 * k; c.stroke(); line(l.pts); c.strokeStyle = S.road_main.fill; c.lineWidth = 3 * k; c.stroke(); }
    // 8. Voies ferrées : remblai clair, trait noir, traverses (hachures)
    const rail = (pts, bank) => {
      if (bank) { line(pts); c.strokeStyle = S.rail.bank; c.lineWidth = 6 * k; c.stroke(); }
      line(pts); c.strokeStyle = S.rail.line; c.lineWidth = 1.9 * k; c.stroke();
      // Traverses tous les 9 px, perpendiculaires
      const step = 9 * k; let acc = step / 2;
      c.beginPath();
      for (let i = 1; i < pts.length; i++) {
        const a = { x: X(pts[i - 1].x), y: Y(pts[i - 1].y) }, b = { x: X(pts[i].x), y: Y(pts[i].y) };
        const L = Math.hypot(b.x - a.x, b.y - a.y); if (!L) continue;
        const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
        while (acc < L) { const px = a.x + ux * acc, py = a.y + uy * acc; c.moveTo(px - uy * 3 * k, py + ux * 3 * k); c.lineTo(px + uy * 3 * k, py - ux * 3 * k); acc += step; }
        acc -= L;
      }
      c.lineWidth = 1.1 * k; c.stroke();
    };
    for (const l of lines("railway")) rail(l.pts, false);
    for (const l of lines("rail_embankment")) rail(l.pts, true);
    // 9. Fossé antichar : trait et dents
    for (const l of lines("at_ditch")) {
      line(l.pts); c.strokeStyle = S.ditch; c.lineWidth = 2 * k; c.stroke();
      const step = 8 * k; let acc = step / 2;
      for (let i = 1; i < l.pts.length; i++) {
        const a = { x: X(l.pts[i - 1].x), y: Y(l.pts[i - 1].y) }, b = { x: X(l.pts[i].x), y: Y(l.pts[i].y) };
        const L = Math.hypot(b.x - a.x, b.y - a.y); if (!L) continue;
        const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
        while (acc < L) { const px = a.x + ux * acc, py = a.y + uy * acc; c.beginPath(); c.moveTo(px - ux * 2.5 * k, py - uy * 2.5 * k); c.lineTo(px + uy * 4 * k, py - ux * 4 * k); c.lineTo(px + ux * 2.5 * k, py + uy * 2.5 * k); c.fillStyle = S.ditch; c.fill(); acc += step; }
        acc -= L;
      }
    }
    // 10. Franchissements de la Psel et passages à niveau
    for (const f of G.crossings) {
      const x = X(f.pos.x), y = Y(f.pos.y), r = 5 * k;
      c.save(); c.translate(x, y);
      if (f.type === "bridge" || f.type === "levelCrossing") { c.strokeStyle = "#222"; c.lineWidth = 1.4 * k; c.beginPath(); c.moveTo(-r, -r * 0.6); c.lineTo(r, -r * 0.6); c.moveTo(-r, r * 0.6); c.lineTo(r, r * 0.6); c.stroke(); }
      else if (f.type === "pontoon") { c.fillStyle = "#222"; for (const dx of [-r, -r / 3, r / 3, r]) { c.beginPath(); c.arc(dx, 0, 1.3 * k, 0, 7); c.fill(); } }
      else { c.strokeStyle = "#2a6fb8"; c.setLineDash([2 * k, 2 * k]); c.lineWidth = 1.4 * k; c.beginPath(); c.moveTo(-r, -r); c.lineTo(r, r); c.moveTo(-r, r); c.lineTo(r, -r); c.stroke(); }
      c.restore();
    }
    const out = document.createElement("canvas"); out.width = W; out.height = H;
    out.getContext("2d").drawImage(cv, M, M, W, H, 0, 0, W, H);
    return out.toDataURL("image/webp", 0.84);
  };
})();

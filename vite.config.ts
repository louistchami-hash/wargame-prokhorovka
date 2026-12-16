import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vitest/config";

/**
 * Mode « preview » (npm run build:preview) : aperçu publié comme artifact sur claude.ai.
 * Seuls notre code et nos données sont publiés ; Pixi et Preact viennent de jsDelivr et la police de Google Fonts
 * (hôtes autorisés par la politique de sécurité des artifacts).
 */
const src = (p: string): string => fileURLToPath(new URL(p, import.meta.url));
/** Version installée d'un paquet (celle des tests) : l'aperçu charge exactement la même depuis jsDelivr. */
const installed = (name: string): string => (JSON.parse(readFileSync(src(`./node_modules/${name}/package.json`), "utf8")) as { version: string }).version;
const CDN = "https://cdn.jsdelivr.net/npm";
const PIXI_VERSION = installed("pixi.js");
const PREACT = `${CDN}/preact@${installed("preact")}`;
/** Modules ES de Preact chargés par une carte d'import (le code de l'aperçu les importe sans les embarquer). */
const IMPORT_MAP = {
  imports: {
    "preact": `${PREACT}/dist/preact.module.js`,
    "preact/hooks": `${PREACT}/hooks/dist/hooks.module.js`,
    "preact/jsx-runtime": `${PREACT}/jsx-runtime/dist/jsxRuntime.module.js`,
    "@preact/signals": `${CDN}/@preact/signals@${installed("@preact/signals")}/dist/signals.module.js`,
    "@preact/signals-core": `${CDN}/@preact/signals-core@${installed("@preact/signals-core")}/dist/signals-core.module.js`,
  },
};

function previewHead(): Plugin {
  return {
    name: "preview-cdn-head",
    transformIndexHtml: {
      order: "pre",
      handler: () => [
        { tag: "script", attrs: { type: "importmap" }, children: JSON.stringify(IMPORT_MAP), injectTo: "head-prepend" },
        { tag: "link", attrs: { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Roboto+Condensed:ital,wght@0,400;0,700;1,400;1,700&display=swap" }, injectTo: "head" },
        { tag: "script", attrs: { src: `${CDN}/pixi.js@${PIXI_VERSION}/dist/pixi.min.js` }, injectTo: "head" },
        { tag: "script", attrs: { src: `${CDN}/pixi.js@${PIXI_VERSION}/dist/packages/unsafe-eval.min.js` }, injectTo: "head" },
      ],
    },
  };
}

export default defineConfig(({ mode }) => ({
  server: { port: 5173, host: true },
  // Aucun fichier intégré en data: (fetch vers data: est interdit sous la politique de sécurité de l'aperçu publié).
  build: {
    target: "es2022", sourcemap: mode !== "preview", assetsInlineLimit: 0,
    rolldownOptions: mode === "preview" ? { external: Object.keys(IMPORT_MAP.imports) } : {},
  },
  worker: { format: "es" },
  resolve: mode === "preview"
    ? { alias: [
      { find: /^pixi\.js\/unsafe-eval$/, replacement: src("./src/client/cdn/empty.ts") },
      { find: /^pixi\.js$/, replacement: src("./src/client/cdn/pixi-global.ts") },
    ] }
    : {},
  plugins: mode === "preview" ? [previewHead()] : [],
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
  },
}));

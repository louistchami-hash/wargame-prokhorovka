import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vitest/config";
import pkg from "./package.json" with { type: "json" };

/**
 * Mode « preview » (npm run build:preview) : aperçu publié comme artifact sur claude.ai.
 * Seuls notre code et nos données sont publiés ; Pixi vient de jsDelivr et la police de Google Fonts
 * (hôtes autorisés par la politique de sécurité des artifacts).
 */
const PIXI_VERSION = pkg.dependencies["pixi.js"].replace(/^[\^~]/, "");
const src = (p: string): string => fileURLToPath(new URL(p, import.meta.url));

function previewHead(): Plugin {
  return {
    name: "preview-cdn-head",
    transformIndexHtml: {
      order: "pre",
      handler: () => [
        { tag: "link", attrs: { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Roboto+Condensed:ital,wght@0,400;0,700;1,400;1,700&display=swap" }, injectTo: "head" },
        { tag: "script", attrs: { src: `https://cdn.jsdelivr.net/npm/pixi.js@${PIXI_VERSION}/dist/pixi.min.js` }, injectTo: "head" },
        { tag: "script", attrs: { src: `https://cdn.jsdelivr.net/npm/pixi.js@${PIXI_VERSION}/dist/packages/unsafe-eval.min.js` }, injectTo: "head" },
      ],
    },
  };
}

export default defineConfig(({ mode }) => ({
  server: { port: 5173, host: true },
  // Aucun fichier intégré en data: (fetch vers data: est interdit sous la politique de sécurité de l'aperçu publié).
  build: { target: "es2022", sourcemap: mode !== "preview", assetsInlineLimit: 0 },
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

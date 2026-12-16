// @ts-check
import js from "@eslint/js";
import tseslint from "typescript-eslint";

/** Fonctions mathématiques non déterministes d'un moteur à l'autre : passer par src/sim/core/dmath.ts. */
const nonDeterministicMath = ["sin", "cos", "tan", "asin", "acos", "atan", "atan2", "sinh", "cosh", "tanh",
  "asinh", "acosh", "atanh", "exp", "expm1", "log", "log1p", "log2", "log10", "pow", "hypot", "cbrt", "random"]
  .map((property) => ({ object: "Math", property, message: "Moteur déterministe : utiliser dmath.ts / rng.ts." }));

export default tseslint.config(
  { ignores: ["dist/", "dist-preview/", "node_modules/", "coverage/", "data/", "docs/", "test-results/", "playwright-report/"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-non-null-assertion": "off",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
  {
    // Le moteur est pur et déterministe (CLAUDE.md, CONCEPTION_V1 §1.3-1.4).
    files: ["src/sim/**/*.ts"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [
          { group: ["**/render/**", "**/render", "**/ui/**", "**/ui", "**/client/**", "**/client"], message: "sim/ ne dépend jamais du rendu, de l'interface ni du client." },
          { group: ["pixi.js", "pixi.js/*", "preact", "preact/*", "@preact/*"], message: "Pas de bibliothèque d'affichage dans sim/." },
        ],
      }],
      "no-restricted-properties": ["error",
        ...nonDeterministicMath,
        { object: "Date", property: "now", message: "Pas de temps réel dans le moteur." },
        { object: "performance", property: "now", message: "Pas de temps réel dans le moteur." },
      ],
      "no-restricted-globals": ["error",
        { name: "window", message: "Pas de DOM dans le moteur." },
        { name: "document", message: "Pas de DOM dans le moteur." },
        { name: "Date", message: "Pas de temps réel dans le moteur (l'heure de jeu est un entier en minutes)." },
        { name: "localStorage", message: "Pas d'accès au stockage dans le moteur." },
        { name: "performance", message: "Pas de temps réel dans le moteur." },
      ],
    },
  },
  {
    // Les tests du moteur comparent dmath à Math : autorisé.
    files: ["tests/**/*.ts", "tools/**/*.ts"],
    rules: { "no-restricted-properties": "off" },
  },
);

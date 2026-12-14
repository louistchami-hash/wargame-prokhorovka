import { defineConfig } from "vitest/config";

export default defineConfig({
  server: { port: 5173, host: true },
  build: { target: "es2022", sourcemap: true },
  worker: { format: "es" },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
  },
});
